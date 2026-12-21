import {readPixelImageDimensions} from '../pixel-scale.mjs?rev=20260929-claude-integration-1';
import {describeReference} from './draw-structure.mjs?rev=vision-1';
import {formatAssetAudit} from './draw-style-library.mjs?rev=phase11-1';
import {supabaseConfig as config} from '../../data/site-config.js?rev=20261004-puzzle-share-1';
import {runDrawAiAgent,readDrawAiMemory,writeDrawAiMemory} from './draw-ai-agent.mjs?rev=phase11-1';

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
 '.px-assist-head button[data-reference],.px-assist-head button[data-style-library]{font-size:12px;width:auto;min-width:44px;padding:0 8px;margin-left:0}.px-assist-head strong{margin-right:auto}.px-assist-head button[data-action=close]{margin-left:0}.px-assist-head [data-reference] img{width:28px;height:28px;object-fit:contain;vertical-align:middle}.px-assist-head [data-reference][aria-pressed=true]{border-color:#85dbc5}'+
 '</style>'+
 '<div class="px-assist-head"><strong>PiXiEED AI</strong><input type="file" accept="image/png,image/jpeg,image/webp" hidden><button type="button" data-reference aria-pressed="false">参考</button><button type="button" data-style-library>作風</button><button type="button" data-action="close" aria-label="チャットを閉じる">×</button></div>'+
 '<section class="px-assist-thread" role="log" aria-live="polite"><div class="px-assist-welcome"><p>キャンバスを見ながら、変更したい内容を入力してください。</p></div></section>'+
 '<div class="px-assist-composer-wrap"><div class="px-assist-composer"><textarea rows="1" maxlength="1200" aria-label="メッセージ" placeholder="メッセージを入力"></textarea><button class="px-assist-send" type="button" data-action="send" aria-label="送信">↑</button></div><div class="px-assist-meta"><span role="status">依頼文・プレビュー・寸法・配色・コマとレイヤー構成・適用中の作風と参照情報を送信します</span></div></div>';
 document.body.append(pane);
 const input=pane.querySelector('textarea'),log=pane.querySelector('[role="log"]'),status=pane.querySelector('[role="status"]');
 const send=pane.querySelector('[data-action="send"]');
 const controller=new AbortController();
 let requestController=null,busy=false;
 let destroyed=false,celSnapshotCache=null;
 const attach=pane.querySelector('[data-reference]'),fileInput=pane.querySelector('input[type=file]');
 let attachment=null,pending=false,epoch=0;
 const clearReference=()=>{
   epoch++;attachment=null;pending=false;fileInput.value='';
   attach.textContent='参考';attach.setAttribute('aria-pressed','false');attach.setAttribute('aria-label','参考画像を選択');
 };
 clearReference();
 attach.onclick=()=>{
   if(busy)return;
   if(attachment||pending){clearReference();status.textContent='参考画像を外しました。';return;}
   fileInput.click();
 };
 fileInput.onchange=async()=>{
   const file=fileInput.files?.[0];if(!file||busy)return;
   clearReference();pending=true;
   const ticket=epoch;
   status.textContent='端末内で輪郭と色のまとまりを確認中…';
   try{
     if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('8MB以内のPNG・JPEG・WebPを選んでください。');
     const head=new Uint8Array(await file.slice(0,262144).arrayBuffer());
     const size=readPixelImageDimensions(head,file.type);
     if(!size||size.width*size.height>16000000||Math.max(size.width,size.height)>8192)throw Error('寸法を確認できないか、画像が大きすぎます。');
     if(ticket!==epoch)return;
     const bitmap=await createImageBitmap(file);
     try{
       if(ticket!==epoch||destroyed)return;
       const canvas=document.createElement('canvas'),scale=Math.min(1,256/Math.max(bitmap.width,bitmap.height));
       canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
       const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
       const structure=describeReference(ctx.getImageData(0,0,canvas.width,canvas.height));
       if(!structure)throw Error('不透明な部分がある画像を選んでください。');
       const png=canvas.toDataURL('image/png');
       attachment={structure,png};pending=false;
       const thumb=document.createElement('img');thumb.alt='参考画像';thumb.src=png;attach.replaceChildren(thumb,' ×');
       attach.setAttribute('aria-label','参考画像を外す');attach.setAttribute('aria-pressed','true');
       status.textContent='次の依頼で縮小画像と解析結果をAIに共有します。画像の×で解除できます。';
     }finally{bitmap.close();}
   }catch(error){
     if(ticket===epoch){clearReference();status.textContent=error.name==='Error'?error.message:'参考画像を読み込めませんでした。';}
   }
 };
 function show(mode){const chat=mode==='ai';if(!chat)clearReference();pane.hidden=!chat;document.body.classList.toggle('draw-ai-active',chat);if(chat)input.focus({preventScroll:true});}
 pane.querySelector('[data-action="close"]').onclick=()=>show('palette');
 pane.querySelector('[data-style-library]').onclick=()=>{
   if(busy)return;
   try{
     const library=draw.styleLibrary(),dialog=document.createElement('dialog');
     dialog.style.cssText='background:#192532;color:white;border:1px solid #596978;border-radius:14px;padding:18px;width:min(90vw,420px);max-height:80vh';
     const title=document.createElement('strong');title.textContent='この端末の作風';
     const help=document.createElement('p');help.textContent='選んだ作風と配色は、この作品でLunaとMCPが参照します。記憶するには「現在の絵を森の世界として覚えて」と依頼してください。';
     const list=document.createElement('select');list.style.cssText='display:block;width:100%;padding:10px';list.setAttribute('aria-label','保存した作風');
     list.add(new Option('作風を解除',''));
     for(const p of library.list())list.add(new Option(p.name+' · '+p.width+'×'+p.height,p.id));
     list.value=library.current()?.id||'';
     dialog.append(title,help,list);
     const button=(name,action)=>{
       const b=document.createElement('button');b.textContent=name;b.type='button';
       b.style.cssText='padding:10px;margin:12px 6px 0 0;border-radius:8px';
       b.onclick=()=>{try{action();}catch(e){help.textContent=e.message;}};dialog.append(b);
     };
     button('適用',()=>{library.attach(list.value);dialog.close();});
     button('削除',()=>{if(list.value&&confirm('この作風を端末から削除し、使用中の全作品から解除しますか？')){library.remove(list.value);dialog.close();}});
     const report=document.createElement('section');
     button('素材チェック',()=>{
       const canvas=document.createElement('canvas');
       const audit=draw.assetAudit((w,h,at)=>{
         canvas.width=w*3;canvas.height=h*3;
         canvas.style.cssText='display:block;max-width:100%;width:240px;image-rendering:pixelated;background:#394656;margin:8px auto';
         const ctx=canvas.getContext('2d');
         for(let i=0;i<w*h;i++){
           const color=at(i);
           if(!color)continue;
           ctx.fillStyle=color;ctx.fillRect(i%w,Math.floor(i/w),1,1);
         }
         for(let y=0;y<3;y++)for(let x=0;x<3;x++)if(x||y)ctx.drawImage(canvas,0,0,w,h,x*w,y*h,w,h);
       });
       if(!audit)throw Error('65,536画素以内の表示中の描画レイヤーを選んでください。');
       report.style.whiteSpace='pre-line';
       report.textContent='選択コマの3×3表示';
       report.append(canvas,formatAssetAudit(audit));
       report.scrollIntoView({block:'start'});
     });
     button('閉じる',()=>dialog.close());
     dialog.append(report);
     dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
   }catch(e){status.textContent=e.message;}
 };
 const formatReset=value=>{const d=new Date(value);return value&&Number.isFinite(d.getTime())?new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(d)+'に回復':'次の期間に回復';};
 const say=(text,kind='assistant')=>{log.querySelector('.px-assist-welcome')?.remove();const p=document.createElement('div');p.className='px-assist-message '+kind;p.textContent=text;log.append(p);log.scrollTop=log.scrollHeight;};
 const valid=()=>!destroyed&&isActive()&&!draw.isSharedCanvas()&&!draw.proTargetStatus()&&!controller.signal.aborted;
 const lock=value=>{busy=value;send.textContent=value?'×':'↑';send.setAttribute('aria-label',value?'処理を中断':'送信');};
 let resumeButton=null;
 async function request(checkpoint=null){
  const prompt=input.value.trim();if(busy||pending)return;if(!prompt){input.focus();return;}
  requestController=new AbortController();lock(true);
  try{
   const state=draw.getAgentState({includePixels:false});
   if(!valid()||state.busy){status.textContent='編集中の操作を終了してから送信してください。';return;}
   status.textContent='ログインを確認しています…';
   const {createGuestAuthAdapter}=await import('../social/guest-auth-adapter.mjs?rev=20261213-my-page-ux-3');
   const auth=await createGuestAuthAdapter().getSession();
   if(!auth||auth.user.is_anonymous){status.textContent='マイページでログインしてください。';return;}
   if(!valid()||requestController.signal.aborted)return;
   if(checkpoint){
     const now=draw.getAgentState({includePixels:false});
     if(auth.user.id!==checkpoint.user||now.busy||now.revision!==checkpoint.revision||
         JSON.stringify(now.projectBinding)!==checkpoint.binding){
       status.textContent='作品またはアカウントが変わりました。現在の状態から依頼し直してください。';
       input.value='';resumeButton?.remove();return;
     }
   }
   resumeButton?.remove();
   const saved=readDrawAiMemory(auth.user.id,state.projectBinding);
   say(prompt,'user');if(input.value.trim()===prompt)input.value='';
   // Retain the request even if a transient failure interrupts the edit.
   writeDrawAiMemory(auth.user.id,state.projectBinding,[...saved.history,{role:'user',content:prompt}],saved.memory);
   const selected=attachment;clearReference();
   const result=await runDrawAiAgent({draw,config,attachment:selected,token:auth.access_token,prompt,...saved,
     signal:AbortSignal.any([controller.signal,requestController.signal]),isAuthorized:valid,onStatus:text=>{status.textContent=text;}});
   if(!valid())return;
   say(result.message);
   const history=[...saved.history,{role:'user',content:prompt},{role:'assistant',content:result.message.slice(0,1200)}];
   writeDrawAiMemory(auth.user.id,state.projectBinding,history,result.memory);
   if(result.resumable&&state.projectBinding.openEpoch===draw.getAgentState({includePixels:false}).projectBinding.openEpoch){
     const current=draw.getAgentState({includePixels:false});
     const point={original:checkpoint?.original??prompt,user:auth.user.id,revision:current.revision,binding:JSON.stringify(current.projectBinding)};
     resumeButton=document.createElement('button');
     resumeButton.type='button';resumeButton.textContent='未完了部分を再開（AI枠を使用）';
     resumeButton.onclick=()=>{
       if(busy||input.value.trim()){status.textContent='入力欄を空にしてから再開してください。';return;}
       input.value=('前回の未完了部分だけを再開。現在の作品を確認し、完了した作業を繰り返さないでください。元の依頼：'+point.original).slice(0,1200);
       void request(point);
     };
     log.append(resumeButton);log.scrollTop=log.scrollHeight;
   }
   const q=result.quota;
   status.textContent=!q?'操作が完了しました。':q.tier==='unlimited'?'AI利用枠 無制限':
     !Number.isFinite(q.remaining)||!Number.isFinite(q.budget)||q.budget<=0?'AI利用枠の残量を取得できませんでした。':
     (q.tier==='pro'?'月間':'週間')+'AI枠 残り約'+Math.max(0,Math.min(100,Math.round(q.remaining/q.budget*100)))+'% · '+formatReset(q.resetAt);
  }catch(error){
   const cancelled=requestController?.signal.aborted||controller.signal.aborted||error?.name==='AbortError';
   status.textContent=cancelled?'処理を中断しました。変更は適用していません。':String(error?.message||'AI処理に失敗しました。').slice(0,300);
   if(!input.value)input.value=prompt;
  }finally{requestController=null;lock(false);}
 }
 input.addEventListener('keydown',e=>{if(!e.isComposing&&e.keyCode!==229&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(!busy)void request();}});
 send.onclick=e=>{e.preventDefault();if(busy)requestController?.abort();else void request();};

 const reset=()=>{resumeButton?.remove();requestController?.abort();show('palette');};window.addEventListener('pixieed:account-change',reset,{signal:controller.signal});
 window.addEventListener('storage',e=>{if(!e.key||/session|auth-token/.test(e.key))reset();},{signal:controller.signal});
 const close=()=>{if(destroyed)return;destroyed=true;clearReference();controller.abort();document.body.classList.remove('draw-ai-active');pane.remove();palette.hidden=false;};
 if(scope?.add)scope.add(close);
 show(initialMode);
 return {get open(){return !destroyed;},close,show};
}
