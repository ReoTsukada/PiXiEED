// Semantic decisions are supplied by the scene planner. Geometry is always in target pixels.
const ranks={identity:5,focus:6,structure:3,detail:2,texture:1};
export function resolutionStrategy(width,height,intent='balanced'){
  const side=Math.min(width,height);
  const density=intent==='minimal' ? 0.72 : intent==='detailed' ? 1.2 : 1;
  const effective=Math.min(side*density,side+8);
  const tier=effective<=10?'symbol':effective<=19?'compact':effective<=27?'bridge':
    effective<=40?'volume':effective<=80?'detail':effective<128?'depth':'scene';
  return {width,height,tier,side,detailSlots:Math.max(0,Math.floor((effective-8)/4)),
    textureSlots:Math.max(0,Math.floor((effective-28)/5)),minGap:Math.max(1,Math.round(side/48)),
    focusShare:side<=10 ? 0.56 : side<=19 ? 0.45 : side<=32 ? 0.36 : null};
}
function box(points){
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x+1,h=Math.max(...ys)-y+1;
  return {x,y,w,h,cx:x+(w-1)/2,cy:y+(h-1)/2};
}
function dist(p,a,b){
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
}
function contour(points,tolerance){
  const result=points.slice();
  for(let i=result.length-1;i>=0&&result.length>3;i--){
    const n=result.length;
    if(dist(result[i],result[(i+n-1)%n],result[(i+1)%n])<=tolerance)result.splice(i,1);
  }
  return result;
}
export function resolveParts(parts,w,h,strategy){
  const omitted=[],merged=[],kept=[];
  const groups={detail:new Set(),texture:new Set()};
  for(const p of parts){
    if(!Object.hasOwn(ranks,p.feature)||!Array.isArray(p.points)||!p.points.length||p.points.length>64||
      p.points.some(q=>!Number.isInteger(q?.x)||!Number.isInteger(q?.y)||q.x<0||q.y<0||q.x>=w||q.y>=h))
      throw Error('特徴または対象範囲を確認してください。');
    const group=groups[p.feature];
    if(group){
      // A visual motif, e.g. two highlights or trim on both sides, spends one slot.
      const key=[p.color.toLowerCase(),p.role,p.material].join('/');
      if(!group.has(key)&&group.size>=strategy[p.feature+'Slots']){omitted.push(p.name);continue;}
      group.add(key);
    }
    const b=box(p.points);
    let points=p.points;
    if(strategy.side<=10&&points.length>2&&p.feature==='identity'&&p.role==='accent'&&Math.max(b.w,b.h)<=Math.max(2,strategy.side/5)){
      const center=box(parts.find(q=>q.feature==='focus')?.points??points);
      // Preserve a centered core (flower, hub, emblem); spread only off-axis marks.
      const x=Math.abs(b.cx-center.cx)<1?Math.round(b.cx):b.cx<center.cx?b.x:b.x+b.w-1;
      points=[{x,y:Math.round(b.cy)}];
    }else if(strategy.side<=27&&points.length>4&&p.feature!=='identity'){
      points=contour(points,strategy.side<=10 ? 0.7 : 0.35);
    }
    if(points.length<p.points.length)merged.push(p.name);
    kept.push({...p,points,rank:ranks[p.feature]});
  }
  if(!kept.length)throw Error('識別に必要な形を指定してください。');
  if(strategy.tier==='symbol'){
    // Preserve a row of negative space between a paired mark and a lower central mark.
    const marks=kept.filter(p=>p.feature==='identity'&&p.role==='accent');
    for(const p of marks){
      const b=box(p.points);
      if(b.h<2)continue;
      const pair=marks.filter(q=>q.points.length===1&&q.points[0].y===b.y);
      if(pair.length!==2||pair[0].color!==pair[1].color||pair[0].color===p.color)continue;
      const [l,r]=pair.map(q=>q.points[0].x).sort((x,y)=>x-y);
      if(l<b.x&&r>=b.x+b.w){
        p.points=p.points.map(q=>({...q,y:Math.max(q.y,b.y+1)}));
        if(!merged.includes(p.name))merged.push(p.name);
      }
    }
  }
  return {parts:kept,omitted,merged};
}

// Compare visible target features with the current edited cel, not with a resized bitmap.
export function verifyLandmarks(plan,doc){
  if(!plan?.landmarks||plan.owner.length!==doc.pixels.length)return null;
  const labels=plan.landmarks.map(p=>({...p,area:0,border:0,contrast:0}));
  const byId=new Map(labels.map(p=>[p.index,p]));
  const colors=doc.palette.map(c=>c.toLowerCase().replace(/^(#[0-9a-f]{6})ff$/,'$1'));
  for(let i=0;i<plan.owner.length;i++){
    const mark=byId.get(plan.owner[i]);
    if(!mark)continue;
    const c=colors[doc.pixels[i]];
    if(!c||c.length===9&&c.endsWith('00'))continue;
    mark.area++;
    for(const j of [i%doc.width?i-1:-1,(i+1)%doc.width?i+1:-1,i-doc.width,i+doc.width]){
      if(plan.owner[j]===mark.index)continue;
      mark.border++;
      if(colors[doc.pixels[j]]!==c)mark.contrast++;
    }
  }
  let total=0,visible=0;
  const missing=[],flat=[],remapped=[];
  for(const {name,rank,area,border,contrast,remappedColor} of labels){
    if(remappedColor)remapped.push(name);
    total+=rank;
    if(!area)missing.push(name);
    else if(border&&!contrast)flat.push(name);
    else visible+=rank;
  }
  return {weightedVisibility:total?+(visible/total).toFixed(3):null,missing,flat,remapped};
}

// Scale-independent silhouette signature, normalized to the occupied bounding box.
export function referenceShape(width,height,bounds,bytes){
  const {left,top,right,bottom}=bounds;
  const w=right-left+1,h=bottom-top+1;
  const bands=Array.from({length:Math.min(8,h)},()=>[w,-1,0]);
  for(let y=top;y<=bottom;y++){
    const row=bands[Math.floor((y-top)*bands.length/h)];
    for(let x=left;x<=right;x++)if(bytes.charCodeAt(y*width+x)){
      row[0]=Math.min(row[0],x-left);row[1]=Math.max(row[1],x-left);row[2]++;
    }
  }
  return {ratio:+(w/h).toFixed(2),spans:bands.map(([l,r,n])=>n?[Math.round(100*l/w),Math.round(100*(r+1)/w)]:null)};
}
