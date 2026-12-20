import {resolutionStrategy,resolveParts} from './draw-resolution.mjs?rev=phase11-1';
import {toOklab,perceptualRamp} from './draw-ai-pixel-methods.mjs?rev=20261215-pixel-methods-1';

const hex=c=>typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c);
const directions={nw:[-1,-1],ne:[1,-1],sw:[-1,1],se:[1,1]};
export const materials=['flat','round','metal','wood','cloth','skin','leaf','water','glass','stone','mark'];
const roles=['mass','boundary','shadow','light','accent','pattern','contact','reflection'];
export function designBudget(w,h){
  const s=Math.min(w,h);
  return s<=8?5:s<=16?9:s<=24?12:s<=32?16:s<=64?24:s<=128?32:48;
}
function distance(a,b){return (a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;}
function palettePicker(locked,max){
  const colors=[],labs=[],cache=new Map();
  const insert=c=>{colors.push(c);labs.push(toOklab(c));};
  const allowed=[...new Set(locked.filter(hex).map(c=>c.toLowerCase()))];
  for(const c of allowed)insert(c);
  if(locked.length&&!colors.length)throw Error('指定パレットに不透明色がありません。');
  function pick(c){
    if(cache.has(c))return cache.get(c);
    const lab=toOklab(c);
    let best=-1,min=Infinity;
    labs.forEach((v,i)=>{const d=distance(lab,v);if(d<min){min=d;best=i;}});
    if(!locked.length&&colors.length<max&&min>0.0012){best=colors.length;insert(c);}
    cache.set(c,best);return best;
  }
  return {pick,colors};
}
// Fill at pixel centres and include the actual vertex path, including thin tips.
function raster(points,w,h,id,map){
  let lo=h,hi=-1;
  for(let j=0;j<points.length;j++){
    const a=points[j],b=points[(j+1)%points.length];
    if(!Number.isInteger(a?.x)||!Number.isInteger(a?.y)||a.x<0||a.y<0||a.x>=w||a.y>=h)throw Error('パーツがキャンバスの外です。');
    lo=Math.min(lo,a.y);hi=Math.max(hi,a.y);
  }
  for(let y=lo;y<=hi;y++){
    const cuts=[];
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const a=points[j],b=points[i];
      if((a.y>y)!==(b.y>y))cuts.push(a.x+(y-a.y)*(b.x-a.x)/(b.y-a.y));
    }
    cuts.sort((a,b)=>a-b);
    for(let i=0;i+1<cuts.length;i+=2)map.fill(id,y*w+Math.ceil(cuts[i]),y*w+Math.floor(cuts[i+1])+1);
  }
  for(let j=0;j<points.length;j++){
    const a=points[j],b=points[(j+1)%points.length],dx=b.x-a.x,dy=b.y-a.y,n=Math.max(1,Math.abs(dx),Math.abs(dy));
    for(let k=0;k<=n;k++)map[Math.round(a.y+dy*k/n)*w+Math.round(a.x+dx*k/n)]=id;
  }
}
export function designScene(scene,w,h,{mask,locked=[],signal,maxColors=48,targetWidth=w,targetHeight=h}={}){
  let {parts,light,ambient,key}=scene;
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>1028||h>1028||mask&&mask.length!==w*h||
    !Array.isArray(parts)||!parts.length||parts.length>32||!Object.hasOwn(directions,light)||!hex(ambient)||!hex(key))throw Error('構図または光源の指定が不正です。');
  const strategy=resolutionStrategy(targetWidth,targetHeight,scene.intent);
  const adaptive=parts.some(p=>p?.feature!==undefined);
  const resolved=adaptive?resolveParts(parts,w,h,strategy):{parts,omitted:[],merged:[]};
  parts=resolved.parts;
  if(locked.length>maxColors){
    const candidates=[...new Set(locked.filter(hex))];
    const targets=parts.map(p=>toOklab(p.color));
    const ranked=candidates.map(c=>({c,loss:Math.min(...targets.map(t=>distance(t,toOklab(c))))}));
    locked=ranked.sort((a,b)=>a.loss-b.loss).slice(0,maxColors).map(p=>p.c);
    if(!locked.length)throw Error('使用可能な色がありません。');
  }
  const n=w*h,owner=new Uint8Array(n),role=new Uint8Array(n),depth=new Uint16Array(n);
  const {pick,colors}=palettePicker(locked,Math.min(maxColors,designBudget(w,h)));
  const counts=[],ramps=[],planes=[null];
  for(const [j,p] of parts.entries()){
    signal?.throwIfAborted();
    if(!hex(p.color)||!materials.includes(p.material)||!roles.includes(p.role)||typeof p.name!=='string'||!p.name.trim()||p.name.length>64||
      !Array.isArray(p.points)||!p.points.length||p.points.length>64)throw Error('パーツの形状・材質・役割を確認してください。');
    const tiny=!adaptive&&Math.min(w,h)<=8&&p.role==='accent'&&p.points.every(v=>Number.isInteger(v.x)&&Number.isInteger(v.y)&&v.x>=0&&v.x<w&&v.y>=0&&v.y<h);
    const xs=p.points.map(v=>v.x),ys=p.points.map(v=>v.y);
    const left=Math.min(...xs),top=Math.min(...ys),rx=(Math.max(...xs)-left+1)/2,ry=(Math.max(...ys)-top+1)/2;
    if(tiny&&rx<=1&&ry<=1){
      // Collapse a tiny mark to its outward-facing pixel so paired details retain a gap.
      const x=left+rx<w/2?left:Math.max(...xs);
      owner[top*w+x]=j+1;
    }else raster(p.points,w,h,j+1,owner);
    planes.push({cx:left+rx-.5,cy:top+ry-.5,rx,ry});
    counts.push({name:p.name,role:p.role,area:0});
  }
  // Chamfer distance on visible parts. A mask clips output only.
  const at=(x,y)=>x<0||y<0||x>=w||y>=h?0:owner[y*w+x];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,id=owner[i];
    if(!id)continue;
    depth[i]=at(x-1,y)!==id||at(x,y-1)!==id?1:1+Math.min(depth[i-1],depth[i-w]);
    if(!mask||mask[i])counts[id-1].area++;
  }
  const peak=new Uint16Array(parts.length+1);
  for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){
    const i=y*w+x,id=owner[i];if(!id)continue;
    depth[i]=at(x+1,y)!==id||at(x,y+1)!==id?1:Math.min(depth[i],1+Math.min(depth[i+1],depth[i+w]));
    peak[id]=Math.max(peak[id],depth[i]);
  }
  // Reserve identity colors before optional shading.
  const order=parts.map((_,i)=>i).filter(i=>counts[i].area).sort((a,b)=>(parts[b].rank??0)-(parts[a].rank??0)||Number(parts[b].role==='accent')-Number(parts[a].role==='accent')||counts[b].area-counts[a].area);
  for(const i of order){
    const p=parts[i],c=p.color.toLowerCase();
    ramps[i+1]={base:pick(c),dark:perceptualRamp(c,ambient,6)[2],bright:perceptualRamp(c,key,6)[p.material==='metal'?4:2],bounce:perceptualRamp(c,ambient,6)[1]};
  }
  for(const i of order)if(strategy.tier!=='symbol'&&peak[i+1]>1&&parts[i].role==='mass'&&parts[i].material!=='flat')pick(ramps[i+1].dark);
  const pixels=new Int16Array(n).fill(-1),[lx,ly]=directions[light];
  const z=(x,y,id)=>at(x,y)===id?depth[y*w+x]:0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,id=owner[i];
    if(!id||mask&&!mask[i])continue;
    const p=parts[id-1],r=ramps[id],m=p.material;
    let tone=r.base,semantic=p.role;
    if(strategy.tier!=='symbol'&&semantic==='mass'&&m!=='mark'&&m!=='flat'&&peak[id]>1){
      const d=depth[i],step=Math.max(1,Math.round(peak[id]*0.55));
      const nx=z(x-step,y,id)-z(x+step,y,id),ny=z(x,y-step,id)-z(x,y+step,id);
      const {cx,cy,rx,ry}=planes[id];
      const u=(x-cx)/rx,v=(y-cy)/ry;
      const curved=m==='round'||m==='skin'||m==='cloth'||m==='leaf';
      const facing=(lx*nx+ly*ny)/step;
      // Project a shallow convex plane on the part, then bend normals at its actual contour.
      const dot=curved ? .85*(lx*u+ly*v)+.52*Math.sqrt(Math.max(0,1-u*u-v*v))+.2*facing:facing;

      const blocks=j=>j>id&&parts[j-1].role==='mass';
      const contact=blocks(at(x+lx,y))||blocks(at(x,y+ly));
      const specular=m==='metal'||m==='glass'||m==='water';
      if(contact){tone=pick(r.dark);semantic='contact';}
      else if(dot<(curved?-.15:-.45)){
        const reflect=specular&&d===1&&peak[id]>=4;
        tone=pick(reflect?r.bounce:r.dark);semantic=reflect?'reflection':'shadow';
      }else if(dot>(specular?0.6:1.28)&&peak[id]>=3&&(m!=='metal'||d/peak[id]<.5)){
        tone=pick(r.bright);semantic='light';
      }else if(m==='leaf'&&d===peak[id]&&peak[id]>=4){tone=pick(r.bright);semantic='pattern';}
    }
    pixels[i]=tone;role[i]=roles.indexOf(semantic)+1;
  }
  // Consolidate only synthesized shading. Never erase geometry, ink or authored accents.
  const original=pixels.slice(),labels=role.slice();
  for(let i=0;i<n;i++){
    const id=owner[i],p=parts[id-1];
    if(!id||p.role!=='mass'||pixels[i]<0||peak[id]<=1||p.material==='flat')continue;
    if((i%w>0&&owner[i-1]===id&&original[i-1]===original[i])||
      (i%w<w-1&&owner[i+1]===id&&original[i+1]===original[i])||
      (owner[i-w]===id&&original[i-w]===original[i])||(owner[i+w]===id&&original[i+w]===original[i]))continue;
    const x=i%w,y=Math.floor(i/w);
    const around=[x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1].filter(j=>owner[j]===id&&original[j]>=0);
    if(around.length<2||around.some(j=>original[j]===original[i]))continue;
    const neighbor=around.find(j=>around.filter(k=>original[k]===original[j]).length>=2);
    if(neighbor!==undefined){pixels[i]=original[neighbor];role[i]=labels[neighbor];}
  }
  const runs=[];
  for(let y=0;y<h;y++)for(let x=0;x<w;){
    const x1=x,c=pixels[y*w+x++];
    while(x<w&&pixels[y*w+x]===c)x++;
    if(c>=0)runs.push({x1,x2:x-1,y,colorIndex:c});
    if(runs.length>131072)throw Error('対象を小さな領域に分けてください。');
  }
  if(!runs.length)throw Error('範囲内に描けるパーツがありません。');
  const histogram={};
  for(const v of role)if(v)histogram[roles[v-1]]=(histogram[roles[v-1]]||0)+1;
  const landmarks=parts.flatMap((p,j)=>p.rank>=4?[{name:p.name,index:j+1,rank:p.rank,remappedColor:!!ramps[j+1]&&colors[ramps[j+1].base]!==p.color.toLowerCase()}]:[]);
  if(mask)for(let i=0;i<owner.length;i++)if(!mask[i])owner[i]=0;
  return {runs,colors,owner,role,pixels,summary:{...(adaptive?{tier:strategy.tier,landmarks,omitted:resolved.omitted,merged:resolved.merged}:{}),parts:counts,light,roles:histogram,hidden:counts.filter(c=>!c.area).map(c=>c.name),usedColors:new Set(runs.map(r=>r.colorIndex)).size}};
}

