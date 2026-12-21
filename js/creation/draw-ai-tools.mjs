import {inspectStructure} from './draw-structure.mjs?rev=vision-1';
import {packSheet} from './draw-motion.mjs?rev=phase11-1';
import {resolutionStrategy,verifyLandmarks} from './draw-resolution.mjs?rev=phase11-1';
import {buildScene,analyzeRegions,designBudget} from './draw-native-design.mjs?rev=phase11-1';
import {inspectAlpha,inspectPaletteEdges,celCoverage,silhouette} from './draw-pixel-audit.mjs?rev=phase11-1';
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
  const target=selection?.bounds??a;
  return {resolution:resolutionStrategy(target.width,target.height),designBudget:designBudget(target.width,target.height),width:a.width,height:a.height,palette:[...a.palette],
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
  return {total,objects:objects.slice(0,32),connectivity:4,...(wanted===null?{structure:inspectStructure(doc,mask)}:{})};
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
// Small poses fit a single native-resolution contact sheet, without an extra model call.
export function drawCyclePreview(animation,{start,count}){
  const columns=Math.ceil(Math.sqrt(count));
  if(animation.width*columns>512||animation.height*Math.ceil(count/columns)>512||
    start+count>animation.frames.length||animation.width*animation.height*count*animation.layers.length>32000000)return null;
  const {data,metadata}=packSheet(animation,{type:'sprite.sheet',start,count,columns,padding:0,rows:[],pivotX:-1,pivotY:-1});
  const canvas=document.createElement('canvas');
  canvas.width=metadata.width;canvas.height=metadata.height;
  canvas.getContext('2d').putImageData(new ImageData(data,canvas.width,canvas.height),0,0);
  return {image:canvas.toDataURL('image/png'),layout:{start,count,columns}};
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
  a=session.snapshot().animation;index=a.palette.findIndex(v=>v.slice(0,7).toLowerCase()===c&&(v.length===7||v.slice(7).toLowerCase()==='ff'));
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
export async function applyDrawAiEdits(session,edits,signal,policy={}) {
  if(!Array.isArray(edits)||!edits.length||edits.length>32)throw new Error('編集のまとまりが不正です。');
  const results=[];
  for(const e of edits){
    if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
    const snap=session.snapshot(),{animation:a,active,mask}=snap,w=a.width,h=a.height;
    const target={frameId:'$active',layerId:'$active'};
    let op;
    if(e.kind==='scene'){
      const box=describeDrawAi(snap).selection?.bounds??a;
      const built=await buildScene(e,w,h,{signal,mask,targetWidth:box.width,targetHeight:box.height,locked:policy.locked??[],maxColors:Math.min(policy.maxColors??48,designBudget(box.width,box.height))});
      const indices=new Map();
      for(const r of built.runs){
        const c=built.colors[r.colorIndex];
        if(!indices.has(c))indices.set(c,await ensureColor(session,c,signal));
        r.colorIndex=indices.get(c);
      }
      await stageRuns(session,built.runs,signal);
      if(built.summary.landmarks?.length){
        const current=session.snapshot().animation;
        built.summary.visibility=verifyLandmarks({owner:built.owner,landmarks:built.summary.landmarks},getAnimationCelDocument(current,active.frameId,active.layerId));
      }
      policy.onScene?.(built,active);
      results.push({kind:e.kind,...built.summary});continue;
    }else if(e.kind==='finish'){
      op={type:'pixel.finish',mode:e.mode,from:e.from,to:e.to,light:e.light,strength:e.strength,bounds:bounds(e.bounds,w,h)};
    }else if(e.kind==='paint'||e.kind==='ink'){
      if(!Array.isArray(e.points)||e.points.length<1||e.points.length>1024)throw new Error('筆跡が不正です。');
      op={type:'stroke',...target,points:e.points.map(p=>point(p,w,h)),colorIndex:await ensureColor(session,e.color,signal),...(e.kind==='ink'?{brushSize:1,pixelPerfect:true}:{brushSize:integer(e.size,1,16,'size')})};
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
    }else if(e.kind==='region'){
      if(!['split','recolor'].includes(e.action))throw Error('領域操作が不正です。');
      op={type:'region.edit',...target,action:e.action,mode:e.mode,name:e.name,
        bounds:bounds(e.bounds,w,h),seed:point(e.seed,w,h),
        colorIndex:e.action==='split'?null:await ensureColor(session,e.color,signal)};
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
    }else if(e.kind==='floor'){
      op={type:'floor.generate',theme:e.theme,tile:e.tile,seed:e.seed,chests:e.chests};
    }else if(e.kind==='variants'){
      op={type:'asset.variants',variants:e.variants};
    }else if(e.kind==='cycle'){
      if(mask)throw Error('選択範囲を解除してからアニメーションを作成してください。');
      op={type:'animation.cycle',sourceFrameId:active.frameId,mode:e.mode,count:e.count,
        durationMs:e.durationMs,amplitude:e.amplitude,tracks:e.tracks.map(t=>({
          layerId:indexAt(a.layers,t.layer,active.layerId),role:t.role,offsets:t.offsets}))};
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
    if(e.kind==='floor'){results.push({kind:'floor',...(result.results?.[0]??result)});continue;}
    if(e.kind==='cycle'||e.kind==='variants'){
      const info=result.results?.[0]??result;
      results.push({kind:e.kind,start:info.start,count:info.count,assets:info.assets,repair:info.repair,changedPixels:info.changedPixels,before:info.before,quality:info.quality,durationMs:info.durationMs,changed:info.changed});
      continue;
    }
    if(e.kind==='region'){
      const info=result.results?.[0]??result;
      results.push({kind:e.kind,action:e.action,changed:info.changed,changedCount:info.changedCount,
        partSizes:info.partSizes,verifiedFrames:info.verifiedFrames});
      continue;
    }
    results.push({kind:e.kind,changed:result.changed,changedCount:result.changedCount??null});
  }
  return results;
}

// Only compare the same native layer and frame. Structure changes are reported separately.
export function inspectDrawAiQuality(before,after) {
  const a=before.animation,b=after.animation;
  const comparable=a.width===b.width&&a.height===b.height&&before.active.frameId===after.active.frameId&&before.active.layerId===after.active.layerId;
  const current=getAnimationCelDocument(b,after.active.frameId,after.active.layerId);
  const quality=comparable?measurePixelQuality({doc:getAnimationCelDocument(a,before.active.frameId,before.active.layerId),mask:before.mask},
    {doc:current}):{comparable:false,reason:'active target changed'};
  quality.geometry=inspectAlpha(b.width,b.height,celCoverage(current));
  quality.geometry.closeColors=inspectPaletteEdges(current);
  quality.geometry.clusters=analyzeRegions(current);
  quality.geometry.structure=inspectStructure(current,after.mask);
  // Report native-grid frame differences as evidence for a reviewer.
  const frames=b.frames;
  if(frames.length>1&&frames.length<=32&&b.width*b.height*frames.length<=2_000_000){
    const docs=frames.map(f=>getAnimationCelDocument(b,f.id,after.active.layerId));
    const delta=(x,y)=>{let n=0;for(let i=0;i<x.pixels.length;i++){
      const c=d=>d.pixels[i]<0?null:d.palette[d.pixels[i]]?.toLowerCase();
      if(c(x)!==c(y))n++;
    }return n;};
    const silhouettes=docs.map((d,i)=>frames[i].id===after.active.frameId?quality.geometry.bounds:silhouette(d.width,d.height,celCoverage(d)));
    const transitions=silhouettes.map((s,i)=>{
      const next=silhouettes[(i+1)%frames.length];
      return s&&next?[next.bottom-s.bottom,next.area-s.area]:null;
    });
    quality.animation={silhouettes,bottomAndAreaDeltas:transitions,adjacent:docs.slice(1).map((d,i)=>delta(docs[i],d)),seam:delta(docs.at(-1),docs[0])};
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

// Transient reviewer input, never an output file. Keep nearest-neighbor scale integral.
export function designReview(snapshot,plan){
  const {animation:a,active}=snapshot,{width:w,height:h}=a;
  if(w>256||h>256)return null;
  const doc=getAnimationCelDocument(a,active.frameId,active.layerId);
  const {ids}=analyzeRegions(doc,true);
  const {rgba}=composeAnimationFrameRgba(a,active.frameId,{excludeMusic:true});
  const valid=plan&&plan.frameId===active.frameId&&plan.layerId===active.layerId&&plan.owner.length===w*h;
  const scale=Math.max(2,Math.min(8,Math.floor(256/Math.max(w,h))));
  const panel=document.createElement('canvas'),board=document.createElement('canvas');
  panel.width=w;panel.height=h;
  const cw=w*scale+4,ch=h*scale+4;
  board.width=3*cw;board.height=2*ch;
  const ctx=board.getContext('2d');ctx.imageSmoothingEnabled=false;
  for(let k=0;k<6;k++){
    const bytes=new Uint8ClampedArray(rgba);
    for(let i=0;i<w*h;i++){
      const j=i*4;
      if(k===2)bytes[j]=bytes[j+1]=bytes[j+2]=Math.round(.2126*bytes[j]+.7152*bytes[j+1]+.0722*bytes[j+2]);
      if(k===3)bytes[j]=bytes[j+1]=bytes[j+2]=32;
      if(k>=4){
        const id=k===5?ids[i]:valid?plan.owner[i]:doc.pixels[i]+1;
        bytes[j]=(id*73)%191+48;bytes[j+1]=(id*113)%207+32;bytes[j+2]=(id*157)%191+48;
        bytes[j+3]=id&&doc.pixels[i]>=0?255:0;
      }
    }
    panel.getContext('2d').putImageData(new ImageData(bytes,w,h),0,0);
    const s=k===0?1:scale;
    ctx.drawImage(panel,(k%3)*cw+2,Math.floor(k/3)*ch+2,w*s,h*s);
  }
  const image=board.toDataURL('image/png');
  return image.length<=1800000?{image,layout:{scale,parts:!!valid}}:null;
}

export function usedCelColors({animation,active}){
  const doc=getAnimationCelDocument(animation,active.frameId,active.layerId);
  const used=new Set();
  for(const i of doc.pixels)if(i>=0&&!/^#[0-9a-f]{6}00$/i.test(doc.palette[i]))used.add(doc.palette[i].toLowerCase());
  return used.size;
}

export function reviewFeatures(plan,{animation,active}){
  if(!plan?.summary.landmarks?.length||plan.frameId!==active.frameId||plan.layerId!==active.layerId)return null;
  return verifyLandmarks({owner:plan.owner,landmarks:plan.summary.landmarks},getAnimationCelDocument(animation,active.frameId,active.layerId));
}
