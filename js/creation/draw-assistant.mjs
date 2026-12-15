import {supabaseConfig as config} from '../../data/site-config.js?rev=20261004-puzzle-share-1';
import {prepareDrawAgentPlan} from './draw-agent-plan.mjs?rev=20261215-ai-period-budget-1';

function nearest(hex,palette){
 if(!/^#[0-9a-f]{6}$/i.test(hex))throw Error();
 const rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
 const target=rgb(hex);let best=Infinity,index=-1;
 palette.forEach((value,i)=>{if(value.length>7&&!value.toLowerCase().endsWith('ff'))return;const distance=rgb(value).reduce((d,v,k)=>d+(v-target[k])**2,0);if(distance<best){best=distance;index=i;}});
 if(index<0)throw Error();return index;
}
function command(line,s){
 const [kind,...args]=line.trim().split(/\s+/);
 const frameAt=index=>{if(!/^\d{1,2}$/.test(index))throw Error();const frame=s.frames[Number(index)];if(!frame)throw Error();return frame.id;};
 const layerAt=index=>{if(!/^\d{1,2}$/.test(index))throw Error();const layer=s.layers[Number(index)];if(!layer||['music','normal'].includes(layer.role)||layer.locked||!layer.visible)throw Error();return layer.id;};
 if(kind==='clear'&&args.length===0)return {type:'cel.clear',...s.active};
 if(kind==='fill'&&args.length===3){const [x,y]=args.slice(0,2).map(v=>/^\d{1,4}(px)?$/.test(v)?parseInt(v,10):NaN);if(![x,y].every(Number.isInteger)||x>=s.width||y>=s.height)throw Error();return {type:'fill',...s.active,x,y,colorIndex:nearest(args[2],s.palette)};}
 if(kind==='palette-set'&&args.length===2&&/^\d{1,3}$/.test(args[0])){const index=Number(args[0]);if(index>=s.palette.length)throw Error();return {type:'palette.replace',index,color:args[1]};}
 if(kind==='resize'&&args.length===2){const [width,height]=args.map(Number);if(!args.every(v=>/^\d{1,4}$/.test(v))||width<1||height<1||width>1028||height>1028)throw Error();return {type:'canvas.resize',width,height,anchor:'center'};}
 if(kind==='scale'&&args.length===1&&/^\d{1,3}(?:\.\d)?$/.test(args[0])){const percent=Number(args[0]);if(percent<1||percent>800)throw Error();return {type:'canvas.scale',percent};}
 if(kind==='frame-add'&&args.length===0)return {type:'frame.add',sourceFrameId:'$active',copy:true};
 if(kind==='frame-duration'&&args.length===1&&/^\d{1,5}$/.test(args[0]))return {type:'frame.duration',frameId:'$active',durationMs:Number(args[0])};
 if(kind==='frame-select'&&args.length===1)return {type:'frame.select',frameId:frameAt(args[0])};
 if(kind==='layer-add'&&args.length>=1){const name=args.join(' ').replace(/^["']|["']$/g,'').trim();if(!name||name.length>120)throw Error();return {type:'layer.add',name};}
 if(kind==='layer-select'&&args.length===1)return {type:'layer.select',layerId:layerAt(args[0])};
 if(kind==='adjust'&&args.length===3){const [brightness,contrast,saturation]=args.map(Number);return {type:'color.adjust',scope:'cel',...s.active,settings:{brightness,contrast,saturation,paletteMode:'exact'}};}
 if(kind==='run'||kind==='erase'){
  const expected=kind==='run'?4:3;if(args.length!==expected)throw Error();
  const [y,x1,x2]=args.slice(0,3).map(v=>/^\d{1,4}$/.test(v)?Number(v):NaN);
  if(![y,x1,x2].every(Number.isInteger)||y<0||y>=s.height||x1<0||x2<x1||x2>=s.width)throw Error();
  const colorIndex=kind==='erase'?null:nearest(args[3],s.palette);
  return {type:'pixels.set',...s.active,pixels:Array.from({length:x2-x1+1},(_,i)=>({x:x1+i,y,colorIndex}))};
 }
 if(!['line','rect','ellipse'].includes(kind)||args.length!==5)throw Error();
 const coord=(v,size)=>{if(!/^\d{1,4}(px)?$/.test(v))throw Error();const n=parseInt(v,10);if(v.endsWith('px')?n>=size:n>1000)throw Error();return v.endsWith('px')?n:Math.round(n*(size-1)/1000);};
 const point=i=>({x:coord(args[i],s.width),y:coord(args[i+1],s.height)});
 return {type:'shape',...s.active,shape:kind,from:point(0),to:point(2),filled:kind!=='line',colorIndex:nearest(args[4],s.palette)};
}
function describeEditor(s){
 const activeFrameIndex=s.frames.findIndex(f=>f.id===s.active.frameId),activeLayerIndex=s.layers.findIndex(l=>l.id===s.active.layerId);
 return {width:s.width,height:s.height,palette:s.palette.slice(0,256),activeFrameIndex,activeLayerIndex,
  frames:s.frames.slice(0,64).map(f=>({durationMs:f.durationMs})),
  layers:s.layers.slice(0,64).map(l=>({name:String(l.name||'レイヤー').slice(0,80),visible:Boolean(l.visible),locked:Boolean(l.locked),role:String(l.role||'art').slice(0,20)}))};
}
function describeCel(draw,s){
 const {width,height}=s,counts=new Map(),small=width*height<=4096;let pixels;
 for(let y=0;y<height;){const rows=Math.min(height-y,Math.floor(65536/width));const part=draw.getAgentState({includePixels:true,region:{x:0,y,width,height:rows}}).cel.pixels;if(small)pixels=part;for(const i of part)if(i>=0&&!/^#.{6}00$/i.test(s.palette[i]))counts.set(i,(counts.get(i)||0)+1);y+=rows;}
 const top=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,16),colors=top.map(([i,n])=>[s.palette[i],n]),keys=new Map(top.map(([i],n)=>[i,String.fromCharCode(65+n)]));
 const grid=small?Array.from({length:height},(_,y)=>pixels.slice(y*width,(y+1)*width).map(i=>keys.get(i)??(counts.has(i)?'?':'.')).join('')):undefined;
 return {width,height,colors,grid};
}

export function openAssistant(draw,scope,isActive,external,initialMode='ai'){
 const palette=document.querySelector('#draw-palette');
 if(!palette||!document.querySelector('.draw-board'))return null;
 const pane=document.createElement('section');pane.className='px-assist-panel';pane.setAttribute('aria-label','PiXiEED AI');pane.hidden=true;
 pane.innerHTML='<style>'+
 '.px-assist-panel{box-sizing:border-box;position:fixed;inset:0;z-index:80;display:flex;flex-direction:column;overflow:hidden;background:transparent;color:#eef5f2;font:14px/1.45 system-ui,-apple-system,sans-serif;pointer-events:none;color-scheme:dark}'+
 '.px-assist-panel[hidden]{display:none!important}'+
 'body.draw-ai-active .site-header,body.draw-ai-active .app-tabs,body.draw-ai-active .draw-title,body.draw-ai-active .draw-controls,body.draw-ai-active .draw-control-dock,body.draw-ai-active .draw-meta,body.draw-ai-active .draw-size,body.draw-ai-active .draw-feature-actions,body.draw-ai-active .draw-fixed-left,body.draw-ai-active .draw-fixed-right,body.draw-ai-active .px-tool-header-controls,body.draw-ai-active #draw-virtual-controls,body.draw-ai-active #draw-selection-controls,body.draw-ai-active .draw-mirror-rail{visibility:hidden!important;pointer-events:none!important}'+
 'body.draw-ai-active .draw-board,body.draw-ai-active #draw-canvas,body.draw-ai-active .draw-viewport{visibility:visible!important}'+
 '.px-assist-head{box-sizing:border-box;position:absolute;top:10px;left:12px;right:12px;display:flex;align-items:center;gap:8px;min-height:44px;padding:4px 8px;border:1px solid #ffffff38;border-radius:16px;background:rgba(13,21,28,.72);backdrop-filter:blur(16px) saturate(135%);-webkit-backdrop-filter:blur(16px) saturate(135%);box-shadow:0 6px 22px #0003;pointer-events:none}'+
 '.px-assist-head strong{font-size:12px;font-weight:600;color:#fff;text-shadow:0 1px 8px #000}'+
 '.px-assist-head button,.px-assist-send{pointer-events:auto;border:1px solid #ffffff38;border-radius:999px;background:#15222cbb;color:#fff;font:inherit;cursor:pointer;backdrop-filter:blur(12px)}'+
 '.px-assist-head button{margin-left:auto;width:36px;height:36px;font-size:20px}'+
 '.px-assist-thread{box-sizing:border-box;position:absolute;left:50%;right:auto;top:auto;bottom:calc(88px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(760px,calc(100% - 24px));height:min(24dvh,190px);overflow-y:auto;overscroll-behavior:contain;padding:10px 12px;white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:auto;scrollbar-width:thin;border:1px solid #ffffff3a;border-radius:18px;background:rgba(13,22,29,.78);backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%);box-shadow:0 8px 26px #0004}'+
 '.px-assist-welcome{max-width:min(680px,92vw);margin:8px auto;color:#fff;text-align:center;text-shadow:0 1px 8px #000}.px-assist-welcome p{margin:.4em 0;color:#e5ecec;font-size:12px}'+
 '.px-assist-message{box-sizing:border-box;width:fit-content;max-width:min(680px,92vw);padding:8px 11px;border-radius:14px;margin:6px 0;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 2px 12px #0003;font-size:14px;line-height:1.5}.px-assist-message.user{margin-left:auto;background:rgba(36,74,70,.94);border:1px solid #80c3ac60}.px-assist-message.assistant{margin-right:auto;background:rgba(24,37,43,.94);border:1px solid #ffffff30}'+
 '.px-assist-composer-wrap{position:absolute;left:0;right:0;bottom:calc(6px + env(safe-area-inset-bottom));padding:0 12px;pointer-events:none}'+
 '.px-assist-composer{box-sizing:border-box;display:flex;align-items:end;gap:7px;width:min(760px,100%);margin:0 auto;padding:7px;background:rgba(16,26,34,.9);border:1px solid #ffffff52;border-radius:22px;box-shadow:0 6px 26px #0005;backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%);pointer-events:auto}'+
 '.px-assist-panel textarea{box-sizing:border-box;flex:1;min-width:0;min-height:40px;max-height:120px;resize:none;border:0;outline:0;background:transparent;color:#fff;caret-color:#ffd35a;padding:9px 10px;font:inherit;font-size:15px;line-height:1.45}.px-assist-panel textarea::placeholder{color:#dbe4e5b5}'+
 '.px-assist-send{flex:none;width:38px;height:38px;background:#f5d15e;color:#19262d;border-color:transparent;font-size:20px;font-weight:800}'+
 '.px-assist-meta{width:min(760px,100%);min-height:18px;margin:3px auto 0;padding:0 10px;color:#edf1ef;font-size:10px;text-align:center;text-shadow:0 1px 8px #000;pointer-events:none}'+
 '.px-assist-panel button:disabled{opacity:.48;cursor:wait}'+
 '@media(max-width:520px){.px-assist-thread{bottom:calc(84px + env(safe-area-inset-bottom));width:calc(100% - 18px);height:min(24dvh,176px);padding:9px 10px}.px-assist-head{top:7px;left:9px;right:9px;min-height:42px}.px-assist-composer-wrap{bottom:calc(6px + env(safe-area-inset-bottom));padding-inline:8px}}'+
 '</style>'+
 '<div class="px-assist-head"><strong>PiXiEED AI</strong><button type="button" data-action="close" aria-label="チャットを閉じる">×</button></div>'+
 '<section class="px-assist-thread" role="log" aria-live="polite"><div class="px-assist-welcome"><p>キャンバスを見ながら、変更したい内容を入力してください。</p></div></section>'+
 '<div class="px-assist-composer-wrap"><div class="px-assist-composer"><textarea rows="1" maxlength="600" aria-label="メッセージ" placeholder="メッセージを入力"></textarea><button class="px-assist-send" type="button" data-action="send" aria-label="送信">↑</button></div><div class="px-assist-meta"><span role="status">依頼文・キャンバス寸法・パレット・コマとレイヤー構成を送信します</span></div></div>';
 document.body.append(pane);
 const input=pane.querySelector('textarea'),log=pane.querySelector('[role="log"]'),status=pane.querySelector('[role="status"]');
 const send=pane.querySelector('[data-action="send"]');
 const controller=new AbortController(),conversation=[];
 let destroyed=false,celSnapshotCache=null;
 function show(mode){const chat=mode==='ai';pane.hidden=!chat;document.body.classList.toggle('draw-ai-active',chat);if(chat)input.focus({preventScroll:true});}
 pane.querySelector('[data-action="close"]').onclick=()=>show('palette');
 const formatReset=value=>{const d=new Date(value);return value&&Number.isFinite(d.getTime())?new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(d)+'に回復':'次の期間に回復';};
 const say=(text,kind='assistant')=>{log.querySelector('.px-assist-welcome')?.remove();const p=document.createElement('div');p.className='px-assist-message '+kind;p.textContent=text;log.append(p);log.scrollTop=log.scrollHeight;};
 const valid=()=>!destroyed&&isActive()&&!draw.isSharedCanvas()&&!draw.proTargetStatus()&&!controller.signal.aborted;
 const lock=value=>{send.disabled=value;};
 async function request(local){
  const prompt=input.value.trim();if(!local&&!prompt){input.focus();return;}
  lock(true);let left='',hasGrid=false;
  try{
   const s=draw.getAgentState({includePixels:false}),layer=s.layers.find(l=>l.id===s.active.layerId);
   if(!valid()||s.busy||!layer||['music','normal'].includes(layer.role)||layer.locked||!layer.visible){status.textContent='個人作品の表示中の描画レイヤーを選び、外部接続・編集中の操作を終了してください。';return;}
   const timeline=draw.getTimeline();let commands=local;
   if(!local){
    status.textContent='確認中…';
    const {createGuestAuthAdapter}=await import('../social/guest-auth-adapter.mjs?rev=20261213-my-page-ux-3');
    const session=await createGuestAuthAdapter().getSession();
    if(!session||session.user.is_anonymous){status.textContent='マイページでログインしてください。';return;}
    if(!valid())return;if(timeline!==draw.getTimeline())throw Error();
    const editor=describeEditor(s);
    const cacheKey=[s.projectBinding?.projectId,s.projectBinding?.openEpoch,s.revision,s.active?.frameId,s.active?.layerId,s.width,s.height].join(':');
    if(celSnapshotCache?.key!==cacheKey)celSnapshotCache={key:cacheKey,value:describeCel(draw,s)};
    const cel=celSnapshotCache.value;hasGrid=Boolean(cel?.grid);
    say(prompt,'user');status.textContent='考えています…';
    const res=await fetch(config.url+'/functions/v1/draw-ai',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({prompt,editor,cel,history:conversation.slice(-6)}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(105000)])});
    const data=await res.json();
    if(!res.ok){status.textContent=res.status===401?'無料AIを使うには、マイページでログインしてください。':res.status===403&&data.reason==='limit'?'AI利用枠を使い切りました。'+formatReset(data.resetAt):res.status===429&&data.reason==='cooldown'?'続けて送信するには4秒ほどお待ちください。':res.status===413?'送信データが大きすぎます。作品のサイズを小さくして再送信してください。':res.status===503?'AIに接続できません。時間をおいて再送信してください。':'AIの返答を取得できませんでした。';return;}
    const budget=Number(data.budgetNanoUsd)||1,remaining=Math.max(0,Math.min(100,Math.round((data.remainingNanoUsd||0)/budget*100)));
    left=data.tier==='unlimited'?'AI利用枠 無制限':(data.tier==='pro'?'月間':'週間')+'AI枠 残り約'+remaining+'% · '+formatReset(data.resetAt);say(data.message);
    conversation.push({role:'user',content:prompt},{role:'assistant',content:String(data.message).slice(0,400)});
    if(conversation.length>6)conversation.splice(0,conversation.length-6);if(input.value.trim()===prompt)input.value='';
    commands=Array.isArray(data.commands)?data.commands:[];
   }
   if(!commands.length){status.textContent=(left?left+' · ':'')+'今回はキャンバスの変更はありません。';return;}
   if(commands.length>256||!valid()||timeline!==draw.getTimeline())throw Error();
   if(!hasGrid&&commands.some(c=>/^fill\s/.test(c.trim())))throw Error();
   const commandState={...s,palette:[...s.palette]};const parsed=commands.map(c=>{const op=command(c,commandState);if(op.type==='palette.replace')commandState.palette[op.index]=op.color;return op;});
   if(parsed.some(op=>op.type==='canvas.resize'||op.type==='canvas.scale')&&parsed.length>1)throw Error();
   const operation={type:'batch',operations:parsed};
   const prepare=()=>prepareDrawAgentPlan(timeline,s.active,operation,{});
   let plan;
   try{plan=await prepare();}catch(error){if(error.code!=='DRAW_COLOR_PALETTE_FULL')throw error;for(const op of operation.operations)if(op.type==='color.adjust')op.settings.paletteMode='nearest';plan=await prepare();}
   if(!valid()||timeline!==draw.getTimeline())return;
   if(!plan.result.changed){status.textContent='キャンバスに変化はありませんでした。 '+left;return;}
   const applied=await draw.executeAgentOperation({expectedRevision:s.revision,projectBinding:s.projectBinding,operation,responseMode:'summary'},{isAuthorized:valid});
   if(!valid())return;
   const summary=plan.result.summary,actual=applied?.state,changed=Number.isInteger(applied?.changedCount)?applied.changedCount:null;
   const dimensions=actual&&Number.isInteger(actual.width)&&Number.isInteger(actual.height)?`・キャンバス ${actual.width}×${actual.height}`:'';
   const pixels=changed===null?'':`・${changed}px変更`;
   say((summary||'編集をキャンバスへ反映しました。')+` 実行後の状態を確認しました${dimensions}${pixels}。Undoで戻せます。`);
   status.textContent=(plan.animation.palette.length>s.palette.length?'補正色を追加 · ':'')+'実行後の状態を確認済み · Undoで戻せます'+(left?' · '+left:'');
  }catch(error){status.textContent=(error?.name==='TimeoutError'?'応答に時間がかかっています。少し待って再送信してください。':'AIに接続できないか、作品の状態が変わりました。状態を確認して再送信してください。')+(left?' '+left:'');}
  finally{lock(false);}
 }
 input.addEventListener('keydown',e=>{if(!e.isComposing&&e.keyCode!==229&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(!send.disabled)void request();}});
 send.onclick=e=>{e.preventDefault();if(!send.disabled)void request();};

 const reset=()=>show('palette');window.addEventListener('pixieed:account-change',reset,{signal:controller.signal});
 window.addEventListener('storage',e=>{if(!e.key||/session|auth-token/.test(e.key))reset();},{signal:controller.signal});
 const close=()=>{if(destroyed)return;destroyed=true;controller.abort();document.body.classList.remove('draw-ai-active');pane.remove();palette.hidden=false;};
 if(scope?.add)scope.add(close);
 show(initialMode);
 return {get open(){return !destroyed;},close,show};
}