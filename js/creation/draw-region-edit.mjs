import {
  ANIMATION_MAX_LAYERS, addAnimationLayer, composeAnimationFrameRgba, getAnimationCelDocument,
  moveAnimationLayer, setLayerProperties, writeAnimationCel
} from './animation-core.mjs?rev=20261116-normal-release-2';

const modes = ['objects','colors','island','patch','color','box'];
export function validateRegion(op,width,height) {
  const {bounds:b,seed:s,mode,action,name,colorIndex}=op;
  const point=(p,n)=>p && typeof p==='object' && !Array.isArray(p) &&
    Object.keys(p).length===n && Number.isInteger(p.x) && Number.isInteger(p.y);
  if (!point(b,4)||!Number.isInteger(b.width)||!Number.isInteger(b.height)||
      b.x<0||b.y<0||b.width<1||b.height<1||b.x+b.width>width||b.y+b.height>height||
      !point(s,2)||s.x<b.x||s.y<b.y||s.x>=b.x+b.width||s.y>=b.y+b.height)
    throw RangeError('対象範囲と起点を確認してください。');
  if(!modes.includes(mode)||!['split','recolor'].includes(action)||
      typeof name!=='string'||!name.trim()||name.length>64||
      (action==='split'?colorIndex!==null:!Number.isInteger(colorIndex)||colorIndex<0||['objects','colors'].includes(mode)))
    throw TypeError('分割・色変更の指定が不正です。');
}

// Labels start at one. Zero always belongs to the unmodified remainder.
function partition(doc,op,capacity,mask) {
  const {width:w,pixels,palette}=doc,{bounds:b,seed,mode}=op;
  const labels=new Uint8Array(pixels.length), groups=[], colors=new Map();
  const visible=palette.map(c=>c.length!==9||!c.endsWith('00'));
  const inside=i=>i%w>=b.x&&i%w<b.x+b.width&&i>=b.y*w&&i<(b.y+b.height)*w;
  const usable=i=>inside(i)&&(!mask||mask[i])&&visible[pixels[i]];
  const first=seed.y*w+seed.x;
  const seeded=['island','patch','color'].includes(mode);
  if(seeded&&!usable(first))throw Error('起点が透明です。対象の画素を指定してください。');
  function group(){
    if(groups.length>=capacity)throw RangeError('レイヤー上限を超えます。範囲を狭めるか個別の部位を指定してください。');
    groups.push(0);
    return groups.length;
  }
  const mark=(i,id)=>{labels[i]=id;groups[id-1]++;};
  const queue=['objects','island','patch'].includes(mode)?new Int32Array(b.width*b.height):null;
  function flood(start){
    const id=group();
    let head=0,tail=0;
    function visit(i){
      if(!labels[i]&&usable(i)&&(mode!=='patch'||pixels[i]===pixels[start])){
        mark(i,id);queue[tail++]=i;
      }
    }
    visit(start);
    while(head<tail){
      const i=queue[head++];
      if(i%w)visit(i-1);
      if(i%w+1<w)visit(i+1);
      visit(i-w);visit(i+w);
    }
  }
  if(mode==='island'||mode==='patch')flood(first);
  else for(let y=b.y;y<b.y+b.height;y++)for(let x=b.x;x<b.x+b.width;x++){
    const i=y*w+x;
    if(labels[i]||!usable(i))continue;
    if(mode==='objects'){flood(i);continue;}
    if(mode==='color'&&pixels[i]!==pixels[first])continue;
    const key=mode==='colors'?pixels[i]:0;
    if(!colors.has(key))colors.set(key,group());
    mark(i,colors.get(key));
  }
  if(!groups.length)throw Error('対象範囲に描画がありません。');
  return {labels,groups};
}

export function editRegion(animation,op,work,mask) {
  const {frameId,layerId,colorIndex}=op;
  const {width,height,frames,layers}=animation;
  const index=layers.findIndex(l=>l.id===layerId), source=layers[index];
  if(!source?.visible||source.locked||source.role==='normal'||source.role==='music'||source.opacity===0)
    throw Error('表示中でロックされていない通常レイヤーを指定してください。');
  const split=op.action==='split';
  const free=ANIMATION_MAX_LAYERS-layers.filter(l=>l.role!=='music').length;
  const doc=getAnimationCelDocument(animation,frameId,layerId);
  if(mask&&mask.length!==width*height)throw Error('選択範囲のサイズが変わりました。');
  const {labels,groups}=partition(doc,op,split?free:1,mask);
  const write=(a,f,l,pixels)=>writeAnimationCel(a,f,l,{width,height,pixels});
  const bytes=(pixels,group)=>Uint8Array.from(pixels,(p,i)=>labels[i]===group?p+1:0);
  const result={type:op.type,action:op.action,changed:true,changedCount:groups.reduce((a,b)=>a+b,0)};
  if(!split){
    const dest=animation.palette[colorIndex];
    if(!dest||dest.length===9&&dest.endsWith('00'))throw Error('透明色への置換はできません。');
    let count=0;
    const pixels=Uint8Array.from(doc.pixels,(p,i)=>{
      if(!labels[i]||p===colorIndex)return p+1;
      const alpha=c=>c.length===9?c.slice(7).toLowerCase():'ff';
      if(alpha(dest)!==alpha(doc.palette[p]))throw Error('透明度の異なる色への置換はできません。');
      count++;return colorIndex+1;
    });
    return {animation:count?write(animation,frameId,layerId,pixels):animation,active:{frameId,layerId},
      result:{...result,changed:Boolean(count),changedCount:count}};
  }
  const remainder=frames.length>1||doc.pixels.some((p,i)=>p>=0&&!labels[i]);
  const required=groups.length+Number(remainder);
  if(required>free)throw RangeError('原画と残りの絵を保持するためのレイヤーが不足しています。');
  if(required===1)throw Error('全画素が同じグループです。起点や範囲を変更してください。');
  work.consume(width*height*(required+frames.length));
  // Work only on immutable drafts. Keep the original layer ID, cels and order.
  let next=setLayerProperties(animation,layerId,{visible:false,locked:true});
  const created=[];
  for(let g=remainder?0:1;g<=groups.length;g++){
    const name=g===0?'残り '+op.name:op.name+(groups.length>1?' '+g:'');
    next=addAnimationLayer(next,{name});
    const id=next.layers.at(-1).id;
    next=moveAnimationLayer(next,id,index+1+created.length);
    if(source.opacity!==undefined)next=setLayerProperties(next,id,{opacity:source.opacity});
    next=write(next,frameId,id,bytes(doc.pixels,g));
    if(g===0)for(const frame of frames){
      if(frame.id===frameId)continue;
      const other=getAnimationCelDocument(animation,frame.id,layerId);
      next=write(next,frame.id,id,Uint8Array.from(other.pixels,p=>p+1));
    }
    created.push(id);
  }
  for(const frame of frames){
    const a=composeAnimationFrameRgba(animation,frame.id).rgba;
    const b=composeAnimationFrameRgba(next,frame.id).rgba;
    if(a.some((v,i)=>v!==b[i]))throw Error('再合成の差分を検出したため分割を中止しました。');
  }
  const parts=created.slice(Number(remainder));
  return {animation:next,active:{frameId,layerId:parts[0]},result:{...result,originalLayerId:layerId,
    partLayerIds:parts,remainderLayerId:remainder?created[0]:null,partSizes:groups,verifiedFrames:frames.length}};
}
