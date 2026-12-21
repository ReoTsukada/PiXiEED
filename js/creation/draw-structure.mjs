import {traceRings} from './draw-contours.mjs?rev=vision-1';
import {polygonArea} from './draw-geometry-oss.mjs?rev=phase12-1';
import {toOklab} from './draw-ai-pixel-methods.mjs?rev=20261215-pixel-methods-1';

const distance=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
const neighbors=(i,w,n,visit)=>{
  if(i%w)visit(i-1);
  if(i%w!==w-1)visit(i+1);
  if(i>=w)visit(i-w);
  if(i+w<n)visit(i+w);
};

// Evidence, not category labels. All coordinates are in the reported analysis grid.
export function inspectStructure({width,height,palette,pixels},mask=null){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||
    width>1028||height>1028||pixels.length!==width*height||mask&&mask.length!==pixels.length)
    throw Error('解析範囲が不正です。');
  const scale=Math.min(1,256/Math.max(width,height));
  const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale)),n=w*h;
  const colors=palette.map(c=>/^#[a-f0-9]{6}([a-f0-9]{2})?$/i.test(c)&&!(c.length===9&&c.endsWith('00'))?c.slice(0,7).toLowerCase():null);
  const labs=colors.map(c=>c?toOklab(c):null);
  const ids=new Int32Array(n),solid=new Uint8Array(n),edge=new Map();
  let count=0,border=0;
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
    const src=Math.floor((y+.5)*height/h)*width+Math.floor((x+.5)*width/w);
    const c=pixels[src];
    if(!labs[c]||mask&&!mask[src])continue;
    ids[k]=c;solid[k]=1;count++;
    if(!x||!y||x===w-1||y===h-1){edge.set(c,(edge.get(c)||0)+1);border++;}
  }
  if(!count)return null;
  const out={grid:[w,h],background:count===n?'unknown':'alpha'};
  // A uniform frame suggests a backdrop, but cannot establish intent.
  if(count===n&&!mask&&w>=4&&h>=4){
    let dominant=-1,max=0;
    for(const [c,num] of edge)if(num>max){max=num;dominant=c;}
    const similar=labs.map(v=>v&&distance(v,labs[dominant])<.0025);
    let votes=0;for(const [c,num] of edge)if(similar[c])votes+=num;
    if(votes>=.85*border){
      let remain=0;
      for(let i=0;i<n;i++)if(!similar[ids[i]])remain++;
      if(remain>0){
        for(let i=0;i<n;i++)solid[i]=+!similar[ids[i]];
        out.background='estimated '+colors[dominant];count=remain;
      }
    }
  }
  let sx=0,sy=0,xx=0,xy=0,yy=0,transitions=0;
  for(let i=0;i<n;i++)if(solid[i]){
    const x=i%w,y=Math.floor(i/w);
    sx+=x;sy+=y;xx+=x*x;xy+=x*y;yy+=y*y;
    transitions+=Number(!x||!solid[i-1])+Number(!y||!solid[i-w]);
  }
  const a=xx-sx*sx/count,b=xy-sx*sy/count,c=yy-sy*sy/count;
  out.center=[Math.round(sx/count),Math.round(sy/count)];
  out.axisDeg=Math.hypot(a-c,2*b)>.18*(a+c)?Math.round(Math.atan2(2*b,a-c)*90/Math.PI):null;
  // Avoid unbounded fragment stitching for high-frequency checkerboards.
  if(transitions<=4096){
    let shells=0,holes=0;
    const voids=[];
    traceRings(w,h,solid,ring=>{
      if(polygonArea(ring)>0){shells++;return;}
      holes++;
      let l=w,t=h,r=0,d=0;
      for(const [x,y] of ring){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);d=Math.max(d,y);}
      voids.push([l,t,r,d]);
    });
    out.shells=shells;out.holes=holes;
    if(holes)out.holeBoxes=voids.sort((p,q)=>(q[2]-q[0])*(q[3]-q[1])-(p[2]-p[0])*(p[3]-p[1])).slice(0,3);
  }else out.contours='complex';

  // Seed-relative OKLab distance prevents gradual shading from joining distant colors.
  const labels=new Uint32Array(n),queue=new Uint32Array(n),best=[];
  let regions=0;
  for(let i=0;i<n;i++){
    if(!solid[i]||labels[i])continue;
    const seed=ids[i],id=++regions;
    let head=0,tail=1,l=w,t=h,r=0,d=0,contrast=0;
    queue[0]=i;labels[i]=id;
    function visit(j){
      if(!solid[j]||labels[j]===id)return;
      const delta=distance(labs[seed],labs[ids[j]]);
      if(!labels[j]&&delta<=.0064){labels[j]=id;queue[tail++]=j;}
      else contrast=Math.max(contrast,delta);
    }
    while(head<tail){
      const j=queue[head++],x=j%w,y=Math.floor(j/w);
      l=Math.min(x,l);r=Math.max(x,r);t=Math.min(y,t);d=Math.max(y,d);
      neighbors(j,w,n,visit);
    }
    // A single high-contrast speck matters in a sprite, less on a large plate.
    const support=Math.min(1,Math.sqrt(512*tail/count));
    const score=Math.sqrt(tail/count)+.36*support*Math.sqrt(contrast);
    if(best.length<8||score>best.at(-1).score){
      best.push({id,score,color:colors[seed],box:[l,t,r,d],area:tail});
      best.sort((u,v)=>v.score-u.score);
      if(best.length>8)best.pop();
    }
  }
  out.regions=regions;
  const lookup=new Map(best.map((p,i)=>[p.id,i])),links=new Set();
  for(let i=0;i<n;i++){
    const u=lookup.get(labels[i]);if(u===undefined)continue;
    for(const j of [i%w===w-1?-1:i+1,i+w]){
      const v=lookup.get(labels[j]);
      if(v!==undefined&&u!==v)links.add(Math.min(u,v)*8+Math.max(u,v));
    }
  }
  out.parts=best.map(({color,box,area})=>[color,...box,area]);
  out.contacts=Array.from(links,k=>[k>>3,k%8]);
  return out;
}

export function compareStructure(before,after){
  if(!before||!after)return [];
  // A fragmented plate or an opaque frame is not a reliable object outline.
  for(const s of [before,after]){
    if(s.background==='unknown'||s.contours==='complex'||s.shells>16||s.holes>16)return [];
  }
  const hints=[];
  if(before.holes>after.holes)hints.push('fewer openings');
  if(before.shells>after.shells)hints.push('fewer separate silhouettes');
  if(before.axisDeg!==null&&after.axisDeg!==null){
    const delta=Math.abs(before.axisDeg-after.axisDeg);
    if(Math.min(delta,180-delta)>=35)hints.push('major axis shifted');
  }
  return hints;
}

// Camera images use a bounded local palette only for analysis. The model sees the preview in color.
export function describeReference({width,height,data}){
  if(width<1||height<1||width>256||height>256||data.length!==width*height*4)throw Error('参考画像サイズが不正です。');
  const palette=[],table=new Map(),pixels=new Int16Array(width*height).fill(-1);
  for(let i=0;i<pixels.length;i++){
    const k=i*4;if(data[k+3]<32)continue;
    const rgb=(data[k]>>4)*256+(data[k+1]>>4)*16+(data[k+2]>>4);
    if(!table.has(rgb)){
      table.set(rgb,palette.length);
      palette.push('#'+rgb.toString(16).padStart(3,'0').replace(/./g,v=>v+v));
    }
    pixels[i]=table.get(rgb);
  }
  return inspectStructure({width,height,palette,pixels});
}
