import {createGuestAuthAdapter} from '../social/guest-auth-adapter.mjs?rev=20261213-my-page-ux-3';
import {mountPro,proUntil} from '../pixieed-pro.mjs?rev=20261213-my-page-ux-3';

export async function openDrawAccount({projects,sharing,gpt,gptPhase,observeGpt,signal}={}){
 const auth=createGuestAuthAdapter();
 const d=document.createElement('dialog');
 d.className='px-my';d.setAttribute('aria-labelledby','px-my-title');
 d.innerHTML=`<style>dialog.px-my{--mint:#8be3cb;--edge:#344850;box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(730px,94vw);max-width:none;height:min(620px,88dvh);max-height:var(--my-vh,100dvh);padding:0;border:1px solid var(--edge);border-radius:20px;overflow:hidden;background:#13212a;color:#f0f6f7;box-shadow:0 20px 70px #0006;font:14px/1.55 system-ui,sans-serif;color-scheme:dark;text-align:left}
dialog.px-my[open]{display:grid;grid-template-columns:182px minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:"head head" "tabs body" "actions body"}
.px-my::backdrop{background:#071016bc}.px-my *{box-sizing:border-box;min-width:0}.px-my [hidden]{display:none!important}
.px-my .my-title,.px-my .my-id,.px-my .my-controls{display:flex;align-items:center;gap:10px}
.px-my .my-title{grid-area:head;justify-content:space-between;padding:10px 18px;border-bottom:1px solid var(--edge)}
.px-my .my-title h2{font:700 18px/1.4 system-ui;margin:0;color:inherit}
.px-my :is(button,input,select){border:1px solid var(--edge);border-radius:11px;min-height:44px;padding:9px 12px;display:inline-flex;align-items:center;justify-content:center;gap:8px;color:inherit;background:#20333f;font:inherit;cursor:pointer;line-height:1.35}
.px-my button:disabled{opacity:.55;cursor:default}.px-my :is(button,input,summary,select):focus-visible{outline:2px solid var(--mint);outline-offset:2px}
.px-my button.my-close{width:44px;flex:none;font-size:22px;border:0;background:transparent}
.px-my .my-tabs,.px-my .my-actions{display:flex;flex-direction:column;gap:5px;padding:14px 10px;background:#101c24}
.px-my .my-tabs{grid-area:tabs;overflow:auto}.px-my .my-actions{grid-area:actions;border-top:1px solid var(--edge)}
.px-my :is(.my-tabs,.my-actions) button{justify-content:flex-start;color:#c2d1d8;background:none;border-color:transparent;font-weight:600;white-space:nowrap}
.px-my button svg{width:19px;height:19px;flex:none;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
.px-my .my-tabs button[aria-pressed=true]{background:#204640;color:var(--mint);border-color:#36685e}
.px-my .my-body{grid-area:body;overflow:auto;overscroll-behavior:contain;padding:16px;overflow-wrap:anywhere;scroll-padding-block:12px}
.px-my .my-id{padding:14px;border-radius:14px;background:#1d343c;margin-bottom:14px}
.px-my .my-avatar{display:grid;place-items:center;width:42px;height:42px;border-radius:14px;background:#8be3cb;color:#123630;font:bold 18px system-ui;flex:none}
.px-my .my-id strong{display:block;font-size:16px}.px-my .my-id small{color:#c5d6da;font-size:13px}
.px-my .my-msg{color:#d5e2e7;font-size:13px;margin:10px 0}.px-my .my-msg:empty{display:none}.px-my .my-account-guide{margin:0 0 12px;padding:12px 14px;border:1px solid #344f57;border-radius:13px;background:#172c34}.px-my .my-account-guide strong{display:block;color:#9ce7cf;margin-bottom:4px}.px-my .my-account-guide p,.px-my .my-frame-intro p{margin:0;color:#d5e2e7;font-size:13px}.px-my .my-frame-intro strong{display:block;font-size:16px;margin-bottom:3px}
.px-my form{display:grid;gap:10px;margin:0}.px-my .my-modes{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:3px;border-radius:12px;background:#0d1920}
.px-my .my-modes button{border:0;background:none}.px-my .my-modes [aria-pressed=true]{background:#2a424f;color:white;font-weight:bold}
.px-my label{font-weight:600;font-size:13px}.px-my input{display:block;cursor:text;background:#101c24;width:100%;font-size:16px}
.px-my button.my-primary{color:#10372c;background:var(--mint);font-weight:700}.px-my button.my-check{color:#b0d5dc;background:none;font-size:13px;border:0;padding-inline:4px}
.px-my .my-body #pro{margin:0;padding:14px}.px-my #pro :is(button,select){white-space:normal;max-width:100%;margin:4px 0}.px-my #pro [data-actions]{display:grid;gap:4px}.px-my #pro summary{flex-wrap:wrap}
.px-my .my-frame{display:grid;grid-template-rows:auto minmax(0,1fr);gap:10px;height:100%;min-height:0}.px-my .my-frame-slot{height:100%;min-height:0}.px-my iframe{display:block;height:100%;width:100%;border:0;border-radius:12px;background:#fff}
@media(hover:hover){.px-my button:not(:disabled):hover{background-color:#31505f;color:#fff}.px-my button.my-primary:hover{background:#acf1df;color:#10372c}}
@media(max-width:660px),(max-height:440px){
 dialog.px-my[open]{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr) auto;grid-template-areas:"head" "tabs" "body" "actions";width:min(100vw,550px);height:min(550px,94dvh);margin:auto auto 0;border-radius:20px 20px 0 0;top:var(--my-top,0px);bottom:var(--my-bottom,0px)}
 .px-my .my-title{padding:4px 10px 4px 16px}.px-my .my-title h2{font-size:17px}
 .px-my .my-tabs,.px-my .my-actions{flex-direction:row;padding:6px 8px;gap:4px}
 .px-my .my-actions{padding-bottom:max(7px,env(safe-area-inset-bottom))}
 .px-my :is(.my-tabs,.my-actions) button{flex:1;justify-content:center;padding:4px 1px;gap:4px;font-size:13px}
 .px-my .my-actions button{flex-direction:column;font-size:12px;gap:2px}
 .px-my .my-body{padding:14px}.px-my .my-id{padding:10px;margin-bottom:10px}
}
@media(max-width:410px){.px-my .my-tabs svg{display:none}.px-my .my-tabs button{font-size:12px}}
@media(max-height:440px){dialog.px-my[open]{height:100dvh;width:100vw;border-radius:0}.px-my .my-actions button{flex-direction:row}.px-my .my-title{padding-block:0}}
@media(max-width:660px),(max-height:440px){.px-my[data-keyboard] .my-actions,.px-my[data-keyboard] .my-tabs{display:none!important}}.px-my .my-actions button.my-live{color:var(--mint);background:#204640}
.px-my .my-id{margin-bottom:8px;padding:10px 12px}.px-my .my-msg{margin:6px 0 10px}
.px-my .my-check{margin-top:4px}.px-my .my-body:has(.my-frame:not([hidden])){padding:6px}
@media(max-width:660px){dialog.px-my[open]{height:min(550px,94dvh);max-height:var(--my-vh,100dvh)}.px-my .my-body{padding-block:10px}.px-my .my-tabs{padding-block:3px}}
</style>
 <div class="my-title"><h2 id="px-my-title">マイページ</h2><button type="button" class="my-close" aria-label="マイページを閉じる">×</button></div>
 <div class="my-tabs" role="group" aria-label="マイページのメニュー"><button>アカウント</button><button>Pro</button><button>設定</button></div>
 <div class="my-body"><section>
 <div class="my-id"><span class="my-avatar" aria-hidden="true">P</span><div><strong>確認中…</strong><small></small></div></div>
 <p class="my-msg" role="status" aria-live="polite"></p>
 <div class="my-account-guide"><strong>PiXiEED共通アカウント</strong><p>メールアドレスを登録すると、PiXiEEDの各ページで同じアカウントを使えます。登録やログインをしても、この端末の作品は削除されません。</p></div>
 <form hidden>
 <div class="my-modes" role="group" aria-label="ログイン方法"><button type="button" aria-pressed="true">ログイン</button><button type="button" aria-pressed="false">新規登録</button></div>
 <label for="my-email">メールアドレス</label><input id="my-email" type="email" required autocomplete="email" placeholder="name@example.com">
 <label for="my-code" hidden>確認コード</label><input id="my-code" hidden inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" placeholder="メールに届いた数字">
 <button class="my-primary">確認コードを送信</button><button class="my-reset" type="button" hidden>入力をやり直す</button></form>
 <button class="my-check">ログイン状態を再確認</button></section>
 <section hidden><div id="pro"></div></section><section class="my-frame" hidden><div class="my-frame-intro"><strong>プロフィールと作品の設定</strong><p>作者名、ホームへの作品掲載、この端末の作品を管理します。</p></div><div class="my-frame-slot"></div></section></div>
 <div class="my-actions"></div>`;
 const q=sel=>d.querySelector(sel),form=q('form'),[email,code]=form.querySelectorAll('input'),submit=q('.my-primary'),reset=q('.my-reset'),status=q('.my-msg'),check=q('.my-check');
 const modes=[...d.querySelectorAll('.my-modes button')];
 let isNew=false;
 modes.forEach((b,i)=>b.onclick=()=>{
   isNew=i===1;modes.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
   status.textContent=isNew?'この端末のゲストアカウントにメールアドレスを登録します。':'登録済みのメールアドレスでログインできます。';
 });
 const panes=[...d.querySelectorAll('.my-body>section')],tabs=[...d.querySelectorAll('.my-tabs button')];
 let busy=false,changed=false,proMounted=false;
 const quit=()=>d.close();
 q('.my-close').onclick=quit;
 const shortcuts=q('.my-actions');
 for(const [name,fn] of [['作品を管理',projects],['共有・枠',sharing],['GPT連携',gpt]]){
  if(!fn)continue;
  const b=document.createElement('button');b.textContent=name;b.onclick=()=>{quit();fn();};shortcuts.append(b);
 }
 shortcuts.hidden=!shortcuts.childElementCount;
 if(gpt&&gptPhase){
  const state=shortcuts.lastElementChild;
  const label=state.firstChild;
  function updateConnection(){
   const phase=gptPhase();
   label.nodeValue=phase==='connected'?'GPT接続中':phase==='waiting'?'コード表示':'GPT連携';
   state.classList.toggle('my-live',phase==='connected'||phase==='waiting');
  }
  updateConnection();
  if(!signal?.aborted){
   const off=observeGpt?.(updateConnection);
   if(off)d.addEventListener('close',off,{once:true});
  }
 }
 const paths=['M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0','M3 9l5-5h8l5 5-9 12zM3 9h18M8 9l4 12 4-12','M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M8 16v4','M3 5h7l2 3h9v12H3z','M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 11l8-5M8 13l8 5','M10 3l2 7 7 2-7 2-2 7-2-7-6-2 6-2zM19 2v6M16 5h6'];
 [...tabs,...shortcuts.children].forEach((b,i)=>b.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[i]+'"/></svg>'));
 function select(n){
  q('.my-body').scrollTop=0;
  panes.forEach((p,i)=>{p.hidden=i!==n;tabs[i].setAttribute('aria-pressed',String(i===n));});
  if(n===1&&!proMounted){mountPro(q('#pro'),{embedded:true});proMounted=true;q('#pro details').open=true;}
  if(n===2&&!panes[n].querySelector('.my-frame-slot')?.firstChild){
    const slot=panes[n].querySelector('.my-frame-slot');
    const frame=document.createElement('iframe');frame.title='プロフィールと作品の設定';frame.src='/profile/?embedded=draw';slot.append(frame);
  }
 }
 tabs.forEach((b,i)=>b.onclick=()=>select(i));select(0);
 function stage(sent){
  email.readOnly=sent;modes.forEach(b=>b.disabled=sent);q('label[for=my-code]').hidden=!sent;code.hidden=reset.hidden=!sent;code.required=sent;code.value='';
  submit.textContent=sent?'確認して続ける':'確認コードを送信';
 }
 reset.onclick=()=>{stage(false);status.textContent='メールアドレスとログイン方法を確認してください。';email.focus();};
 async function inspect(){
  const s=await auth.getSession();
  const registered=s?.user?.is_anonymous===false;
  form.hidden=registered;stage(false);
  q('.my-id strong').textContent=registered?'ログイン中':'ゲスト';
  q('.my-id small').textContent=registered?s.user.email:'作品はこの端末に保存されます';
  q('.my-avatar').textContent=registered?s.user.email.slice(0,1).toUpperCase():'P';
  status.textContent=registered?'':'このブラウザーでPiXiEED全体にログインできます。端末の作品は残ります。';
  if(registered){changed=true;if(!proMounted)void proUntil().catch(()=>{});}
 }
 async function run(fn){
  if(busy)return;busy=true;submit.disabled=reset.disabled=check.disabled=true;
  const wasSent=!code.hidden;modes.forEach(b=>b.disabled=true);email.disabled=code.disabled=true;
  try{await fn();}catch(e){if(fn===inspect){form.hidden=false;q('.my-id strong').textContent='ログイン状態を確認できません';status.textContent=(e.message||'状態を確認できません。')+' ログイン・新規登録はこの画面から続けられます。';stage(false);}else{status.textContent=e.message||'操作に失敗しました。';if(!wasSent)stage(false);}}
  finally{busy=false;submit.disabled=reset.disabled=check.disabled=email.disabled=code.disabled=false;modes.forEach(b=>b.disabled=!code.hidden);}
 }
 check.onclick=()=>run(inspect);
 form.onsubmit=e=>{
  e.preventDefault();
  const value=email.value.trim();
  void run(async()=>{
    if(code.hidden){
      status.textContent='確認メールを依頼しています…';
      if(isNew){await auth.ensureGuestSession();await auth.beginEmailRegistration(value);}
      else await auth.sendExistingLoginCode(value);
      stage(true);status.textContent='メールに届いた確認コードを入力してください。';setTimeout(()=>code.focus(),0);
    }else{
      const input={email:value,code:code.value.trim()};
      if(isNew)await auth.verifyEmailRegistration(input);else await auth.verifyExistingLoginCode(input);
      window.dispatchEvent(new Event('pixieed:account-change'));
      changed=true;proMounted=false;panes[2].replaceChildren();await inspect();
    }
  });
 };
 if(signal?.aborted)return false;
 function syncAccount(event){
  if(event.key && !['PiXiEED:supabase-session:v1','PiXiEED:legacy-owner-session:v1','sb-kyyiuakrqomzlikfaire-auth-token'].includes(event.key))return;
  proMounted=false;panes[2].replaceChildren();select(0);void run(inspect);
 }
 window.addEventListener('storage',syncAccount);
 d.addEventListener('close',()=>window.removeEventListener('storage',syncAccount),{once:true});
 const vv=window.visualViewport;
 function fit(){
  if(!vv)return;
  d.style.setProperty('--my-vh',vv.height+'px');
  d.style.setProperty('--my-top',vv.offsetTop+'px');
  d.style.setProperty('--my-bottom',Math.max(0,innerHeight-vv.height-vv.offsetTop)+'px');
  d.toggleAttribute('data-keyboard',innerHeight-vv.height>100);
  if(d.contains(document.activeElement)&&document.activeElement.matches('input'))document.activeElement.scrollIntoView({block:'nearest'});
 }
 document.body.append(d);d.showModal();fit();vv?.addEventListener('resize',fit);vv?.addEventListener('scroll',fit);
 d.addEventListener('close',()=>{vv?.removeEventListener('resize',fit);vv?.removeEventListener('scroll',fit);},{once:true});
 void run(inspect);
 return new Promise(resolve=>{
   signal?.addEventListener('abort',quit,{once:true});
   d.addEventListener('close',()=>{signal?.removeEventListener('abort',quit);d.remove();resolve(changed);},{once:true});
 });
}
