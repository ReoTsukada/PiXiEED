import {supabaseConfig as config} from '../../data/site-config.js?rev=20261004-puzzle-share-1';
import {runDrawAiAgent,readDrawAiMemory,writeDrawAiMemory} from './draw-ai-agent.mjs?rev=20261216-ai-inspection-guard-1';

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
 '<div class="px-assist-composer-wrap"><div class="px-assist-composer"><textarea rows="1" maxlength="1200" aria-label="メッセージ" placeholder="メッセージを入力"></textarea><button class="px-assist-send" type="button" data-action="send" aria-label="送信">↑</button></div><div class="px-assist-meta"><span role="status">依頼文・キャンバス寸法・パレット・コマとレイヤー構成を送信します</span></div></div>';
 document.body.append(pane);
 const input=pane.querySelector('textarea'),log=pane.querySelector('[role="log"]'),status=pane.querySelector('[role="status"]');
 const send=pane.querySelector('[data-action="send"]');
 const controller=new AbortController();
 let requestController=null,busy=false;
 let destroyed=false,celSnapshotCache=null;
 function show(mode){const chat=mode==='ai';pane.hidden=!chat;document.body.classList.toggle('draw-ai-active',chat);if(chat)input.focus({preventScroll:true});}
 pane.querySelector('[data-action="close"]').onclick=()=>show('palette');
 const formatReset=value=>{const d=new Date(value);return value&&Number.isFinite(d.getTime())?new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(d)+'に回復':'次の期間に回復';};
 const say=(text,kind='assistant')=>{log.querySelector('.px-assist-welcome')?.remove();const p=document.createElement('div');p.className='px-assist-message '+kind;p.textContent=text;log.append(p);log.scrollTop=log.scrollHeight;};
 const valid=()=>!destroyed&&isActive()&&!draw.isSharedCanvas()&&!draw.proTargetStatus()&&!controller.signal.aborted;
 const lock=value=>{busy=value;send.textContent=value?'×':'↑';send.setAttribute('aria-label',value?'処理を中断':'送信');};
 async function request(){
  const prompt=input.value.trim();if(busy)return;if(!prompt){input.focus();return;}
  requestController=new AbortController();lock(true);
  try{
   const state=draw.getAgentState({includePixels:false});
   if(!valid()||state.busy){status.textContent='編集中の操作を終了してから送信してください。';return;}
   status.textContent='ログインを確認しています…';
   const {createGuestAuthAdapter}=await import('../social/guest-auth-adapter.mjs?rev=20261213-my-page-ux-3');
   const auth=await createGuestAuthAdapter().getSession();
   if(!auth||auth.user.is_anonymous){status.textContent='マイページでログインしてください。';return;}
   if(!valid()||requestController.signal.aborted)return;
   const saved=readDrawAiMemory(auth.user.id,state.projectBinding);
   say(prompt,'user');if(input.value.trim()===prompt)input.value='';
   // Retain the request even if a transient failure interrupts the edit.
   writeDrawAiMemory(auth.user.id,state.projectBinding,[...saved.history,{role:'user',content:prompt}],saved.memory);
   const result=await runDrawAiAgent({draw,config,token:auth.access_token,prompt,...saved,
     signal:AbortSignal.any([controller.signal,requestController.signal]),isAuthorized:valid,onStatus:text=>{status.textContent=text;}});
   if(!valid())return;
   say(result.message);
   const history=[...saved.history,{role:'user',content:prompt},{role:'assistant',content:result.message.slice(0,1200)}];
   writeDrawAiMemory(auth.user.id,state.projectBinding,history,result.memory);
   const q=result.quota;
   status.textContent=!q?'操作が完了しました。':q.tier==='unlimited'?'AI利用枠 無制限':
     (q.tier==='pro'?'月間':'週間')+'AI枠 残り約'+Math.max(0,Math.min(100,Math.round(q.remaining/q.budget*100)))+'% · '+formatReset(q.resetAt);
  }catch(error){
   const cancelled=requestController?.signal.aborted||controller.signal.aborted||error?.name==='AbortError';
   status.textContent=cancelled?'処理を中断しました。変更は適用していません。':String(error?.message||'AI処理に失敗しました。').slice(0,300);
   if(!input.value)input.value=prompt;
  }finally{requestController=null;lock(false);}
 }
 input.addEventListener('keydown',e=>{if(!e.isComposing&&e.keyCode!==229&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(!busy)void request();}});
 send.onclick=e=>{e.preventDefault();if(busy)requestController?.abort();else void request();};

 const reset=()=>{requestController?.abort();show('palette');};window.addEventListener('pixieed:account-change',reset,{signal:controller.signal});
 window.addEventListener('storage',e=>{if(!e.key||/session|auth-token/.test(e.key))reset();},{signal:controller.signal});
 const close=()=>{if(destroyed)return;destroyed=true;controller.abort();document.body.classList.remove('draw-ai-active');pane.remove();palette.hidden=false;};
 if(scope?.add)scope.add(close);
 show(initialMode);
 return {get open(){return !destroyed;},close,show};
}
