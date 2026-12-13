import {supabaseConfig as config} from '../../data/site-config.js?rev=20261004-puzzle-share-1';
import {createGuestAuthAdapter} from '../social/guest-auth-adapter.mjs?rev=20261213-my-page-ux-3';
import {prepareDrawAgentPlan} from './draw-agent-plan.mjs?rev=20261117-chat-connect-1';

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
 if(kind==='fill'&&args.length===3){const [x,y]=args.slice(0,2).map(v=>/^\d{1,4}(px)?$/.test(v)?parseInt(v,10):NaN);if(![x,y].every(Number.isInteger)||x>=s.width||y>=s.height)throw Error();return {type:'fill',...s.active,x,y,colorIndex:nearest(args[2],s.palette)};}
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
 const {width,height}=s,counts=new Map(),small=width*height<=1024;let pixels;
 for(let y=0;y<height;){const rows=Math.min(height-y,Math.floor(65536/width));const part=draw.getAgentState({includePixels:true,region:{x:0,y,width,height:rows}}).cel.pixels;if(small)pixels=part;for(const i of part)if(i>=0&&!/^#.{6}00$/i.test(s.palette[i]))counts.set(i,(counts.get(i)||0)+1);y+=rows;}
 const top=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,16),colors=top.map(([i,n])=>[s.palette[i],n]),keys=new Map(top.map(([i],n)=>[i,String.fromCharCode(65+n)]));
 const grid=small?Array.from({length:height},(_,y)=>pixels.slice(y*width,(y+1)*width).map(i=>keys.get(i)??(counts.has(i)?'?':'.')).join('')):undefined;
 return {width,height,colors,grid};
}

