// Keep the registered session in the existing auth adapter. Never copy its tokens.
import {memberId, mountPro, proUntil} from './pixieed-pro.mjs?rev=20261213-auth-recovery-2';
import {createGuestAuthAdapter} from './social/guest-auth-adapter.mjs?rev=20261213-auth-recovery-2';
const login=document.getElementById('site-signin');
const auth=createGuestAuthAdapter();
let previous, syncVersion=0;
async function sync(event){
  if(event?.key && !['PiXiEED:supabase-session:v1','PiXiEED:legacy-owner-session:v1','sb-kyyiuakrqomzlikfaire-auth-token','pixieed:pro:v1'].includes(event.key))return;
  const version=++syncVersion, cachedId=memberId();
  if(!login){
    document.documentElement.toggleAttribute('data-pixieed-member',Boolean(cachedId));
    if(previous!==undefined&&(previous!==cachedId||event?.key==='pixieed:pro:v1')){
      let cache;try{cache=JSON.parse(localStorage.getItem('pixieed:pro:v1'));}catch{}
      document.documentElement.toggleAttribute('data-pixieed-pro',Boolean(cachedId&&cache?.id===cachedId&&cache.until>Date.now()));
      if(previous!==cachedId&&cachedId)void proUntil().catch(()=>{});
    }
    previous=cachedId;
    return;
  }
  if(login)login.textContent=cachedId?'ログイン状態を確認中…':'ログイン・新規登録';
  let session;
  try{session=await auth.getSession();}
  catch{
    if(version!==syncVersion)return;
    if(login){login.textContent=cachedId?'ログイン状態を再確認':'ログイン・新規登録';login.title=cachedId?'保存済み情報を確認できません。通信後に再確認してください。':'';}
    document.documentElement.removeAttribute('data-pixieed-member');
    return;
  }
  if(version!==syncVersion)return;
  const id=session?.user?.is_anonymous===false&&session.user.email_confirmed_at?session.user.id:null;
  if(login){login.textContent=id?'アカウントを確認':session?'アカウント登録':'ログイン・新規登録';login.title='';}
  document.documentElement.toggleAttribute('data-pixieed-member',Boolean(id));
  if(previous!==undefined && (previous!==id || event?.key==='pixieed:pro:v1')){
    let cache;
    try{cache=JSON.parse(localStorage.getItem('pixieed:pro:v1'));}catch{}
    document.documentElement.toggleAttribute('data-pixieed-pro',Boolean(id && cache?.id===id && cache.until>Date.now()));
    if(previous!==id){
      if(id)void proUntil().catch(()=>{});
      const panel=document.querySelector('.profile-utilities #pro');
      if(panel && login && window===window.top)mountPro(panel);
    }
  }
  previous=id;
}
void sync();
for(const type of ['storage','pageshow','pixieed:account-change'])window.addEventListener(type,sync);
login?.addEventListener('click',async()=>{
  login.disabled=true;
  try{
    const {openDrawAccount}=await import('./creation/draw-account.mjs?rev=20261213-auth-recovery-2');
    await openDrawAccount();
    sync();
  }catch{login.textContent='再試行する（接続を確認してください）';}
  finally{login.disabled=false;}
});

// Respect artwork, transparent overlays on images and user-selected swatches.
// Measure solid backgrounds only, batching layout reads before applying fixes.
const sheet=document.createElement('style');
sheet.textContent=`
:where(.px-my,.draw-live-dialog,.pxshare,#pro) :is(input,textarea,select,option){background-color:#172c37;color:#f3fafc;color-scheme:dark}
:is(.px-my,.draw-live-dialog,.pxshare,#pro) :is(input,textarea)::placeholder{color:#bcd0d9;opacity:1}
:is(.px-my,.draw-live-dialog,.pxshare,#pro) button:disabled{opacity:.8}
@media(forced-colors:none){
html body [data-px-ink=dark]{color:#000!important;-webkit-text-fill-color:currentColor!important}
html body [data-px-ink=light]{color:#fff!important;-webkit-text-fill-color:currentColor!important}
}`;
document.head.append(sheet);
const candidates='button,a,label,summary,input:not([type=color]),select,textarea,p,small,strong,h1,h2,h3,h4,li,td,th,span,[role=status],legend,output';
function rgb(value){
  return /^rgba?\(/.test(value)?value.match(/[\d.]+/g).map(Number):null;
}
function luminance(values){
  const [r,g,b]=values.map(v=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b;
}
function correction(el){
  if(el.closest('svg,canvas,[contenteditable], [class*="swatch"],[class*="palette"],[class*="pixel-grid"],[class*="thumbnail"],[aria-hidden=true]'))return;
  if(!el.matches('input,textarea,select')&&![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))return;
  if(!el.getClientRects().length)return;
  const fg=rgb(getComputedStyle(el).color);
  if(!fg||fg[3]===0)return;
  for(let node=el;node;node=node.parentElement){
    const style=getComputedStyle(node);
    if(style.backgroundImage!=='none')return;
    const bg=rgb(style.backgroundColor);
    if(!bg||bg[3]===0)continue;
    if(bg[3]<.95)return;
    const a=luminance(fg)+.05,b=luminance(bg)+.05;
    if(Math.max(a,b)/Math.min(a,b)<4.5)return b>.22913?'dark':'light';
    return;
  }
}
const roots=new Set();
function queue(root){
  if(!root.matches || roots.has(document.body) || roots.has(root))return;
  if(!roots.size)requestAnimationFrame(()=>{
    const nodes=new Set();
    for(const r of roots){
      if(!r.isConnected)continue;
      if(r.matches(candidates))nodes.add(r);
      r.querySelectorAll(candidates).forEach(el=>nodes.add(el));
    }
    roots.clear();
    const changes=[];
    for(const el of nodes){
      const ink=correction(el);
      if(ink && ink!==el.dataset.pxInk)changes.push([el,ink]);
    }
    for(const [el,ink] of changes)el.dataset.pxInk=ink;
  });
  roots.add(root);
}
queue(document.body);
new MutationObserver(records=>{
  for(const record of records){
    if(record.type==='attributes'){if(record.target.hidden || record.target.matches('dialog:not([open])'))continue;queue(record.target);}
    else for(const n of record.addedNodes)if(n.nodeType===1&&!n.matches('svg,path,canvas,img,style,script'))queue(n);
  }
}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','hidden','aria-pressed','aria-selected','data-theme']});
document.addEventListener('toggle',event=>queue(event.target),true);
let resizeTimer;
window.addEventListener('resize',()=>{
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(()=>queue(document.body),160);
});
