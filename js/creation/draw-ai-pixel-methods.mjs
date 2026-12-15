// Deterministic operations on the native Draw grid. All coordinates are integers.
export const GRID_SYMBOLS='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const hex=/^#[0-9a-f]{6}$/i;
export function gridRuns(rows,colors,origin,width,height,mask=null) {
  if(!Array.isArray(colors)||colors.length<1||colors.length>GRID_SYMBOLS.length||
    !colors.every(c=>typeof c==='string'&&hex.test(c))||!Array.isArray(rows)||!rows.length||rows.length>128||
    !rows.every(r=>typeof r==='string'&&r.length>0&&r.length<=128&&r.length===rows[0].length)||
    !Number.isInteger(origin?.x)||!Number.isInteger(origin?.y)||origin.x<0||origin.y<0||
    origin.x+rows[0].length>width||origin.y+rows.length>height)throw Error('グリッドの寸法または色が不正です。');
  const runs=[];
  for(let dy=0;dy<rows.length;dy++){
    const y=origin.y+dy;let start=-1,last=null;
    for(let dx=0;dx<=rows[dy].length;dx++){
      const ch=rows[dy][dx],n=ch===undefined||ch==='.'?-2:ch==='_'?-1:GRID_SYMBOLS.indexOf(ch);
      if(ch!==undefined&&ch!=='.'&&ch!=='_'&&(n<0||n>=colors.length))throw Error('グリッドの記号が不正です。');
      const x=origin.x+dx,v=dx===rows[dy].length||mask&&!mask[y*width+x]?-2:n;
      if(v!==last){
        if(last!==null&&last!==-2)runs.push({y,x1:start,x2:x-1,colorIndex:last===-1?null:last});
        start=x;last=v;
      }
    }
  }
  return runs;
}
export function mirroredRuns(doc,box,axis,mask=null) {
  if(!['horizontal','vertical'].includes(axis))throw Error('対称軸が不正です。');
  const runs=[];
  for(let y=box.y;y<box.y+box.height;y++){
    let start=-1,last=-2;
    for(let x=box.x;x<=box.x+box.width;x++){
      let v=-2;
      if(x<box.x+box.width&&(!mask||mask[y*doc.width+x])){
        const sx=axis==='horizontal'?box.x+box.width-1-(x-box.x):x;
        const sy=axis==='vertical'?box.y+box.height-1-(y-box.y):y;
        v=doc.pixels[sy*doc.width+sx];
      }
      if(v!==last){
        if(last!==-2)runs.push({y,x1:start,x2:x-1,colorIndex:last<0?null:last});
        start=x;last=v;
      }
    }
  }
  return runs;
}
export function outlineRuns(doc,box,colorIndex,diagonal,mask=null) {
  const runs=[],dirs=diagonal?[-1,0,1].flatMap(y=>[-1,0,1].filter(x=>x||y).map(x=>[x,y])):[[1,0],[-1,0],[0,1],[0,-1]];
  for(let y=box.y;y<box.y+box.height;y++){
    let start=-1;
    for(let x=box.x;x<=box.x+box.width;x++){
      const ok=x<box.x+box.width&&doc.pixels[y*doc.width+x]<0&&(!mask||mask[y*doc.width+x])&&
        dirs.some(([dx,dy])=>{const nx=x+dx,ny=y+dy;return nx>=0&&ny>=0&&nx<doc.width&&ny<doc.height&&doc.pixels[ny*doc.width+nx]>=0&&(!mask||mask[ny*doc.width+nx]);});
      if(ok&&start<0)start=x;
      if(!ok&&start>=0){runs.push({y,x1:start,x2:x-1,colorIndex});start=-1;}
    }
  }
  return runs;
}
const linear=c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;
const srgb=c=>c<=0.0031308?12.92*c:1.055*c**(1/2.4)-0.055;
export function toOklab(hexColor){
  if(!hex.test(hexColor))throw Error('色が不正です。');
  const [r,g,b]=[1,3,5].map(i=>linear(parseInt(hexColor.slice(i,i+2),16)/255));
  const l=Math.cbrt(0.4122214708*r+0.5363325363*g+0.0514459929*b);
  const m=Math.cbrt(0.2119034982*r+0.6806995451*g+0.1073969566*b);
  const s=Math.cbrt(0.0883024619*r+0.2817188376*g+0.6299787005*b);
  return [0.2104542553*l+0.793617785*m-0.0040720468*s,1.9779984951*l-2.428592205*m+0.4505937099*s,0.0259040371*l+0.7827717662*m-0.808675766*s];
}
function fromOklab([L,a,b]){
  const l=(L+0.3963377774*a+0.2158037573*b)**3,m=(L-0.1055613458*a-0.0638541728*b)**3,s=(L-0.0894841775*a-1.291485548*b)**3;
  return '#'+[4.0767416621*l-3.3077115913*m+0.2309699292*s,-1.2684380046*l+2.6097574011*m-0.3413193965*s,-0.0041960863*l-0.7034186147*m+1.707614701*s]
    .map(v=>Math.round(Math.max(0,Math.min(1,srgb(v)))*255).toString(16).padStart(2,'0')).join('');
}
export function perceptualRamp(from,to,steps){
  if(!Number.isInteger(steps)||steps<2||steps>16)throw Error('色数が不正です。');
  const a=toOklab(from),b=toOklab(to);
  return Array.from({length:steps},(_,i)=>i===0?from.toLowerCase():i===steps-1?to.toLowerCase():fromOklab(a.map((v,j)=>v+(b[j]-v)*i/(steps-1))));
}
export function colorDistance(a,b){
  const x=toOklab(a),y=toOklab(b);
  return Math.hypot(...x.map((v,i)=>v-y[i]));
}
// Compare the actual native cel. These metrics do not establish semantic quality.
export function measurePixelQuality(before,after){
  const a=before.doc,b=after.doc;
  if(a.width!==b.width||a.height!==b.height)return {comparable:false};
  const color=(d,i)=>d.pixels[i]<0?null:(d.palette[d.pixels[i]]?.toLowerCase().replace(/^(#[0-9a-f]{6})00$/,'')||null);
  let changed=0,outsideSelection=0,opaque=0,isolated=0,transparentAdded=0,transparentRemoved=0;
  let x1=b.width,y1=b.height,x2=-1,y2=-1;
  const colors=new Set();
  for(let i=0;i<b.pixels.length;i++){
    const x=i%b.width,y=Math.floor(i/b.width),old=color(a,i),next=color(b,i);
    if(old!==next){changed++;if(before.mask&&!before.mask[i])outsideSelection++;
      x1=Math.min(x1,x);y1=Math.min(y1,y);x2=Math.max(x2,x);y2=Math.max(y2,y);
      if(old!==null&&next===null)transparentAdded++;
      if(old===null&&next!==null)transparentRemoved++;
    }
    if(next===null)continue;
    opaque++;colors.add(next);
    const neighbors=[x>0?i-1:-1,x+1<b.width?i+1:-1,y>0?i-b.width:-1,y+1<b.height?i+b.width:-1];
    if(!neighbors.some(j=>j>=0&&color(b,j)===next))isolated++;
  }
  return {comparable:true,changed,outsideSelection,opaque,colors:colors.size,isolated,transparentAdded,transparentRemoved,
    bounds:changed?{x:x1,y:y1,width:x2-x1+1,height:y2-y1+1}:null};
}

export function cubicPoints(points){
  if(!Array.isArray(points)||points.length!==4)throw Error('曲線には4点が必要です。');
  const length=points.slice(1).reduce((n,p,i)=>n+Math.hypot(p.x-points[i].x,p.y-points[i].y),0);
  const steps=Math.max(1,Math.min(256,Math.ceil(length*2))),out=[];
  for(let i=0;i<=steps;i++){
    const t=i/steps,u=1-t;
    const p={x:Math.round(u**3*points[0].x+3*u*u*t*points[1].x+3*u*t*t*points[2].x+t**3*points[3].x),
      y:Math.round(u**3*points[0].y+3*u*u*t*points[1].y+3*u*t*t*points[2].y+t**3*points[3].y)};
    if(!out.length||p.x!==out.at(-1).x||p.y!==out.at(-1).y)out.push(p);
  }
  return out;
}
export function sparkRuns(center,radius,count,seed,width,height,mask=null){
  if(!Number.isInteger(radius)||radius<1||radius>64||!Number.isInteger(count)||count<1||count>128||
    !Number.isInteger(seed)||seed<0||seed>65535)throw Error('エフェクト設定が不正です。');
  let state=seed>>>0;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const cells=new Set();
  for(let i=0;i<count;i++){
    const angle=random()*Math.PI*2,dist=radius*(0.3+0.7*random()),length=1+random()*Math.min(5,radius);
    for(let j=0;j<Math.ceil(length);j++){
      const d=dist-j,x=Math.round(center.x+Math.cos(angle)*d),y=Math.round(center.y+Math.sin(angle)*d);
      if(x>=0&&y>=0&&x<width&&y<height&&(!mask||mask[y*width+x]))cells.add(y*width+x);
    }
  }
  return [...cells].sort((a,b)=>a-b).map(i=>({x:i%width,y:Math.floor(i/width)}));
}
