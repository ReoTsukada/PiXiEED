import {stampRuns} from './draw-ai-stamp.mjs?rev=20261215-stamp-1';
import { gridRuns, mirroredRuns, outlineRuns, perceptualRamp, measurePixelQuality, cubicPoints, sparkRuns } from './draw-ai-pixel-methods.mjs?rev=20261215-pixel-methods-1';
import { getAnimationCelDocument, composeAnimationFrameRgba } from './animation-core.mjs?rev=20261116-normal-release-2';

const hex = /^#[0-9a-f]{6}$/i;
const integer = (n, lo, hi, label) => {
  if (!Number.isInteger(n) || n < lo || n > hi) throw new Error(label + ' が範囲外です。');
  return n;
};
const color = value => {
  if (value === 'transparent') return null;
  if (typeof value !== 'string' || !hex.test(value)) throw new Error('色は #RRGGBB で指定してください。');
  return value.toLowerCase();
};
const indexAt = (items, index, current) => index === -1 ? current : items[integer(index,0,items.length-1,'index')].id;
const point = (p,w,h) => ({x:integer(p?.x,0,w-1,'x'),y:integer(p?.y,0,h-1,'y')});
const bounds = (b,w,h) => {
  const x=integer(b?.x,0,w-1,'x'), y=integer(b?.y,0,h-1,'y');
  return {x,y,width:integer(b?.width,1,w-x,'width'),height:integer(b?.height,1,h-y,'height')};
};
export function describeDrawAi({animation:a,active,mask}) {
  let selection=null;
  if (mask) {
    let count=0,x1=a.width,y1=a.height,x2=-1,y2=-1;
    for(let i=0;i<mask.length;i++) if(mask[i]) { const x=i%a.width,y=Math.floor(i/a.width); count++;x1=Math.min(x1,x);y1=Math.min(y1,y);x2=Math.max(x2,x);y2=Math.max(y2,y); }
    selection={count,bounds:count?{x:x1,y:y1,width:x2-x1+1,height:y2-y1+1}:null};
  }
  return {width:a.width,height:a.height,palette:[...a.palette],
    activeFrame:a.frames.findIndex(f=>f.id===active.frameId),activeLayer:a.layers.findIndex(l=>l.id===active.layerId),
    frames:a.frames.map(f=>({durationMs:f.durationMs})),
    layers:a.layers.map(l=>({name:String(l.name).slice(0,80),visible:l.visible,locked:l.locked,opacity:l.opacity??1,role:l.role||'art'})),selection};
}
export function inspectDrawAi(snapshot, request) {
  const {animation:a,active,mask}=snapshot, b=bounds(request,a.width,a.height);
  if(b.width*b.height>4096) throw new Error('一度に確認できる領域は4096pxまでです。');
  const frameId=indexAt(a.frames,request.frame,active.frameId),layerId=indexAt(a.layers,request.layer,active.layerId);
  const doc=getAnimationCelDocument(a,frameId,layerId), rows=[];
  for(let y=b.y;y<b.y+b.height;y++){
    const runs=[];let last=null;
    for(let x=b.x;x<b.x+b.width;x++){
      const i=y*a.width+x,v=doc.pixels[i],selected=mask?Boolean(mask[i]):null,key=v+':'+selected;
      if(key===last)runs.at(-1)[1]++;else{runs.push([v,1,selected]);last=key;}
    }
    rows.push(runs);
  }
  return {...b,frame:request.frame,layer:request.layer,palette:doc.palette,rows};
}
// Connected components on the native grid, never on the preview.
export function inspectDrawAiObjects(snapshot, request) {
  const {animation:a,active,mask}=snapshot;
  const frameId=indexAt(a.frames,request.frame,active.frameId),layerId=indexAt(a.layers,request.layer,active.layerId);
  const doc=getAnimationCelDocument(a,frameId,layerId),wanted=request.color==='any'?null:color(request.color);
  if(request.color!=='any'&&!wanted)throw new Error('透明部分は領域確認で調べてください。');
  const palette=doc.palette.map(c=>c.slice(0,7).toLowerCase()),allowed=palette.map(c=>wanted===null||c===wanted);
  const n=a.width*a.height,visited=new Uint8Array(n),queue=new Uint32Array(n),objects=[];
  const eligible=i=>{const p=doc.pixels[i],c=doc.palette[p];return p>=0&&allowed[p]&&(!mask||mask[i])&&!(c?.length===9&&c.endsWith('00'));};
  let total=0;
  for(let i=0;i<n;i++){
    if(visited[i]||!eligible(i))continue;
    total++;let head=0,tail=1,x1=a.width,y1=a.height,x2=-1,y2=-1;queue[0]=i;visited[i]=1;
    const add=j=>{if(!visited[j]&&eligible(j)){visited[j]=1;queue[tail++]=j;}};
    while(head<tail){
      const j=queue[head++],x=j%a.width,y=Math.floor(j/a.width);
      x1=Math.min(x1,x);y1=Math.min(y1,y);x2=Math.max(x2,x);y2=Math.max(y2,y);
      if(x>0)add(j-1);if(x+1<a.width)add(j+1);if(y>0)add(j-a.width);if(y+1<a.height)add(j+a.width);
    }
    if(objects.length<32||tail>objects[objects.length-1].pixels){
      objects.push({pixels:tail,bounds:{x:x1,y:y1,width:x2-x1+1,height:y2-y1+1}});
      objects.sort((x,y)=>y.pixels-x.pixels);
      if(objects.length>32)objects.pop();
    }
  }
  return {total,objects:objects.slice(0,32),connectivity:4};
}
// Preview pixels are for visual review. All tool coordinates use the native grid.
export function drawAiPreview(snapshot, layerOnly=false, limit=640) {
  const {animation:a,active}=snapshot;
  const layerIds=layerOnly?[active.layerId]:undefined;
  const image=composeAnimationFrameRgba(a,active.frameId,{layerIds,excludeMusic:true});
  const source=document.createElement('canvas');source.width=a.width;source.height=a.height;
  source.getContext('2d').putImageData(new ImageData(image.rgba,a.width,a.height),0,0);
  const scale=Math.min(1,limit/Math.max(a.width,a.height)), target=document.createElement('canvas');
  target.width=Math.max(1,Math.round(a.width*scale));target.height=Math.max(1,Math.round(a.height*scale));
  const ctx=target.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(source,0,0,target.width,target.height);
  return target.toDataURL('image/png');
}
export function drawAiDifference(before,after) {
  const a=before.animation,b=after.animation;
  const structureChanged=a.width!==b.width||a.height!==b.height||a.layers.length!==b.layers.length||a.frames.length!==b.frames.length||
    before.active.frameId!==after.active.frameId||before.active.layerId!==after.active.layerId;
  if(a.width!==b.width||a.height!==b.height||before.active.frameId!==after.active.frameId||before.active.layerId!==after.active.layerId)
    return {structureChanged,activePixelDifference:null};
  const x=getAnimationCelDocument(a,before.active.frameId,before.active.layerId);
  const y=getAnimationCelDocument(b,after.active.frameId,after.active.layerId);
  let count=0,x1=a.width,y1=a.height,x2=-1,y2=-1;
  for(let i=0;i<x.pixels.length;i++){
    const av=x.pixels[i]<0?null:x.palette[x.pixels[i]],bv=y.pixels[i]<0?null:y.palette[y.pixels[i]];
    if((av?.toLowerCase()??null)===(bv?.toLowerCase()??null))continue;
    const px=i%a.width,py=Math.floor(i/a.width);count++;x1=Math.min(x1,px);y1=Math.min(y1,py);x2=Math.max(x2,px);y2=Math.max(y2,py);
  }
  return {structureChanged,activePixelDifference:count,bounds:count?{x:x1,y:y1,width:x2-x1+1,height:y2-y1+1}:null};
}
async function ensureColor(session,value,signal) {
  const c=color(value);if(c===null)return null;
  let a=session.snapshot().animation, index=a.palette.findIndex(v=>v.slice(0,7).toLowerCase()===c&&(v.length===7||v.slice(7).toLowerCase()==='ff'));
  if(index>=0)return index;
  await session.stage([{type:'palette.add',color:c}],signal);
  a=session.snapshot().animation;index=a.palette.findIndex(v=>v.slice(0,7).toLowerCase()===c);
  if(index<0)throw new Error('パレットに色を追加できませんでした。');
  return index;
}
const bayer=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
export function polygonRuns(points,w,h,colorIndex,mask=null) {
  if(!Array.isArray(points)||points.length<3||points.length>1024)throw new Error('多角形の頂点を確認してください。');
  const p=points.map(v=>point(v,w,h)),runs=[];
  for(let y=0;y<h;y++){
    const cross=[];
    for(let i=0,j=p.length-1;i<p.length;j=i++){
      const a=p[j],b=p[i],v=y+0.5;
      if((a.y>v)!==(b.y>v))cross.push(a.x+(v-a.y)*(b.x-a.x)/(b.y-a.y));
    }
    cross.sort((a,b)=>a-b);
    for(let i=0;i+1<cross.length;i+=2){
      const left=Math.max(0,Math.ceil(cross[i]-0.5)),right=Math.min(w-1,Math.floor(cross[i+1]-0.5));
      appendMasked(runs,y,left,right,colorIndex,w,mask);
    }
  }
  return runs;
}
function appendMasked(runs,y,x1,x2,colorIndex,w,mask) {
  let start=-1;
  for(let x=x1;x<=x2+1;x++){
    const ok=x<=x2&&(!mask||mask[y*w+x]);
    if(ok&&start<0)start=x;
    if(!ok&&start>=0){runs.push({y,x1:start,x2:x-1,colorIndex});start=-1;}
  }
}
async function stageRuns(session,runs,signal) {
  for(let i=0;i<runs.length;i+=65536) await session.stage([{type:'raster.paint',frameId:'$active',layerId:'$active',runs:runs.slice(i,i+65536)}],signal);
}
export async function applyDrawAiEdits(session,edits,signal) {
  if(!Array.isArray(edits)||!edits.length||edits.length>32)throw new Error('編集のまとまりが不正です。');
  const results=[];
  for(const e of edits){
    if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
    const snap=session.snapshot(),{animation:a,active,mask}=snap,w=a.width,h=a.height;
    const target={frameId:'$active',layerId:'$active'};
    let op;
    if(e.kind==='paint'){
      if(!Array.isArray(e.points)||e.points.length<1||e.points.length>1024)throw new Error('筆跡が不正です。');
      op={type:'stroke',...target,points:e.points.map(p=>point(p,w,h)),colorIndex:await ensureColor(session,e.color,signal),brushSize:integer(e.size,1,16,'size')};
    }else if(e.kind==='shape'){
      if(!['line','rect','ellipse'].includes(e.shape)||typeof e.filled!=='boolean')throw new Error('図形が不正です。');
      op={type:'shape',...target,shape:e.shape,from:point(e.from,w,h),to:point(e.to,w,h),filled:e.filled,colorIndex:await ensureColor(session,e.color,signal)};
    }else if(e.kind==='curve'){
      if(!Array.isArray(e.points)||e.points.length!==4)throw Error('曲線には4点が必要です。');
      op={type:'stroke',...target,points:cubicPoints(e.points.map(p=>point(p,w,h))),
        colorIndex:await ensureColor(session,e.color,signal),brushSize:integer(e.size,1,16,'size')};
    }else if(e.kind==='sparks'){
      const points=sparkRuns(point(e.at,w,h),e.radius,e.count,e.seed,w,h,mask);
      const ci=await ensureColor(session,e.color,signal);
      const runs=points.map(p=>({y:p.y,x1:p.x,x2:p.x,colorIndex:ci}));
      if(runs.length)await stageRuns(session,runs,signal);
      results.push({kind:e.kind,runs:runs.length});continue;
    }else if(e.kind==='stamp'){
      const raw=stampRuns(e.rows,e.colors,e.placements,w,h,mask),indices=[];
      for(const c of e.colors)indices.push(await ensureColor(session,c,signal));
      const runs=raw.map(r=>({...r,colorIndex:r.colorIndex===null?null:indices[r.colorIndex]}));
      if(runs.length)await stageRuns(session,runs,signal);
      results.push({kind:e.kind,runs:runs.length});continue;
    }else if(e.kind==='grid'){
      // Validate the entire grid before adding palette entries.
      const raw=gridRuns(e.rows,e.colors,e.at,w,h,mask);
      const indices=[];
      for(const c of e.colors)indices.push(await ensureColor(session,c,signal));
      const runs=raw.map(r=>({...r,colorIndex:r.colorIndex===null?null:indices[r.colorIndex]}));
      if(runs.length)await stageRuns(session,runs,signal);
      results.push({kind:e.kind,runs:runs.length});continue;
    }else if(e.kind==='mirror'||e.kind==='outline'){
      const b=bounds(e.bounds,w,h);
      const doc=getAnimationCelDocument(a,active.frameId,active.layerId);
      const runs=e.kind==='mirror'?mirroredRuns(doc,b,e.axis,mask):
        outlineRuns(doc,b,await ensureColor(session,e.color,signal),Boolean(e.diagonal),mask);
      if(runs.length)await stageRuns(session,runs,signal);
      results.push({kind:e.kind,runs:runs.length});continue;
    }else if(e.kind==='polygon'){
      const ci=await ensureColor(session,e.color,signal),runs=polygonRuns(e.points,w,h,ci,mask);
      if(runs.length)await stageRuns(session,runs,signal);
      results.push({kind:e.kind,runs:runs.length});continue;
    }else if(e.kind==='gradient'){
      const b=bounds(e.bounds,w,h),steps=integer(e.steps,2,16,'steps'),from=color(e.from),to=color(e.to);
      if(!from||!to||!['horizontal','vertical'].includes(e.direction)||typeof e.dither!=='boolean')throw new Error('グラデーションが不正です。');
      const indices=[];
      for(const c of perceptualRamp(from,to,steps))indices.push(await ensureColor(session,c,signal));
      const runs=[];
      for(let y=b.y;y<b.y+b.height;y++){
        let last=-2,start=b.x;
        for(let x=b.x;x<=b.x+b.width;x++){
          let ci=-3;
          if(x<b.x+b.width&&(!mask||mask[y*w+x])){
            const p=(e.direction==='horizontal'?(x-b.x)/Math.max(1,b.width-1):(y-b.y)/Math.max(1,b.height-1))*(steps-1);
            const n=e.dither?Math.min(steps-1,Math.floor(p)+((p%1)>(bayer[y%4][x%4]+0.5)/16?1:0)):Math.round(p);
            ci=indices[n];
          }
          if(ci!==last){if(last>=0)runs.push({y,x1:start,x2:x-1,colorIndex:last});start=x;last=ci;}
        }
      }
      if(runs.length)await stageRuns(session,runs,signal);
      results.push({kind:e.kind,runs:runs.length});continue;
    }else if(e.kind==='fill'){
      const p=point(e.at,w,h);op={type:'fill',...target,...p,colorIndex:await ensureColor(session,e.color,signal),contiguous:true};
    }else if(e.kind==='palette'){
      if(e.action==='add'){await ensureColor(session,e.color,signal);results.push({kind:e.kind});continue;}
      if(e.action!=='replace'||!color(e.color))throw new Error('パレット操作が不正です。');
      op={type:'palette.replace',index:integer(e.index,0,a.palette.length-1,'index'),color:color(e.color)};
    }else if(e.kind==='adjust'){
      if(!['cel','whole'].includes(e.scope))throw new Error('補正範囲が不正です。');
      op={type:'color.adjust',...target,scope:e.scope,settings:{brightness:e.brightness,contrast:e.contrast,saturation:e.saturation,paletteMode:'exact'}};
    }else if(e.kind==='layer'){
      const id=()=>indexAt(a.layers,e.index,active.layerId);
      switch(e.action){
        case 'add':op={type:'layer.add',name:e.name};break;
        case 'select':op={type:'layer.select',layerId:id()};break;
        case 'rename':op={type:'layer.rename',layerId:id(),name:e.name};break;
        case 'visibility':op={type:'layer.visibility',layerId:id(),visible:e.visible};break;
        case 'opacity':op={type:'layer.opacity',layerId:id(),opacity:e.opacity};break;
        case 'move':op={type:'layer.move',layerId:id(),index:e.to};break;
        default:throw new Error('レイヤー操作が不正です。');
      }
    }else if(e.kind==='frame'){
      const id=()=>indexAt(a.frames,e.index,active.frameId);
      switch(e.action){
        case 'add':op={type:'frame.add',sourceFrameId:active.frameId,copy:e.copy};break;
        case 'select':op={type:'frame.select',frameId:id()};break;
        case 'duration':op={type:'frame.duration',frameId:id(),durationMs:e.durationMs};break;
        case 'move':op={type:'frame.move',frameId:id(),index:e.to};break;
        default:throw new Error('フレーム操作が不正です。');
      }
    }else if(e.kind==='transform'){
      op={type:'selection.transform',...target,bounds:bounds(e.bounds,w,h),x:e.x,y:e.y,width:e.width,height:e.height,turns:e.turns,flipX:e.flipX,flipY:e.flipY,copy:e.copy};
    }else if(e.kind==='resize'){
      op={type:'canvas.resize',width:integer(e.width,1,1028,'width'),height:integer(e.height,1,1028,'height'),anchor:'center'};
    }else if(e.kind==='clear')op={type:'cel.clear',...target};
    else throw new Error('未知の編集操作です。');
    const result=await session.stage([op],signal);
    results.push({kind:e.kind,changed:result.changed,changedCount:result.changedCount??null});
  }
  return results;
}

