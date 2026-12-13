import {supabaseConfig as config} from '../data/site-config.js?rev=20261004-puzzle-share-1';
import {createGuestAuthAdapter} from './social/guest-auth-adapter.mjs?rev=20261213-my-page-ux-3';
const cacheKey='pixieed:pro:v1';
export function memberId(){
 try{for(const key of ['PiXiEED:legacy-owner-session:v1','sb-'+new URL(config.url).hostname.split('.')[0]+'-auth-token']){
 const s=JSON.parse(localStorage.getItem(key)||'null');if(s?.user_id||s?.user?.id)return s.user_id||s.user.id;
 }}catch{}return null;
}
async function session(){
 if(!memberId())throw Error('先にPiXiEEDにログインしてください。');
 const s=await createGuestAuthAdapter().getSession();
 if(!s||s.user.is_anonymous||s.user.id!==memberId())throw Error('再ログインしてください。');
 return s;
}
function remember(id,until){
 if(memberId()!==id)return;
 try{localStorage.setItem(cacheKey,JSON.stringify({id,until:Date.parse(until)||0,checked:Date.now()}));}catch{}
 document.documentElement.toggleAttribute('data-pixieed-pro',Date.parse(until)>Date.now());
}
async function billing(action,currency){
 const s=await session();
 const res=await fetch(config.url+'/functions/v1/pixieed-pro',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,currency}),signal:AbortSignal.timeout(28000)});
 const data=await res.json();
 if(!res.ok)throw Error(data.pending?'手続き中の通貨を選択してください。':'契約情報を確認できません。時間をおいて再確認してください。');
 remember(s.user.id,data.until);return data;
}
export async function proUntil(){
 if(!memberId())return 0;
 const s=await session();
 const r=await fetch(config.url+'/rest/v1/rpc/pixieed_pro_until',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw Error('会員情報を取得できませんでした。');
 const until=await r.json();
 if(memberId()!==s.user.id)return 0;
 if(!until){
  let old;try{old=JSON.parse(localStorage.getItem(cacheKey)||'null');}catch{}
  if(old?.id===s.user.id&&old.until>0)return Date.parse((await billing('status')).until)||0;
 }
 remember(s.user.id,until);return Date.parse(until)||0;
}
export function mountPro(root,{embedded=false}={}){
 root.innerHTML=`<style>
 #pro{border:1px solid #47877f;border-radius:16px;background:#122a30;color:#f3ffff;padding:16px;margin:14px 0;font:14px/1.65 system-ui}
 #pro summary{cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px}
 #pro strong{font-size:17px}#pro small{color:#9ce7cf}#pro button,#pro select{border:1px solid #609c93;color:white;background:#20424a;border-radius:10px;padding:10px 13px;margin:4px;font:inherit;cursor:pointer}
 #pro button.primary{background:#8ae8cf;color:#12312e;font-weight:bold}#pro a{color:#a6f2de}#pro button:disabled{opacity:.55}
 #pro .pro-lead{margin:12px 0;color:#d9e8e9}#pro .pro-sections{display:grid;gap:9px;margin:14px 0}
 #pro .pro-card{border:1px solid #355b60;border-radius:12px;padding:12px;background:#172e34}
 #pro .pro-card h3{font-size:14px;margin:0 0 4px;color:#a4eed9}#pro .pro-card p{margin:0;color:#e0ecec}
 #pro .pro-price{font-size:16px;font-weight:700;margin:12px 0 4px}#pro .pro-caption{font-size:12px;color:#c3d5d9;margin:0}
 #pro [role=status]{color:#e6f4f3;margin:10px 0;min-height:1.5em}
 #pro details.pro-faq{margin:12px 0;border-top:1px solid #355b60;padding-top:10px}
 #pro details.pro-faq summary{font-size:13px;color:#d6e6e7}
 </style><details><summary><strong>PiXiEED Pro</strong><small>プランと機能</small></summary>
 <p class="pro-lead">PiXiEEDの制作・共有機能を広げる月額プランです。</p>
 <div class="pro-sections">
  <section class="pro-card"><h3>共有キャンバス</h3><p>Proの基本枠と購入済み追加枠を使って、共同編集プロジェクトを管理します。</p></section>
  <section class="pro-card"><h3>制作を快適に</h3><p>通常広告の非表示、GPT専用レイヤー、範囲指定、AI編集の復元機能を利用できます。</p></section>
  <section class="pro-card"><h3>GPT連携について</h3><p>内蔵AIは提供開始後、月100回まで。日本時間の毎月1日に更新します。送信後の失敗も利用回数に含む場合があります。外部ChatGPT連携にはご自身のアカウントを使います。</p></section>
 </div>
 <p class="pro-price">月額500円 ／ US$4.99（税込）</p>
 <p class="pro-caption"><a style="color:#a4eed9" href="/pro/terms/" target="_blank" rel="noopener">特定商取引法に基づく表記・解約・返金条件</a></p>
 <p class="pro-caption">月ごとの自動更新です。決済・契約の管理はこの画面で行います。</p>
 <details class="pro-faq"><summary>解約した後の作品と共有枠</summary><p class="pro-caption">保存済みの作品は残ります。契約終了後はPro機能と利用上限が切り替わるため、共有枠の状態を確認してから解約してください。</p></details>
 <div role="status" aria-live="polite"></div><div data-actions></div></details>`;
 const details=root.querySelector('details'),status=root.querySelector('[role=status]'),actions=root.querySelector('[data-actions]'),label=root.querySelector('small');
 let busy=false;
 function button(name,fn,primary=false){
  const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=fn;if(primary)b.className='primary';actions.append(b);
 }
 async function refresh(action='status',currency){
  if(busy)return;
  const tab=embedded&&action==='checkout'?window.open('about:blank','_blank'):null;
  if(embedded&&action==='checkout'&&!tab){status.textContent='決済画面を開くにはポップアップを許可してください。';return;}
  if(tab)tab.opener=null;
  busy=true;actions.replaceChildren();status.textContent='確認中…';
  try{
   const s=await billing(action,currency);
   if(s.url&&new URL(s.url).origin==='https://checkout.stripe.com'){if(tab){tab.location.replace(s.url);status.textContent='決済後に契約状況を再確認してください。';}else location.assign(s.url);return;}
   tab?.close();
   const date=s.until?new Date(s.until).toLocaleString('ja-JP'):'';
   const price=c=>c==='jpy'?'月額500円':'月額 US$4.99';
   label.textContent=s.active?'Pro 会員 ✓':'プランを確認 ＋';
   if(s.managed){
    status.textContent=price(s.currency)+' ｜ '+(s.active?(s.ending?'利用期限 ':'次回更新 ')+date:'支払い状態を確認してください。');
    button(s.ending?'自動更新を再開':'次回の自動更新を停止',()=>{if(confirm(s.ending?price(s.currency)+'で自動更新を再開しますか？':'次回の更新を停止しますか？ 支払済み期間の終了後も作品は残ります。'))void refresh(s.ending?'resume':'cancel');});
   }else if(s.available){
    const select=document.createElement('select');select.setAttribute('aria-label','決済通貨');
    for(const c of ['jpy','usd'])select.add(new Option(price(c),c));
    select.value=s.currency||(navigator.language.startsWith('ja')?'jpy':'usd');select.disabled=!!s.pending;
    actions.append(select);
    status.textContent='初回は申込時にカード決済し、決済確認後に利用開始。毎月自動更新。次回更新前にここで解約できます。期間終了後も作品と買い切り枠は残り、上限以上の場合は新規作成が制限されます。';
    status.textContent+=" 途中解約の日割り返金は原則ありません。";
    button('Stripeで申込内容を確認',()=>refresh('checkout',select.value),true);
   }else status.textContent='月額500円 ／ US$4.99 ・ 販売準備中';
  }catch(e){tab?.close();status.textContent=e.message;}
  finally{busy=false;button('契約状況を再確認',()=>refresh());}
 }
 details.ontoggle=()=>{if(details.open)void refresh();};
 if(location.hash==='#pro'||new URLSearchParams(location.search).has('pro')){details.open=true;root.scrollIntoView();}
}
