import {createGuestAuthAdapter} from '../social/guest-auth-adapter.mjs';
import {mountPro,proUntil} from '../pixieed-pro.mjs?rev=20261212-account-1';

export async function openDrawAccount({projects,sharing,gpt,signal}={}){
 const auth=createGuestAuthAdapter();
 const d=document.createElement('dialog');
 d.className='px-my';d.setAttribute('aria-labelledby','px-my-title');
 d.innerHTML=`<style>
 dialog.px-my{box-sizing:border-box;width:min(94vw,470px);max-width:96vw;max-height:90dvh;overflow:auto;margin:auto;padding:0 16px 16px;color:#f4f8fa;background:#14232d;border:1px solid #405969;border-radius:18px;font:14px/1.55 system-ui;overscroll-behavior:contain;color-scheme:dark}
 .px-my::backdrop{background:#06111bc4}.px-my [hidden]{display:none!important}
 .px-my .my-title,.px-my .my-tabs,.px-my .my-actions{display:flex;align-items:center;gap:6px}
 .px-my .my-title{justify-content:space-between;position:sticky;top:0;background:#14232d;z-index:2;padding:10px 0}
 .px-my h2{font:700 18px system-ui;margin:0}.px-my button,.px-my input,.px-my select{box-sizing:border-box;background:#233845;color:inherit;border:1px solid #415968;border-radius:10px;min-height:42px;padding:8px;font:inherit}
 .px-my button{cursor:pointer}.px-my button:disabled{opacity:.55}.px-my button:focus-visible{outline:2px solid #99f7db}
 .px-my .my-tabs button,.px-my .my-actions button{flex:1;white-space:nowrap;padding:6px 3px;font-size:13px}
 .px-my .my-tabs [aria-pressed=true],.px-my button.my-primary{background:#8ae8cf;color:#102f2b;font-weight:bold}
 .px-my .my-close{min-width:42px;font-size:18px}.px-my form{display:grid;gap:10px}.px-my input,.px-my select{width:100%;font-size:16px}
 .px-my .my-body{padding:14px 1px;overflow-wrap:anywhere}.px-my p{margin:6px 0 12px}.px-my .my-msg{color:#b6d7dd;font-size:13px}
 .px-my iframe{display:block;width:100%;height:55dvh;border:none;border-radius:12px}.px-my .my-actions{padding-top:12px;border-top:1px solid #38505c}
 </style>
 <div class="my-title"><h2 id="px-my-title">マイページ</h2><button type="button" class="my-close" aria-label="マイページを閉じる">×</button></div>
 <div class="my-tabs"><button>アカウント</button><button>Pro</button><button>設定・記録</button></div>
 <div class="my-body"><section><p class="my-msg" role="status">確認中…</p>
 <form hidden><select aria-label="ログイン方法"><option value="existing">ログイン</option><option value="new">新規登録</option></select>
 <input type="email" required autocomplete="email" placeholder="メールアドレス" aria-label="メールアドレス">
 <input hidden inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" placeholder="メールの確認コード" aria-label="メールの確認コード">
 <button class="my-primary">確認コードを送信</button><button type="button" hidden>入力をやり直す</button></form>
 <button class="my-check">ログイン状態を確認</button></section>
 <section hidden><div id="pro"></div></section><section hidden></section></div>
 <div class="my-actions"></div>`;
 const q=sel=>d.querySelector(sel),form=q('form'),[email,code]=form.querySelectorAll('input'),mode=q('select'),[submit,reset]=form.querySelectorAll('button'),status=q('.my-msg'),check=q('.my-check');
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
 function select(n){
  panes.forEach((p,i)=>{p.hidden=i!==n;tabs[i].setAttribute('aria-pressed',String(i===n));});
  if(n===1&&!proMounted){mountPro(q('#pro'),{embedded:true});proMounted=true;q('#pro details').open=true;}
  if(n===2&&!panes[n].firstChild){
    const frame=document.createElement('iframe');frame.title='作品とプロフィール設定';frame.src='/profile/?embedded=draw';panes[n].append(frame);
  }
 }
 tabs.forEach((b,i)=>b.onclick=()=>select(i));select(0);
 function stage(sent){
  email.readOnly=mode.disabled=sent;code.hidden=reset.hidden=!sent;code.required=sent;code.value='';
  submit.textContent=sent?'確認して続ける':'確認コードを送信';
 }
 reset.onclick=()=>{stage(false);status.textContent='メールアドレスとログイン方法を確認してください。';email.focus();};
 async function inspect(){
  const s=await auth.getSession();
  const registered=s?.user?.is_anonymous===false;
  form.hidden=registered;stage(false);
  status.textContent=registered?'ログイン中　'+s.user.email:'ゲスト利用中。登録・ログイン後も端末内の作品は残ります。';
  if(registered){changed=true;proMounted=false;void proUntil().catch(()=>{});}
 }
 async function run(fn){
  if(busy)return;busy=true;submit.disabled=reset.disabled=check.disabled=true;
  const wasSent=!code.hidden;mode.disabled=email.disabled=code.disabled=true;
  try{await fn();}catch(e){status.textContent=e.message||'操作に失敗しました。';if(!wasSent)stage(false);}
  finally{busy=false;submit.disabled=reset.disabled=check.disabled=email.disabled=code.disabled=false;mode.disabled=!code.hidden;}
 }
 check.onclick=()=>run(inspect);
 form.onsubmit=e=>{
  e.preventDefault();
  const value=email.value.trim(),isNew=mode.value==='new';
  void run(async()=>{
    if(code.hidden){
      status.textContent='確認メールを依頼しています…';
      if(isNew){await auth.ensureGuestSession();await auth.beginEmailRegistration(value);}
      else await auth.sendExistingLoginCode(value);
      stage(true);status.textContent='メールに届いた確認コードを入力してください。';setTimeout(()=>code.focus(),0);
    }else{
      const input={email:value,code:code.value.trim()};
      if(isNew)await auth.verifyEmailRegistration(input);else await auth.verifyExistingLoginCode(input);
      changed=true;await inspect();
    }
  });
 };
 if(signal?.aborted)return false;
 document.body.append(d);d.showModal();void run(inspect);
 return new Promise(resolve=>{
   signal?.addEventListener('abort',quit,{once:true});
   d.addEventListener('close',()=>{signal?.removeEventListener('abort',quit);d.remove();resolve(changed);},{once:true});
 });
}