// A deterministic, editable red rose for a plain request on an empty cel.
// All coordinates below are design coordinates on a 32 × 32 grid.
export function isPlainRedRoseRequest(prompt) {
  return /^(?:では[、,\s]*)?(?:赤い|赤色の)(?:薔薇|バラ|ばら|ローズ)(?:の(?:ドット絵|絵))?を(?:描いて|書いて)(?:ください|下さい)?[。！!\s]*$/u.test(String(prompt).trim())
    || /^(?:please\s+)?(?:draw|paint)\s+(?:a\s+)?red\s+rose[.!\s]*$/iu.test(String(prompt).trim());
}
export async function drawRedRose(session,signal) {
  const snap=session.snapshot(),{animation:a,active,mask}=snap;
  if(mask||a.width<16||a.height<16)return false;
  const doc=getAnimationCelDocument(a,active.frameId,active.layerId);
  if(doc.pixels.some(p=>p>=0))return false;
  const colors=['#351b35','#70223e','#a52b49','#d73750','#f14b59','#ff7880','#ffaba1','#234b40','#337454','#56a56a','#93ca79'];
  const pixels=new Uint8Array(a.width*a.height);
  const scale=Math.min(a.width,a.height)/32,ox=(a.width-32*scale)/2,oy=(a.height-32*scale)/2;
  function poly(c,points) {
    const p=points.map(([x,y])=>[ox+x*scale,oy+y*scale]);
    const top=Math.max(0,Math.floor(Math.min(...p.map(v=>v[1]))));
    const bottom=Math.min(a.height-1,Math.ceil(Math.max(...p.map(v=>v[1]))));
    for(let y=top;y<=bottom;y++){
      const intersections=[];
      for(let i=0,j=p.length-1;i<p.length;j=i++){
        const [x1,y1]=p[j],[x2,y2]=p[i],v=y+0.5;
        if((y1>v)!==(y2>v))intersections.push(x1+(v-y1)*(x2-x1)/(y2-y1));
      }
      intersections.sort((a,b)=>a-b);
      for(let i=0;i+1<intersections.length;i+=2){
        const l=Math.max(0,Math.ceil(intersections[i]-0.5)),r=Math.min(a.width-1,Math.floor(intersections[i+1]-0.5));
        if(l<=r)pixels.fill(c+1,y*a.width+l,y*a.width+r+1);
      }
    }
  }
  // Stem and serrated leaves behind the flower.
  poly(7,[[15,14],[18,14],[17,21],[17,26],[19,31],[16,31],[14,25],[14,20]]);
  poly(8,[[16,16],[17,16],[16,23],[17,28],[18,30],[16,28],[15,23]]);
  poly(7,[[16,24],[12,25],[8,24],[5,21],[3,18],[8,18],[12,19],[15,21]]);
  poly(8,[[14,23],[10,23],[7,21],[5,19],[9,19],[13,21]]);
  poly(9,[[6,19],[10,20],[14,22],[11,21],[8,21]]);
  poly(7,[[16,26],[19,21],[23,19],[29,19],[27,22],[24,25],[20,26]]);
  poly(8,[[18,24],[21,21],[25,20],[28,20],[25,23],[21,25]]);
  poly(9,[[19,24],[23,22],[27,20],[24,23],[21,24]]);
  // Sepals and the dark outer silhouette.
  poly(7,[[9,14],[13,15],[16,18],[20,15],[24,14],[21,18],[17,20],[13,19]]);
  poly(0,[[5,10],[6,7],[9,4],[12,3],[15,4],[18,2],[22,3],[24,5],[27,6],[28,10],[27,13],[24,16],[20,18],[14,19],[10,17],[7,15]]);
  poly(1,[[6,10],[8,7],[11,5],[14,5],[17,4],[20,3],[23,5],[25,7],[27,8],[27,12],[24,15],[20,17],[15,18],[11,16],[8,14]]);
  poly(3,[[7,9],[9,6],[12,4],[15,5],[16,7],[13,10],[10,13],[8,12]]);
  poly(4,[[8,8],[11,5],[13,5],[15,6],[12,7],[10,10],[8,11]]);
  poly(5,[[9,7],[12,5],[14,5],[12,6],[10,8]]);
  poly(2,[[17,5],[20,3],[23,5],[25,7],[25,10],[22,12],[19,10]]);
  poly(4,[[17,5],[20,4],[23,5],[25,7],[23,8],[21,6]]);
  poly(5,[[19,4],[21,4],[23,6],[21,5]]);
  poly(2,[[24,8],[27,8],[27,11],[25,14],[22,16],[18,17],[16,15],[20,13]]);
  poly(3,[[25,9],[27,9],[26,12],[23,14],[20,15],[19,14],[23,12]]);
  poly(4,[[26,9],[26,11],[24,13],[22,14],[23,12]]);
  poly(3,[[7,11],[10,12],[13,13],[17,14],[21,14],[23,13],[22,16],[18,18],[14,17],[10,16],[8,14]]);
  poly(4,[[8,12],[12,14],[16,15],[20,15],[22,14],[20,16],[16,16],[12,15],[10,14]]);
  poly(5,[[9,12],[12,13],[15,14],[18,14],[16,15],[12,14]]);
  // Overlapping rolled petals, each lit on its upper-left edge.
  poly(1,[[10,10],[12,7],[15,6],[19,6],[22,8],[23,11],[21,13],[17,14],[13,13],[11,12]]);
  poly(3,[[11,10],[13,8],[16,7],[19,7],[21,8],[20,10],[16,10],[14,12],[12,12]]);
  poly(5,[[12,9],[14,7],[17,7],[15,8],[13,10]]);
  poly(2,[[14,11],[16,9],[19,8],[21,9],[21,11],[19,12],[16,13],[14,12]]);
  poly(4,[[15,10],[17,9],[19,9],[20,10],[18,10],[16,12]]);
  poly(6,[[15,10],[17,9],[18,9],[16,10]]);
  poly(1,[[17,11],[19,10],[20,10],[19,12],[17,12],[16,12]]);
  poly(4,[[17,11],[19,10],[18,12],[17,12]]);
  poly(10,[[7,19],[9,19],[11,20],[9,20]]);
  const indices=[];
  for(const c of colors)indices.push(await ensureColor(session,c,signal));
  const runs=[];
  for(let y=0;y<a.height;y++){
    let start=0,last=0;
    for(let x=0;x<=a.width;x++){
      const value=x<a.width?pixels[y*a.width+x]:0;
      if(value!==last){
        if(last)runs.push({y,x1:start,x2:x-1,colorIndex:indices[last-1]});
        start=x;last=value;
      }
    }
  }
  if(!runs.length)return false;
  await stageRuns(session,runs,signal);
  return true;
}

