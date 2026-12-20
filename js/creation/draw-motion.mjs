import {addAnimationFrame,writeAnimationCel,getAnimationCelDocument,composeAnimationFrameRgba,
  ANIMATION_MAX_FRAMES} from './animation-core.mjs?rev=20261116-normal-release-2';
import {validCycle,validSheet} from './draw-motion-contract.mjs?rev=20261216-phase5-1';

function offset(op,track,i){
  if(op.mode==='custom')return track.offsets[i];
  const t=i/op.count, a=op.amplitude;
  if(op.mode==='idle')return {x:0,y:-Math.round(a*Math.sin(Math.PI*t)**2)};
  if(op.mode==='jump')return {x:0,y:-Math.round(4*a*t*(1-t))};
  const run=op.mode==='run', phase=t*Math.PI*2;
  const lift=Math.abs(Math.sin(phase));
  if(track.role==='body')return {x:0,y:-Math.round(lift*(run?a:Math.ceil(a/3)))};
  const arm=track.role.endsWith('Arm');
  const side=(track.role.startsWith('left')?1:-1)*(arm?-1:1);
  const stride=Math.cos(phase)*side;
  const swing=Math.max(0,Math.sin(phase)*side);
  return {x:Math.round(stride*a),y:-Math.round(arm?lift*Math.ceil(a/3):swing*a+(run?lift:0))};
}

// Always sample the original pose. Repeated resampling would accumulate drift.
export async function appendCycle(animation,active,op,checkFresh){
  if(!validCycle(op))throw Error('動作設定を確認してください。歩行と走行には左右の脚と4コマ以上が必要です。');
  const {width,height,frames,layers}=animation;
  if(frames.length+op.count>ANIMATION_MAX_FRAMES)throw RangeError('追加後のコマ数が上限を超えます。');
  const source=op.sourceFrameId==='$active'?active.frameId:op.sourceFrameId;
  if(!frames.some(f=>f.id===source))throw Error('元コマが見つかりません。');
  const seen=new Set();
  const tracks=op.tracks.map(t=>{
    const id=t.layerId==='$active'?active.layerId:t.layerId;
    const layer=layers.find(l=>l.id===id);
    if(seen.has(id)||!layer?.visible||layer.locked||layer.opacity===0||['music','normal'].includes(layer.role))
      throw Error('重複しない、表示中の編集可能な描画レイヤーを指定してください。');
    seen.add(id);
    const doc=getAnimationCelDocument(animation,source,id);
    if(!doc.pixels.some(p=>p>=0))throw Error('動かす部品に画素がありません。');
    return {id,doc,t};
  });
  let next=animation, firstPose=null, visibleMotion=false;
  const added=[];
  for(let i=0;i<op.count;i++){
    await checkFresh?.();
    next=addAnimationFrame(next,{sourceFrameId:source,copy:true,durationMs:op.durationMs});
    const frameId=next.frames.at(-1).id;
    added.push(frameId);
    for(const {id,doc,t} of tracks){
      const {x,y}=offset(op,t,i);
      if(!x&&!y)continue;
      const pixels=new Uint8Array(width*height);
      for(let p=0;p<pixels.length;p++){
        if(doc.pixels[p]<0)continue;
        const dx=p%width+x,dy=Math.floor(p/width)+y;
        if(dx<0||dy<0||dx>=width||dy>=height)throw RangeError('動作がキャンバスからはみ出します。余白を広げるか移動量を減らしてください。');
        pixels[dy*width+dx]=doc.pixels[p]+1;
      }
      next=writeAnimationCel(next,frameId,id,{width,height,pixels});
    }
    if(!visibleMotion){
      const pose=composeAnimationFrameRgba(next,frameId,{excludeMusic:true}).rgba;
      if(!firstPose)firstPose=pose;
      else visibleMotion=pose.some((value,index)=>value!==firstPose[index]);
    }
  }
  if(!visibleMotion)throw Error('合成後に動きがありません。部品の重なりや移動量を確認してください。');
  return {animation:next,active:{frameId:added[0],layerId:tracks[0].id},
    result:{type:op.type,changed:true,start:frames.length,count:added.length,frameIds:added,durationMs:op.durationMs}};
}

export function packSheet(animation,op){
  return packFramePixels(animation.width,animation.height,animation.frames.length,animation.layers.length,op,i=>{
    const frame=animation.frames[i];
    return {data:composeAnimationFrameRgba(animation,frame.id,{excludeMusic:true}).rgba,durationMs:frame.durationMs};
  });
}

export function packFramePixels(w,h,length,layers,op,read){
  if(!validSheet(op)||op.start+op.count>length)throw RangeError('出力コマ・列数・行名を確認してください。');
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1)throw Error('画像サイズを確認してください。');
  const {columns,padding:p,count,start,rows}=op;
  if(op.pivotX>w||op.pivotY>h)throw RangeError('基準点が枠の外です。');
  const pivot={x:op.pivotX<0?w/2:op.pivotX,y:op.pivotY<0?h:op.pivotY};
  const width=columns*(w+2*p),height=Math.ceil(count/columns)*(h+2*p);
  if(width>8192||height>8192||width*height>8388608||w*h*count*layers>32000000)
    throw RangeError('シートが大きすぎます。コマ数・余白を減らすか分割してください。');
  const data=new Uint8ClampedArray(width*height*4),frames=[];
  for(let i=0;i<count;i++){
    const row=Math.floor(i/columns),col=i%columns;
    const x=p+col*(w+2*p),y=p+row*(h+2*p);
    const f=read(start+i),rgba=f.data;
    if(!ArrayBuffer.isView(rgba)||rgba.BYTES_PER_ELEMENT!==1||rgba.length!==w*h*4)throw Error('コマのサイズが一致しません。');
    for(let j=0;j<h;j++)data.set(rgba.subarray(j*w*4,(j+1)*w*4),((y+j)*width+x)*4);
    frames.push({index:i,sourceIndex:start+i,row,column:col,tag:rows[row]??'',x,y,w,h,durationMs:f.durationMs,pivot});
  }
  return {data,metadata:{format:'PiXiEED-sheet-v1',image:'sprites.png',width,height,columns,padding:p,frames}};
}
