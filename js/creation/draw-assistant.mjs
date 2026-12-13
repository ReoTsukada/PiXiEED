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
 dialog.px-assist{box-sizing:border-box;width:min(560px,96vw);height:min(680px,94dvh);max-width:none;max-height:none;color:#e8edf2;background:#212121;border:1px solid #3b3b3b;border-radius:20px;padding:0;font:14px/1.55 system-ui,-apple-system,sans-serif;color-scheme:dark;margin:auto;overflow:hidden}
 .px-assist[open]{display:flex;flex-direction:column}.px-assist::backdrop{background:#050505b8}
 .px-assist .head{height:54px;flex:none;display:flex;align-items:center;gap:12px;padding:0 16px;border-bottom:1px solid #383838}
 .px-assist .head strong{font-size:15px;font-weight:650;margin-right:auto}
 .px-assist button{border:0;background:transparent;color:#e8edf2;font:inherit;cursor:pointer}
 .px-assist .icon-btn{width:36px;height:36px;border-radius:10px;font-size:20px}.px-assist button:hover{background:#333}
 .px-assist .thread{overflow:auto;flex:1;min-height:0;padding:18px 18px 12px;white-space:pre-wrap;overflow-wrap:anywhere}
 .px-assist .welcome{max-width:400px;margin:15vh auto 0;text-align:center;color:#e8edf2}
 .px-assist .welcome strong{font-size:19px}.px-assist .welcome p{color:#aeb4ba}
 .px-assist .message{width:fit-content;max-width:88%;padding:10px 14px;border-radius:16px;margin:10px 0}
 .px-assist .message.user{margin-left:auto;background:#303030}
 .px-assist .message.assistant{margin-right:auto;background:#292929}
 .px-assist .preview{display:block;margin:14px auto;image-rendering:pixelated;width:min(100%,400px);height:190px;object-fit:contain;background:#111;border-radius:10px}
 .px-assist .composer-wrap{flex:none;padding:10px 14px 12px;border-top:1px solid #383838}
 .px-assist .composer{display:flex;align-items:end;gap:8px;padding:8px;background:#303030;border:1px solid #454545;border-radius:18px}
 .px-assist textarea{box-sizing:border-box;flex:1;min-height:42px;max-height:130px;resize:vertical;border:0;outline:0;background:transparent;color:#f4f4f4;padding:10px 8px;font:inherit;font-size:15px;line-height:1.45}
 .px-assist .send{width:38px;height:38px;border-radius:50%;background:#f4f4f4;color:#1d1d1d;font-size:20px;font-weight:700}
 .px-assist .send:hover{background:#d7f5e8}.px-assist button:disabled{opacity:.45;cursor:wait}
 .px-assist .meta{display:flex;align-items:center;gap:10px;min-height:27px;padding:3px 4px 0;color:#aeb4ba;font-size:11px}
 .px-assist .meta [role=status]{margin-right:auto}
 .px-assist .meta a{color:#c6d8d0;text-decoration:none}
 .px-assist details{position:relative}.px-assist summary{cursor:pointer;list-style:none;padding:5px 8px;border-radius:8px}.px-assist summary::-webkit-details-marker{display:none}
 .px-assist .adjust{display:flex;gap:4px;flex-wrap:wrap;padding:5px}
 .px-assist .adjust button{font-size:12px;border:1px solid #4b4b4b;border-radius:8px;padding:6px 9px}
 .px-assist .apply-row{padding:0 14px 4px;display:flex;justify-content:center}
 .px-assist .apply{background:#f4f4f4;color:#1d1d1d;border-radius:12px;padding:10px 16px;font-weight:650}
 .px-assist [hidden]{display:none!important}
 @media(max-width:600px){dialog.px-assist{width:100vw;height:100dvh;border-radius:0;border:0}.px-assist .welcome{margin:12vh auto 0}}
 </style>
 <div class="head"><strong>PiXiEED AI</strong><button class="icon-btn" data-action="close" aria-label="閉じる">×</button></div>
 <section class="thread" role="log" aria-live="polite"><div class="welcome"><strong>作品づくりをお手伝いします</strong><p>描きたいものや、変えたい色を教えてください。送信ごとに独立した依頼として扱います。</p></div></section>
 <div class="apply-row"><button hidden data-compare>元絵を見る</button><button class="apply" data-action="apply" hidden>プレビューを適用</button></div>
 <div class="composer-wrap">
  <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#ccd4da;margin:0 4px 8px"><input type="checkbox" data-cel>今回の依頼に選択レイヤーの情報を添付</label>
  <div class="composer"><textarea rows="1" maxlength="600" aria-label="メッセージ" placeholder="メッセージを入力"></textarea><button class="send" data-action="send" aria-label="送信">↑</button></div>
  <div class="meta"><span role="status">無料の月間利用枠あり</span><details><summary>色補正</summary><div class="adjust"><button data-action="light">少し明るく</button><button data-action="vivid">彩度を上げる</button><button data-action="gray">低彩度</button></div></details><button data-action="account">Pro</button><button data-action="external">ChatGPT ↗</button></div>
 </div>`;
 const close=d.querySelector('[data-action="close"]'),light=d.querySelector('[data-action="light"]'),vivid=d.querySelector('[data-action="vivid"]'),gray=d.querySelector('[data-action="gray"]'),apply=d.querySelector('[data-action="apply"]'),back=d.querySelector('[data-action="account"]'),other=d.querySelector('[data-action="external"]'),send=d.querySelector('[data-action="send"]');
 const input=d.querySelector('textarea'),log=d.querySelector('[role="log"]'),status=d.querySelector('[role="status]');
 const attach=d.querySelector('[data-cel]'),compare=d.querySelector('[data-compare]');
 const hint=document.createElement('small');
 hint.style.cssText='display:block;color:#bbb;margin:0 4px 6px';
 attach.parentElement.after(hint);
 function describeSend(){
  const a=draw.getAgentState({includePixels:false});
  hint.textContent=attach.checked?'OpenAIに依頼文、寸法、主な16色の内訳'+(a.width*a.height<=1024?'、現在のコマの画素配置':'')+'を送信します。':'OpenAIには今回の依頼文だけを送信します。';
 }
 attach.onchange=describeSend;describeSend();
 const controller=new AbortController();
 const say=(text,kind='assistant')=>{log.querySelector('.welcome')?.remove();const p=document.createElement('div');p.className='message '+kind;p.textContent=text;log.append(p);log.scrollTop=log.scrollHeight;};
 const valid=()=>d.open&&isActive()&&!draw.isSharedCanvas()&&!draw.proTargetStatus()&&!controller.signal.aborted;
 const lock=value=>{for(const b of [light,vivid,gray,send,apply,attach,compare])b.disabled=value;};
 async function request(local){
  const prompt=input.value.trim();
  if(!local&&!prompt){input.focus();return;}
  lock(true);compare.hidden=true;compare.onclick=null;apply.hidden=true;apply.onclick=null;log.querySelector('.preview')?.remove();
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
    const res=await fetch(config.url+'/functions/v1/draw-ai',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({prompt,cel}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(43000)])});
    const data=await res.json();
    if(!res.ok){status.textContent=res.status===401?'無料AIを使うには、マイページでログインしてください。':res.status===403&&data.reason==='limit'?'今月の無料AI枠を使い切りました。次回の回復を待つか、Proの利用枠をご確認ください。':res.status===429&&data.reason==='cooldown'?'続けて送信するには4秒ほどお待ちください。':res.status===503?'AIに接続できません。色補正と外部ChatGPT連携は利用できます。':'AIの返答を取得できませんでした。';return;}
    const budget=data.tier==='pro'?100000000:20000000;
    const remaining=Math.max(0,Math.min(100,Math.round((data.remainingNanoUsd||0)/budget*100)));
    left='今月のAI枠 残り約'+remaining+'%';
    say(data.message);if(input.value.trim()===prompt)input.value='';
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
   log.querySelector('.welcome')?.remove();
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
   log.append(canvas);log.scrollTop=log.scrollHeight;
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
  }catch{status.textContent='編集案を作れませんでした。接続や依頼内容をご確認ください。 '+left;}
  finally{lock(false);}
 }
 light.onclick=()=>request(['adjust 15 0 100']);vivid.onclick=()=>request(['adjust 0 0 135']);gray.onclick=()=>request(['adjust 0 0 0']);
 input.addEventListener('keydown',e=>{if(!e.isComposing&&e.keyCode!==229&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(!send.disabled)void request();}});
 send.onclick=()=>request();close.onclick=()=>d.close();
 back.onclick=()=>{d.close();draw.openAccount();};other.onclick=()=>{d.close();external();};
 d.onclose=()=>{controller.abort();d.remove();};
 const reset=()=>d.close();
 window.addEventListener('pixieed:account-change',reset,{signal:controller.signal});
 window.addEventListener('storage',e=>{if(!e.key||/session|auth-token/.test(e.key))reset();},{signal:controller.signal});
 document.body.append(d);d.showModal();
 return d;
}