export function openAssistant(draw,scope,isActive,external,initialMode='ai'){
 const palette=document.querySelector('#draw-palette'),row=palette?.parentElement;
 if(!palette||!row)return null;
 const paletteParent=palette.parentElement,paletteNext=palette.nextSibling;
 const switcher=document.createElement('div');switcher.className='px-assist-switch';switcher.setAttribute('role','tablist');switcher.setAttribute('aria-label','パレットとAI');
 const aiTab=document.createElement('button');aiTab.type='button';aiTab.textContent='AI';aiTab.setAttribute('role','tab');aiTab.setAttribute('aria-selected','false');
 const colorTab=document.createElement('button');colorTab.type='button';colorTab.textContent='色';colorTab.setAttribute('role','tab');colorTab.setAttribute('aria-selected','true');
 switcher.append(aiTab,colorTab);
 const mobileToggle=document.createElement('button');mobileToggle.type='button';mobileToggle.className='px-assist-mobile-toggle';mobileToggle.textContent='AI';mobileToggle.setAttribute('aria-label','AIチャットを表示');
 const featureActions=document.querySelector('.draw-feature-actions');featureActions?.append(mobileToggle);
 const pane=document.createElement('section');pane.className='px-assist-panel';pane.setAttribute('aria-label','PiXiEED AI');pane.hidden=true;
 pane.innerHTML='<style>'+
 '.px-assist-switch{display:flex;gap:5px;margin:0 0 8px;padding:3px;border:1px solid #ffffff20;border-radius:11px;background:#141e24;color:#eef5f2}'+
 '.px-assist-switch button{flex:1;min-height:32px;border:0;border-radius:8px;background:transparent;color:inherit;font:600 12px system-ui;cursor:pointer}'+
 '.px-assist-switch button[aria-selected=true]{background:#30434a;color:#ffe080}'+
 '.px-assist-mobile-toggle{display:none;box-sizing:border-box;width:44px;min-width:44px;height:44px;min-height:44px;place-items:center;border:1px solid #ffffff38!important;border-radius:11px!important;background:#26333d!important;color:#f3f6f7!important;font:700 11px/1.1 system-ui,sans-serif!important;cursor:pointer}'+
 '.px-assist-panel{box-sizing:border-box;width:100%;height:clamp(250px,38vh,430px);min-height:0;display:flex;flex-direction:column;overflow:hidden;border:1px solid #52656a;border-radius:12px;background:rgba(17,29,34,.96);color:#eef5f2;font:13px/1.5 system-ui,-apple-system,sans-serif;color-scheme:dark}'+
 '.px-assist-panel[hidden]{display:none!important}'+
  '.draw-control-row #draw-palette[hidden]{display:none!important}'+
 '.px-assist-head{flex:none;display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #ffffff1b;background:linear-gradient(100deg,#163b3a,#20313b)}'+
 '.px-assist-mark{width:20px;height:20px;flex:none;border-radius:6px;background:linear-gradient(#e75445 0 0) 2px 2px/6px 6px no-repeat,linear-gradient(#ffe066 0 0) 12px 2px/6px 6px no-repeat,linear-gradient(#4c82c3 0 0) 2px 12px/6px 6px no-repeat,linear-gradient(#6d9b68 0 0) 12px 12px/6px 6px no-repeat,#17232d}'+
 '.px-assist-head strong{font-size:12px;letter-spacing:.03em;margin-right:auto}'+
 '.px-assist-panel button{border:0;background:transparent;color:inherit;font:inherit;cursor:pointer}'+
 '.px-assist-panel button:hover{background:#ffffff15}'+
 '.px-assist-head button{min-height:28px;padding:4px 8px;border:1px solid #ffffff2e;border-radius:8px;font-size:11px}'+
 '.px-assist-head .px-assist-mobile-palette{display:none}'+
 '.px-assist-thread{overflow:auto;flex:1;min-height:0;padding:8px 10px;white-space:pre-wrap;overflow-wrap:anywhere;overscroll-behavior:contain}'+
 '.px-assist-welcome{margin:8px 2px;color:#e8edf2}.px-assist-welcome strong{font-size:13px;color:#fff}.px-assist-welcome p{margin:.4em 0;color:#b5c5c0;font-size:11px}'+
 '.px-assist-message{width:fit-content;max-width:94%;padding:7px 10px;border-radius:12px;margin:6px 0}.px-assist-message.user{margin-left:auto;background:#244a46df;border:1px solid #80c3ac36}.px-assist-message.assistant{margin-right:auto;background:#26333be6;border:1px solid #ffffff14}'+
 '.px-assist-composer-wrap{flex:none;padding:7px 8px 8px;border-top:1px solid #ffffff20;background:rgba(17,29,34,.76)}'+
 '.px-assist-composer{display:flex;align-items:end;gap:6px;padding:5px;background:rgba(27,43,47,.96);border:1px solid #92b5a94a;border-radius:13px}'+
 '.px-assist-panel textarea{box-sizing:border-box;flex:1;min-width:0;min-height:36px;max-height:90px;resize:vertical;border:0;outline:0;background:transparent;color:#fff;padding:7px;font:inherit;font-size:13px;line-height:1.4}'+
 '.px-assist-send{flex:none;width:36px;height:36px;border-radius:11px!important;background:#ffd35a!important;color:#18242a!important;font-size:19px!important;font-weight:800!important}'+
 '.px-assist-panel button:disabled{opacity:.48;cursor:wait}'+
 '.px-assist-meta{display:flex;align-items:center;gap:7px;min-height:22px;padding:4px 2px 0;color:#b7c7c2;font-size:10px}'+
 '.px-assist-meta [role=status]{margin-right:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
 '.px-assist-meta a{color:#c6d8d0;text-decoration:none}.px-assist-meta details{position:relative}.px-assist-meta summary{cursor:pointer;list-style:none;padding:4px 6px;border-radius:8px}.px-assist-meta summary::-webkit-details-marker{display:none}'+
 '.px-assist-adjust{display:flex;gap:4px;flex-wrap:wrap;padding:5px}.px-assist-adjust button{font-size:10px;border:1px solid #ffffff30;border-radius:7px;padding:5px}'+
 '@media(max-width:720px){.px-assist-panel{height:min(42dvh,360px);min-height:220px}.px-assist-thread{padding:7px 8px}.px-assist-welcome{margin:5px 2px}.px-assist-switch{display:none}.px-assist-mobile-toggle{display:grid}.px-assist-head .px-assist-mobile-palette{display:block}.draw-feature-actions{grid-template-columns:minmax(0,1fr) 44px!important}.draw-feature-actions>.draw-brush-size-inline{grid-column:1;grid-row:1}.draw-feature-actions>.px-assist-mobile-toggle,.draw-feature-actions>.draw-selection-controls__deselect{grid-column:2;grid-row:1}.draw-feature-actions:has(>.draw-selection-controls__deselect:not([hidden])) .px-assist-mobile-toggle{display:none!important}}'+
 '</style>'+
 '<div class="px-assist-head"><span class="px-assist-mark" aria-hidden="true"></span><strong>PiXiEED AI</strong><button class="px-assist-mobile-palette" type="button" data-action="palette">色</button><button type="button" data-action="account">Pro</button><button type="button" data-action="external">接続</button></div>'+
 '<section class="px-assist-thread" role="log" aria-live="polite"><div class="px-assist-welcome"><strong>キャンバスを見ながら編集</strong><p>変更したい内容を自然な言葉で伝えてください。編集結果はキャンバスへ直接反映され、Undoで戻せます。</p></div></section>'+
 '<div class="px-assist-composer-wrap"><label style="display:flex;align-items:center;gap:6px;font-size:10px;color:#cddbd6;margin:0 2px 5px"><input type="checkbox" data-cel>作品情報も添付</label><small data-cel-hint style="display:block;color:#aebdb8;margin:0 2px 4px;font-size:9px"></small>'+
 '<div class="px-assist-composer"><textarea rows="1" maxlength="600" aria-label="メッセージ" placeholder="作品の変更や相談を入力"></textarea><button class="px-assist-send" type="button" data-action="send" aria-label="送信">↑</button></div>'+
 '<div class="px-assist-meta"><span role="status">日次AI枠・日本時間0時に回復</span><details><summary>色補正</summary><div class="px-assist-adjust"><button type="button" data-action="light">明るく</button><button type="button" data-action="vivid">彩度＋</button><button type="button" data-action="gray">低彩度</button></div></details></div></div>';

 row.insertBefore(switcher,palette);row.insertBefore(pane,palette);
 const input=pane.querySelector('textarea'),log=pane.querySelector('[role="log"]'),status=pane.querySelector('[role="status"]'),attach=pane.querySelector('[data-cel]');
 const send=pane.querySelector('[data-action="send"]'),buttons=[...pane.querySelectorAll('.px-assist-adjust button')],hint=pane.querySelector('[data-cel-hint]');
 const controller=new AbortController(),conversation=[];
 let destroyed=false;
 function show(mode){const chat=mode==='ai';pane.hidden=!chat;palette.hidden=chat;aiTab.setAttribute('aria-selected',String(chat));colorTab.setAttribute('aria-selected',String(!chat));mobileToggle.textContent=chat?'色':'AI';mobileToggle.setAttribute('aria-label',chat?'色パレットに戻る':'AIチャットを表示');row.dataset.assistantMode=chat?'ai':'palette';if(chat)input.focus({preventScroll:true});}
 aiTab.onclick=()=>show('ai');colorTab.onclick=()=>show('palette');mobileToggle.onclick=()=>show(pane.hidden?'ai':'palette');pane.querySelector('[data-action="palette"]').onclick=()=>show('palette');
 const say=(text,kind='assistant')=>{log.querySelector('.px-assist-welcome')?.remove();const p=document.createElement('div');p.className='px-assist-message '+kind;p.textContent=text;log.append(p);log.scrollTop=log.scrollHeight;};
 const valid=()=>!destroyed&&isActive()&&!draw.isSharedCanvas()&&!draw.proTargetStatus()&&!controller.signal.aborted;
 const lock=value=>{send.disabled=value;attach.disabled=value;for(const b of buttons)b.disabled=value;};
 function describeSend(){const a=draw.getAgentState({includePixels:false});hint.textContent='依頼文・寸法・パレット・コマとレイヤー構成・直近の会話（最大6件）をAIへ送信します。'+(attach.checked?' 画素配置も添付します。':' 画素配置は送信しません。');}
 attach.onchange=describeSend;describeSend();
 async function request(local){
  const prompt=input.value.trim();if(!local&&!prompt){input.focus();return;}
  lock(true);let left='',hasGrid=false;
  try{
   const s=draw.getAgentState({includePixels:false}),layer=s.layers.find(l=>l.id===s.active.layerId);
   if(!valid()||s.busy||!layer||['music','normal'].includes(layer.role)||layer.locked||!layer.visible){status.textContent='個人作品の表示中の描画レイヤーを選び、外部接続・編集中の操作を終了してください。';return;}
   const timeline=draw.getTimeline();let commands=local;
   if(!local){
    status.textContent='確認中…';
    const session=await createGuestAuthAdapter().getSession();
    if(!session||session.user.is_anonymous){status.textContent='マイページでログインしてください。';return;}
    if(!valid())return;if(timeline!==draw.getTimeline())throw Error();
    const editor=describeEditor(s),cel=attach.checked?describeCel(draw,s):undefined;hasGrid=Boolean(cel?.grid);attach.checked=false;describeSend();
    say(prompt,'user');status.textContent='考えています…';
    const res=await fetch(config.url+'/functions/v1/draw-ai',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({prompt,editor,cel,history:conversation.slice(-6)}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(43000)])});
    const data=await res.json();
    if(!res.ok){status.textContent=res.status===401?'無料AIを使うには、マイページでログインしてください。':res.status===403&&data.reason==='limit'?'今日のAI利用枠を使い切りました。日本時間0時に回復します。':res.status===429&&data.reason==='cooldown'?'続けて送信するには4秒ほどお待ちください。':res.status===503?'AIに接続できません。色補正と外部接続は利用できます。':'AIの返答を取得できませんでした。';return;}
    const budget=Number(data.budgetNanoUsd)||(data.tier==='pro'?25000000:5000000),remaining=Math.max(0,Math.min(100,Math.round((data.remainingNanoUsd||0)/budget*100)));
    left='今日のAI枠 残り約'+remaining+'% · 日本時間0時に回復';say(data.message);
    conversation.push({role:'user',content:prompt},{role:'assistant',content:String(data.message).slice(0,400)});
    if(conversation.length>6)conversation.splice(0,conversation.length-6);if(input.value.trim()===prompt)input.value='';
    commands=Array.isArray(data.commands)?data.commands:[];
   }
   if(!commands.length){status.textContent=(left?left+' · ':'')+'今回はキャンバスの変更はありません。';return;}
   if(commands.length>32||!valid()||timeline!==draw.getTimeline())throw Error();
   if(!hasGrid&&commands.some(c=>/^fill\s/.test(c.trim())))throw Error();
   const parsed=commands.map(c=>command(c,s));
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
 buttons[0].onclick=()=>request(['adjust 15 0 100']);buttons[1].onclick=()=>request(['adjust 0 0 135']);buttons[2].onclick=()=>request(['adjust 0 0 0']);
 input.addEventListener('keydown',e=>{if(!e.isComposing&&e.keyCode!==229&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(!send.disabled)void request();}});
 send.onclick=e=>{e.preventDefault();if(!send.disabled)void request();};
 pane.querySelector('[data-action="account"]').onclick=()=>{show('palette');draw.openAccount();};
 pane.querySelector('[data-action="external"]').onclick=()=>{show('palette');external();};
 const reset=()=>show('palette');window.addEventListener('pixieed:account-change',reset,{signal:controller.signal});
 window.addEventListener('storage',e=>{if(!e.key||/session|auth-token/.test(e.key))reset();},{signal:controller.signal});
 const close=()=>{if(destroyed)return;destroyed=true;controller.abort();pane.remove();switcher.remove();palette.hidden=false;delete row.dataset.assistantMode;};
 if(scope?.add)scope.add(close);
 show('ai');
 return {get open(){return !destroyed;},close,show};
}