// Native four-connected color components. Keep only the largest regions in model context.
export function analyzeRegions({width:w,height:h,pixels,palette},includeMap=false){
  const n=w*h;
  if(n>262144)return null;
  const ids=new Int32Array(n),queue=new Int32Array(n),largest=[];
  const light=palette.map(c=>toOklab(c.slice(0,7))[0]);
  let count=0,singles=0,area=0,sx=0,sy=0,low=1,high=0;
  for(let i=0;i<n;i++){
    const c=pixels[i];
    if(ids[i]||c<0||!palette[c]||palette[c].endsWith('00')&&palette[c].length===9)continue;
    let head=0,end=1,left=w,right=0,top=h,bottom=0;
    queue[0]=i;ids[i]=++count;
    const visit=j=>{if(!ids[j]&&pixels[j]===c){ids[j]=count;queue[end++]=j;}};
    while(head<end){
      const j=queue[head++],x=j%w,y=Math.floor(j/w);
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      sx+=x;sy+=y;
      if(x)visit(j-1);if(x+1<w)visit(j+1);if(y)visit(j-w);if(y+1<h)visit(j+w);
    }
    area+=end;low=Math.min(low,light[c]);high=Math.max(high,light[c]);
    if(end===1)singles++;
    if(largest.length<8||end>largest.at(-1).area){
      largest.push({color:palette[c],area:end,box:[left,top,right,bottom]});
      largest.sort((a,b)=>b.area-a.area);if(largest.length>8)largest.pop();
    }
  }
  return {count,singles,largest,center:area?[Math.round(sx/area),Math.round(sy/area)]:null,
    lightnessSpan:area?+(high-low).toFixed(3):0,...(includeMap?{ids}:{})};
}

export async function buildScene(scene,w,h,options={}){
  const {signal,...settings}=options;
  signal?.throwIfAborted();
  if(w*h<16384||typeof Worker==='undefined')return designScene(scene,w,h,options);
  let worker;
  try{worker=new Worker('/js/creation/draw-design-worker.mjs?rev=phase11-1',{type:'module'});}
  catch{return designScene(scene,w,h,options);}
  let timer,abort;
  try{
    return await new Promise((resolve,reject)=>{
      abort=()=>reject(new DOMException('Cancelled','AbortError'));
      signal?.addEventListener('abort',abort,{once:true});
      timer=setTimeout(()=>reject(Error('構図を分けて再試行してください。')),15000);
      worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
      worker.onerror=()=>reject(Error('描画処理を開始できません。ページを更新してください。'));
      worker.postMessage({scene,w,h,settings});
    });
  }finally{
    worker.terminate();clearTimeout(timer);signal?.removeEventListener('abort',abort);
  }
}