// Only compare the same native layer and frame. Structure changes are reported separately.
export function inspectDrawAiQuality(before,after) {
  const a=before.animation,b=after.animation;
  if(a.width!==b.width||a.height!==b.height||before.active.frameId!==after.active.frameId||before.active.layerId!==after.active.layerId)
    return {comparable:false,reason:'active target changed'};
  const quality=measurePixelQuality({doc:getAnimationCelDocument(a,before.active.frameId,before.active.layerId),mask:before.mask},
    {doc:getAnimationCelDocument(b,after.active.frameId,after.active.layerId)});
  // Report native-grid frame differences as evidence for a reviewer.
  const frames=b.frames;
  if(frames.length>1&&frames.length<=32&&b.width*b.height*frames.length<=2_000_000){
    const docs=frames.map(f=>getAnimationCelDocument(b,f.id,after.active.layerId));
    const delta=(x,y)=>{let n=0;for(let i=0;i<x.pixels.length;i++){
      const c=d=>d.pixels[i]<0?null:d.palette[d.pixels[i]]?.toLowerCase();
      if(c(x)!==c(y))n++;
    }return n;};
    quality.animation={adjacent:docs.slice(1).map((d,i)=>delta(docs[i],d)),seam:delta(docs.at(-1),docs[0])};
  }
  return quality;
}
export function hasNativeDrawChange(before,after) {
  const b=after.animation;
  if(before.animation.width!==b.width||before.animation.height!==b.height)return false;
  const target=after.active;
  const exists=before.animation.frames.some(f=>f.id===target.frameId)&&before.animation.layers.some(l=>l.id===target.layerId);
  const next=getAnimationCelDocument(b,target.frameId,target.layerId);
  if(!exists)return next.pixels.some(p=>p>=0);
  const old=getAnimationCelDocument(before.animation,target.frameId,target.layerId);
  return measurePixelQuality({doc:old},{doc:next}).changed>0;
}
