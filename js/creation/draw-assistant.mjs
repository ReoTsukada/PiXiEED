import {supabaseConfig as config} from '../../data/site-config.js?rev=20261004-puzzle-share-1';
import {createGuestAuthAdapter} from '../social/guest-auth-adapter.mjs?rev=20261213-my-page-ux-3';
import {prepareDrawAgentPlan} from './draw-agent-plan.mjs?rev=20261117-chat-connect-1';
import {composeAnimationFrameRgba} from './animation-core.mjs?rev=20261116-normal-release-2';

function nearest(hex,palette){
 if(!/^#[0-9a-f]{6}$/i.test(hex))throw Error();
 const rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
 const target=rgb(hex);
 let best=Infinity,index=-1;
 palette.forEach((value,i)=>{
  if(value.length>7&&!value.toLowerCase().endsWith('ff'))return;
  const distance=rgb(value).reduce((d,v,k)=>d+(v-target[k])**2,0);
  if(distance<best){best=distance;index=i;}
 });
 if(index<0)throw Error();
 return index;
}
function command(line,s){
 const [kind,...args]=line.trim().split(/\s+/);
 if(kind==='adjust'&&args.length===3){
  const [brightness,contrast,saturation]=args.map(Number);
  return {type:'color.adjust',scope:'cel',...s.active,settings:{brightness,contrast,saturation,paletteMode:'exact'}};
 }
 if(!['line','rect','ellipse'].includes(kind)||args.length!==5)throw Error();
 const coord=(v,size)=>{
  if(!/^\d{1,4}(px)?$/.test(v))throw Error();
  const n=parseInt(v,10);
  if(v.endsWith('px')?n>=size:n>1000)throw Error();
  return v.endsWith('px')?n:Math.round(n*(size-1)/1000);
 };
 const point=i=>({x:coord(args[i],s.width),y:coord(args[i+1],s.height)});
 return {type:'shape',...s.active,shape:kind,from:point(0),to:point(2),filled:kind!=='line',colorIndex:nearest(args[4],s.palette)};
}

function describeCel(draw,s){
 const {width,height}=s,counts=new Map(),small=width*height<=1024;
 let pixels;
 for(let y=0;y<height;){
  const rows=Math.min(height-y,Math.floor(65536/width));
  const part=draw.getAgentState({includePixels:true,region:{x:0,y,width,height:rows}}).cel.pixels;
  if(small)pixels=part;
  for(const i of part)if(i>=0&&!/^#.{6}00$/i.test(s.palette[i]))counts.set(i,(counts.get(i)||0)+1);
  y+=rows;
 }
 const top=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,16);
 const colors=top.map(([i,n])=>[s.palette[i],n]);
 const keys=new Map(top.map(([i],n)=>[i,String.fromCharCode(65+n)]));
 const grid=small?Array.from({length:height},(_,y)=>pixels.slice(y*width,(y+1)*width).map(i=>keys.get(i)??(counts.has(i)?'?':'.')).join('')):undefined;
 return {width,height,colors,grid};
}

export function openAssistant(draw,scope,isActive,external){
 const d=document.createElement('dialog');
 d.className='px-assist';
 d.innerHTML=`<style>
 dialog.px-assist{box-sizing:border-box;position:fixed;inset:76px 16px 72px auto;width:min(390px,36vw);height:auto;max-width:none;max-height:none;margin:0;padding:0;overflow:hidden;border:1px solid rgba(157,207,197,.48);border-radius:18px;color:#eef5f2;background:rgba(17,29,34,.82);backdrop-filter:blur(18px) saturate(1.25);-webkit-backdrop-filter:blur(18px) saturate(1.25);box-shadow:0 18px 60px #09111666;font:14px/1.5 system-ui,-apple-system,sans-serif;color-scheme:dark}
 .px-assist[open]{display:flex;flex-direction:column}
 .px-assist .head{height:50px;flex:none;display:flex;align-items:center;gap:9px;padding:0 13px;border-bottom:1px solid #ffffff20;background:linear-gradient(100deg,#163b3a99,#20313b99)}
 .px-assist .brand-mark{width:25px;height:25px;border-radius:7px;background:linear-gradient(#e75445 0 0) 3px 3px/8px 8px no-repeat,linear-gradient(#ffe066 0 0) 14px 3px/8px 8px no-repeat,linear-gradient(#4c82c3 0 0) 3px 14px/8px 8px no-repeat,linear-gradient(#6d9b68 0 0) 14px 14px/8px 8px no-repeat,#17232d}
 .px-assist .head strong{font-size:14px;letter-spacing:.03em;margin-right:auto}
 .px-assist button{border:0;background:transparent;color:#eef5f2;font:inherit;cursor:pointer}
 .px-assist .icon-btn{width:34px;height:34px;border-radius:10px;font-size:20px}.px-assist button:hover{background:#ffffff15}
 .px-assist .view-toggle{border:1px solid #ffffff30;border-radius:9px;padding:6px 10px;font-size:12px}
 .px-assist .visual-stage{position:relative;flex:0 0 34%;min-height:118px;max-height:280px;display:grid;place-items:center;overflow:hidden;padding:8px;border-bottom:1px solid #ffffff18;background:linear-gradient(135deg,#101a20aa,#203a3a55)}
 .px-assist .stage-empty{color:#b7c7c2;font-size:12px;text-align:center}
 .px-assist .preview{display:block;width:100%;height:100%;min-height:0;object-fit:contain;image-rendering:pixelated;background-color:#111a1dcc;background-image:linear-gradient(45deg,#354047 25%,transparent 25%),linear-gradient(-45deg,#354047 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#354047 75%),linear-gradient(-45deg,transparent 75%,#354047 75%);background-size:16px 16px;background-position:0 0,0 8px,8px -8px,-8px 0}
 .px-assist .apply-row{position:absolute;z-index:2;right:10px;bottom:10px;display:flex;gap:6px}
 .px-assist .apply-row button{border-radius:10px;padding:8px 11px;background:#163d39e8;color:#f1fbf6;border:1px solid #86c6afaa;font-size:12px;font-weight:700;box-shadow:0 5px 18px #0008}
 .px-assist .thread{overflow:auto;flex:1;min-height:72px;padding:12px 13px;white-space:pre-wrap;overflow-wrap:anywhere;overscroll-behavior:contain}
 .px-assist .welcome{margin:12px 2px;color:#e8edf2}.px-assist .welcome strong{font-size:15px;color:#fff}.px-assist .welcome p{margin:.45em 0;color:#b5c5c0;font-size:12px}
 .px-assist .message{width:fit-content;max-width:92%;padding:9px 12px;border-radius:14px;margin:8px 0}
 .px-assist .message.user{margin-left:auto;background:#244a46df;border:1px solid #80c3ac36}
 .px-assist .message.assistant{margin-right:auto;background:#26333be6;border:1px solid #ffffff14}
 .px-assist .composer-wrap{flex:none;padding:9px 11px 10px;border-top:1px solid #ffffff20;background:rgba(17,29,34,.62)}
 .px-assist .composer{display:flex;align-items:end;gap:7px;padding:7px;background:rgba(27,43,47,.9);border:1px solid #92b5a94a;border-radius:15px}
 .px-assist textarea{box-sizing:border-box;flex:1;min-width:0;min-height:40px;max-height:112px;resize:vertical;border:0;outline:0;background:transparent;color:#fff;padding:8px;font:inherit;font-size:14px;line-height:1.4}
 .px-assist .send{flex:none;width:38px;height:38px;border-radius:12px;background:#ffd35a;color:#18242a;font-size:20px;font-weight:800}
 .px-assist .send:hover{background:#ffe28b}.px-assist button:disabled{opacity:.48;cursor:wait}
 .px-assist .meta{display:flex;align-items:center;gap:8px;min-height:24px;padding:5px 3px 0;color:#b7c7c2;font-size:10px}
 .px-assist .meta [role=status]{margin-right:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .px-assist .meta a{color:#c6d8d0;text-decoration:none}
 .px-assist details{position:relative}.px-assist summary{cursor:pointer;list-style:none;padding:4px 6px;border-radius:8px}.px-assist summary::-webkit-details-marker{display:none}
 .px-assist .adjust{display:flex;gap:4px;flex-wrap:wrap;padding:5px}
 .px-assist .adjust button{font-size:11px;border:1px solid #ffffff30;border-radius:8px;padding:6px}
 .px-assist [hidden]{display:none!important}
 .px-assist .palette-slot{display:none}
 @media(max-width:720px){
  dialog.px-assist{inset:auto 7px calc(68px + env(safe-area-inset-bottom)) 7px;width:auto;height:min(51dvh,430px);border-radius:16px}
  .px-assist .visual-stage{flex-basis:32%;min-height:96px}
  .px-assist[data-mobile-view="palette"] .visual-stage,.px-assist[data-mobile-view="palette"] .thread,.px-assist[data-mobile-view="palette"] .composer-wrap{display:none}
  .px-assist[data-mobile-view="palette"] .palette-slot{display:block;flex:1;min-height:0;overflow:auto;padding:12px}
  .px-assist[data-mobile-view="palette"] .palette-slot #draw-palette{display:grid!important;grid-template-columns:repeat(8,minmax(28px,1fr));gap:8px;justify-items:center;align-content:start}
  .px-assist[data-mobile-view="palette"] .palette-slot .draw-color{max-width:34px!important;width:100%!important;height:auto!important;aspect-ratio:1}
 }
 @media(max-width:380px){dialog.px-assist{left:5px;right:5px;height:min(54dvh,430px)}.px-assist .meta{gap:5px}}
 </style>
 <div class="head"><span class="brand-mark" aria-hidden="true"></span><strong>PiXiEED AI</strong><button class="view-toggle" type="button" data-action="palette" aria-label="パレットを表示">色</button><button class="icon-btn" type="button" data-action="close" aria-label="閉じる">×</button></div>
 <section class="visual-stage" data-preview-slot><div class="stage-empty">AIの編集案がここにリアルタイム表示されます</div><div class="apply-row"><button type="button" hidden data-compare>元絵を見る</button><button type="button" hidden data-action="apply">編集案を適用</button></div></section>
 <section class="thread" role="log" aria-live="polite"><div class="welcome"><strong>作品を見ながら一緒に編集</strong><p>変更したいことを自然な言葉で伝えてください。編集案を確認してから作品に反映できます。</p></div></section>
 <div class="palette-slot" data-palette-slot hidden></div>
 <div class="composer-wrap">
  <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:#cddbd6;margin:0 3px 6px"><input type="checkbox" data-cel>今回の依頼に作品情報を添付</label>
  <small data-cel-hint style="display:block;color:#aebdb8;margin:0 3px 5px;font-size:10px"></small>
  <div class="composer"><textarea rows="1" maxlength="600" aria-label="メッセージ" placeholder="作品の変更を入力"></textarea><button class="send" type="button" data-action="send" aria-label="送信">↑</button></div>
  <div class="meta"><span role="status">日次AI枠・日本時間0時に回復</span><details><summary>色補正</summary><div class="adjust"><button type="button" data-action="light">少し明るく</button><button type="button" data-action="vivid">彩度を上げる</button><button type="button" data-action="gray">低彩度</button></div></details><button type="button" data-action="account">Pro</button><button type="button" data-action="external">ChatGPT ↗</button></div>
 </div>`;

 const close=d.querySelector('[data-action="close"]'),light=d.querySelector('[data-action="light"]'),vivid=d.querySelector('[data-action="vivid"]'),gray=d.querySelector('[data-action="gray"]'),apply=d.querySelector('[data-action="apply"]'),back=d.querySelector('[data-action="account"]'),other=d.querySelector('[data-action="external"]'),send=d.querySelector('[data-action="send"]');
 const input=d.querySelector('textarea'),log=d.querySelector('[role="log"]'),status=d.querySelector('[role="status"]');
 const attach=d.querySelector('[data-cel]'),compare=d.querySelector('[data-compare]'),previewSlot=d.querySelector('[data-preview-slot]'),paletteSlot=d.querySelector('[data-palette-slot]'),palette=document.querySelector('#draw-palette'),paletteParent=palette?.parentElement,paletteNext=palette?.nextSibling,toggle=d.querySelector('[data-action="palette"]');
 const mobile=()=>window.matchMedia('(max-width: 720px)').matches;
 function syncView(){
  const isMobile=mobile();
  if(isMobile){d.dataset.mobileView=d.dataset.mobileView||'chat';if(palette&&palette.parentElement!==paletteSlot)paletteSlot.append(palette);paletteSlot.hidden=d.dataset.mobileView!=='palette';toggle.hidden=false;toggle.textContent=d.dataset.mobileView==='palette'?'AI':'色';toggle.setAttribute('aria-label',d.dataset.mobileView==='palette'?'チャットを表示':'パレットを表示');}
  else{delete d.dataset.mobileView;paletteSlot.hidden=true;if(palette&&palette.parentElement===paletteSlot&&paletteParent?.isConnected)paletteParent.insertBefore(palette,paletteNext?.parentElement===paletteParent?paletteNext:null);toggle.hidden=true;}
 }
 toggle.onclick=()=>{d.dataset.mobileView=d.dataset.mobileView==='palette'?'chat':'palette';syncView();};
 window.addEventListener('resize',syncView);
 const hint=d.querySelector('[data-cel-hint]');
 function describeSend(){
  const a=draw.getAgentState({includePixels:false});
  hint.textContent=attach.checked?'OpenAIに今回の依頼文、直近の会話（最大6件）、寸法、主な16色の内訳'+(a.width*a.height<=1024?'、現在のコマの画素配置':'')+'を送信します。':'OpenAIに今回の依頼文と直近の会話（最大6件）を送信します。';
 }
 attach.onchange=describeSend;describeSend();
 const controller=new AbortController();
 const conversation=[];
 const say=(text,kind='assistant')=>{log.querySelector('.welcome')?.remove();const p=document.createElement('div');p.className='message '+kind;p.textContent=text;log.append(p);log.scrollTop=log.scrollHeight;};
 const valid=()=>d.open&&isActive()&&!draw.isSharedCanvas()&&!draw.proTargetStatus()&&!controller.signal.aborted;
 const lock=value=>{for(const b of [light,vivid,gray,send,apply,attach,compare])b.disabled=value;};
 async function request(local){
  const prompt=input.value.trim();
  if(!local&&!prompt){input.focus();return;}
  lock(true);compare.hidden=true;compare.onclick=null;apply.hidden=true;apply.onclick=null;previewSlot.querySelector('.preview')?.remove();previewSlot.querySelector('.stage-empty')||previewSlot.prepend(Object.assign(document.createElement('div'),{className:'stage-empty',textContent:'編集案を作成しています…'}));
  let left='';
  try{
   const s=draw.getAgentState({includePixels:false});
   const layer=s.layers.find(l=>l.id===s.active.layerId);
   if(!valid()||s.busy||!layer||['music','normal'].includes(layer.role)||layer.locked||!layer.visible){
    status.textContent='個人作品の表示中の描画レイヤーを選び、外部連携の専用モードや編集中の操作を終了してください。';return;
   }
   const timeline=draw.getTimeline();
   let commands=local;
   if(!local){
    status.textContent='確認中…';
    const session=await createGuestAuthAdapter().getSession();
    if(!session||session.user.is_anonymous){status.textContent='マイページでログインしてください。';return;}
    if(!valid())return;
    if(timeline!==draw.getTimeline())throw Error();
    const cel=attach.checked?describeCel(draw,s):undefined;
    attach.checked=false;describeSend();
    say(prompt,'user');status.textContent='考えています…';
    const res=await fetch(config.url+'/functions/v1/draw-ai',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({prompt,cel,history:conversation.slice(-6)}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(43000)])});
    const data=await res.json();
    if(!res.ok){status.textContent=res.status===401?'無料AIを使うには、マイページでログインしてください。':res.status===403&&data.reason==='limit'?'今日のAI利用枠を使い切りました。日本時間0時に回復します。':res.status===429&&data.reason==='cooldown'?'続けて送信するには4秒ほどお待ちください。':res.status===503?'AIに接続できません。色補正と外部ChatGPT連携は利用できます。':'AIの返答を取得できませんでした。';return;}
    const budget=Number(data.budgetNanoUsd)||(data.tier==='pro'?25000000:5000000);
    const remaining=Math.max(0,Math.min(100,Math.round((data.remainingNanoUsd||0)/budget*100)));
    left='今日のAI枠 残り約'+remaining+'% · 日本時間0時に回復';
    say(data.message);
    conversation.push({role:'user',content:prompt},{role:'assistant',content:String(data.message).slice(0,400)});
    if(conversation.length>6)conversation.splice(0,conversation.length-6);if(input.value.trim()===prompt)input.value='';
    commands=data.commands;
   }
   status.textContent=left;
   if(!commands.length)return;
   if(commands.length>32||!valid()||timeline!==draw.getTimeline())throw Error();
   const operation={type:'batch',operations:commands.map(c=>command(c,s))};
   const prepare=()=>prepareDrawAgentPlan(timeline,s.active,operation,{});
   let plan;
   try{plan=await prepare();}catch(error){
    if(error.code!=='DRAW_COLOR_PALETTE_FULL')throw error;
    for(const op of operation.operations)if(op.type==='color.adjust')op.settings.paletteMode='nearest';
    plan=await prepare();
   }
   if(!valid()||timeline!==draw.getTimeline())return;
   if(!plan.result.changed){status.textContent='現在のパレットでは変化がありません。 '+left;return;}
   const frame=composeAnimationFrameRgba(plan.animation,s.active.frameId);
   const canvas=document.createElement('canvas');canvas.className='preview';canvas.width=s.width;canvas.height=s.height;
   canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(frame.rgba),s.width,s.height),0,0);
   previewSlot.querySelector('.stage-empty')?.remove();
   let original=false;
   compare.hidden=false;
   compare.onclick=()=>{
    original=!original;
    const shown=original?composeAnimationFrameRgba(timeline,s.active.frameId):frame;
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(shown.rgba),s.width,s.height),0,0);
    compare.textContent=original?'編集案を見る':'元絵を見る';
    apply.hidden=original;
   };
   compare.textContent='元絵を見る';
   previewSlot.append(canvas);log.scrollTop=log.scrollHeight;
   status.textContent=(plan.animation.palette.length>s.palette.length?'補正色を追加 · ':'')+'適用前 · '+layer.name+'（レイヤー全体） '+left;
   apply.hidden=false;
   apply.onclick=async()=>{
    lock(true);
    try{
     await draw.executeAgentOperation({expectedRevision:s.revision,projectBinding:s.projectBinding,operation,responseMode:'summary'},{isAuthorized:valid});
     d.close();
    }catch{status.textContent='作品の状態を確認し、編集案を作り直してください。';}
    finally{lock(false);apply.hidden=true;}
   };
  }catch(error){status.textContent=(error?.name==='TimeoutError'?'応答に時間がかかっています。少し待って再送信してください。':'AIに接続できませんでした。通信環境を確認して再送信してください。')+' '+left;}
  finally{lock(false);}
 }
 light.onclick=()=>request(['adjust 15 0 100']);vivid.onclick=()=>request(['adjust 0 0 135']);gray.onclick=()=>request(['adjust 0 0 0']);
 input.addEventListener('keydown',e=>{if(!e.isComposing&&e.keyCode!==229&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(!send.disabled)void request();}});
 send.addEventListener('click',e=>{e.preventDefault();if(!send.disabled)void request();});close.onclick=()=>d.close();
 back.onclick=()=>{d.close();draw.openAccount();};other.onclick=()=>{d.close();external();};
 d.onclose=()=>{window.removeEventListener('resize',syncView);if(palette&&palette.parentElement===paletteSlot&&paletteParent?.isConnected)paletteParent.insertBefore(palette,paletteNext?.parentElement===paletteParent?paletteNext:null);controller.abort();d.remove();};
 const reset=()=>d.close();
 window.addEventListener('pixieed:account-change',reset,{signal:controller.signal});
 window.addEventListener('storage',e=>{if(!e.key||/session|auth-token/.test(e.key))reset();},{signal:controller.signal});
 document.body.append(d);syncView();d.show();
 return d;
}