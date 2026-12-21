import {parseFloor} from './draw-floor.mjs?rev=floor-1';
import {addFloorOutput} from './output-floor.mjs?rev=floor-1';
import {packFramePixels} from './draw-motion.mjs?rev=phase11-1';
import {validSheet} from './draw-motion-contract.mjs?rev=20261216-phase5-1';

export function packOutputSprites(frames,op,base=0){
  const {width,height}=frames[0];
  const {data,metadata}=packFramePixels(width,height,frames.length,1,op,i=>{
    const f=frames[i];
    if(f.width!==width||f.height!==height)throw Error('全コマを同じサイズにしてください。');
    return {data:f.data,durationMs:f.delayMs??100};
  });
  for(const f of metadata.frames)f.sourceIndex+=base;
  const map={format:'PiXiEED-map-v1',image:metadata.image,size:{w:metadata.width,h:metadata.height},sprites:{}};
  for(const {index,x,y,w,h,pivot,durationMs,tag,sourceIndex} of metadata.frames){
    const key=(tag||'sprite')+'_'+String(index).padStart(3,'0');
    map.sprites[key]={rect:{x,y,w,h},pivot,durationMs,tag,sourceIndex};
  }
  return {data,metadata,map};
}

// All assets remain in this tab. Only explicit clicks save files.
async function presentSpriteSheet(frames,op,base,ensureFresh){
  const {data,metadata:m,map}=packOutputSprites(frames,op,base);
  const create=(tag,text)=>{const node=document.createElement(tag);if(text)node.textContent=text;return node;};
  const sheet=create('canvas');
  sheet.width=m.width;sheet.height=m.height;
  sheet.getContext('2d').putImageData(new ImageData(data,m.width,m.height),0,0);
  const png=await new Promise((resolve,reject)=>sheet.toBlob(b=>b?resolve(b):reject(Error('PNGを作成できません。')),'image/png'));
  ensureFresh();
  const dialog=create('dialog');
  dialog.className='output-sprite-sheet';
  dialog.setAttribute('aria-label','スプライトシート');
  dialog.style.cssText='width:min(580px,92vw);max-height:90dvh;overflow:auto;background:#182031;color:white;border:1px solid #586379;border-radius:16px;padding:18px;box-sizing:border-box;margin:auto';
  const header=create('strong','スプライトシート');
  const details=create('p',m.width+' × '+m.height+' px　'+m.frames.length+'コマ　'+m.columns+'列');
  const preview=create('canvas'),first=m.frames[0];
  preview.width=first.w;preview.height=first.h;
  const stage=create('div');
  stage.style.cssText='display:grid;grid-template-columns:2fr 1fr;align-items:center;gap:12px';
  for(const canvas of [sheet,preview]){
    canvas.style.cssText='width:100%;min-width:0;max-height:44vh;object-fit:contain;image-rendering:pixelated;background:repeating-conic-gradient(#3c475c 0 25%,#30394b 0 50%) 0/16px 16px';
    stage.append(canvas);
  }
  const caption=create('p'),actions=create('div');
  actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
  const urls=[];
  let timer,index=0;
  function show(){
    const f=m.frames[index],ctx=preview.getContext('2d');
    ctx.clearRect(0,0,f.w,f.h);
    ctx.drawImage(sheet,f.x,f.y,f.w,f.h,0,0,f.w,f.h);
    caption.textContent=(f.tag?f.tag+'　':'')+(index+1)+' / '+m.frames.length+'　'+f.durationMs+' ms';
  }
  const play=create('button','再生'),close=create('button','閉じる');
  function stop(){clearTimeout(timer);timer=null;play.textContent='再生';}
  function tick(){
    show();
    timer=setTimeout(()=>{index=(index+1)%m.frames.length;tick();},Math.max(16,m.frames[index].durationMs));
  }
  play.disabled=m.frames.length<2;
  play.onclick=()=>{if(timer!=null)stop();else{play.textContent='停止';tick();}};
  close.onclick=()=>dialog.close();
  actions.append(play);
  const dispose=()=>{
    stop();
    for(const url of urls.splice(0))URL.revokeObjectURL(url);
    dialog.remove();
  };
  dialog.addEventListener('close',dispose,{once:true});
  try{
    for(const [name,blob] of [['sprites.png',png],['sprites.json',new Blob([JSON.stringify(m,null,2)],{type:'application/json'})],['sprites.map.json',new Blob([JSON.stringify(map,null,2)],{type:'application/json'})]]){
      const a=create('a',name.endsWith('png')?'シートPNGを保存':name.includes('.map.')?'マップJSONを保存':'コマJSONを保存');
      a.href=URL.createObjectURL(blob);urls.push(a.href);a.download=name;actions.append(a);
    }
    actions.append(close);
    for(const button of actions.children)button.style.cssText='border:0;border-radius:8px;padding:10px;background:#354866;color:white;font:inherit;text-decoration:none;cursor:pointer';
    dialog.append(header,details,stage,caption,actions);
    show();document.body.append(dialog);dialog.showModal();
    return;
  }catch(error){dispose();throw error;}
}

let displayed=null;
export function syncSpriteOutput(source,anchor,current){
  const frames=source?.kind==='rgba-frames'?source.mediaSource?.frames:null;
  if(displayed?.frames===frames&&displayed?.id===source?.id)return;
  displayed?.clearFloor?.();displayed?.panel.remove();displayed=null;
  if(!frames?.length||!anchor)return;
  const panel=document.createElement('details');
  panel.className='output-setting-group';panel.style.cssText='min-width:0;box-sizing:border-box;grid-column:1/-1;width:100%;padding:12px;border:1px solid #8899aa60;border-radius:12px;';panel.id='output-sprite-settings';
  const ticket=source.id.startsWith('sprite-');
  let stored=null;
  if(ticket)try{stored=JSON.parse(sessionStorage.getItem('pixieed:output:'+source.id));}catch{}
  const floor=parseFloor(stored?.floorLabel);
  if(floor)delete stored.floorLabel;
  if(!validSheet(stored||{})||stored.count!==frames.length)stored=null;
  const base=stored?.start??0;
  const defaults=stored||{count:Math.min(128,frames.length),columns:Math.min(4,frames.length),padding:0,rows:[],pivotX:-1,pivotY:-1};
  const node=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
  panel.open=ticket;
  panel.append(node('summary','スプライトシート・スプライトマップ'));
  const note=node('p',ticket?'Drawから受け取ったコマです。設定を確認してから生成してください。':'選択中の素材から等倍PNGとコマ情報・スプライトマップを作ります。');
  note.className='output-help';panel.append(note);
  const grid=node('div','');grid.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0';
  const inputs={};
  for(const [key,label,min,max] of [['start','開始コマ（1始まり）',1,frames.length],['count','コマ数',1,Math.min(128,frames.length)],['columns','列数',1,128],['padding','各辺の余白 px',0,32],['pivotX','基準点 X',-1,frames[0].width],['pivotY','基準点 Y',-1,frames[0].height]]){
    const field=node('label',label),input=document.createElement('input');
    input.type='number';input.min=min;input.max=max;input.value=key==='start'?1:defaults[key];
    input.style.cssText='display:block;width:100%;box-sizing:border-box;padding:8px;border-radius:6px';
    input.name=key;field.append(input);grid.append(field);inputs[key]=input;
  }
  const labels=node('label','行名（1行に1つ・省略可）'),rows=document.createElement('textarea');
  rows.rows=3;rows.placeholder='下向き\n左向き';rows.value=defaults.rows.join('\n');
  rows.style.cssText='width:100%;box-sizing:border-box;display:block;padding:8px';labels.append(rows);
  const explain=node('p','基準点 −1 は X が中央、Y が下端です。マップは名前から各コマの位置を引けるJSONです。');
  explain.className='output-help';
  const generate=node('button','シートとマップを生成');generate.type='button';generate.className='output-button output-button--secondary';
  const status=node('p','');status.setAttribute('role','status');
  panel.append(grid,labels,explain,generate,status);const composer=document.querySelector('.sc-unified-composer');
  if(composer)composer.insertBefore(panel,composer.querySelector(':scope > .sc-handoff-file'));else anchor.before(panel);
  displayed={panel,frames,id:source.id};
  if(stored&&floor&&frames.length===1){
    panel.querySelector('summary').textContent='フロア・タイルセット・スプライトシート';
    displayed.clearFloor=addFloorOutput(panel,frames[0],floor,()=>{
      if(!panel.isConnected||current()?.mediaSource?.frames!==frames)throw Error('素材が変更されました。');
    });
  }
  generate.onclick=async()=>{
    generate.disabled=true;status.textContent='';
    try{
      const op={type:'sprite.sheet',rows:rows.value.trim()?rows.value.trim().split(/\r?\n/).map(s=>s.trim()):[]};
      for(const [key,input] of Object.entries(inputs))op[key]=input.valueAsNumber;
      const start=op.start-1;
      if(!Number.isInteger(start)||start<0||start+op.count>frames.length)throw Error('開始コマとコマ数を確認してください。');
      op.start=0;
      const guard=()=>{if(!panel.isConnected||current()?.mediaSource?.frames!==frames)throw Error('素材が変更されました。');};
      guard();
      await presentSpriteSheet(frames.slice(start,start+op.count),op,base+start,guard);
    }catch(e){status.textContent=e.message;}finally{generate.disabled=false;}
  };
}
