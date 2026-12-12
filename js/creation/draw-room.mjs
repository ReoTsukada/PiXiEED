import {supabaseConfig as config} from '../../data/site-config.js?rev=20261004-puzzle-share-1';
import {createGuestAuthAdapter} from '../social/guest-auth-adapter.mjs';
import {serializeAnimationPool,createAnimationFromSerialized} from './animation-core.mjs?rev=20261116-normal-release-2';

const equal=(a,b)=>JSON.stringify(a,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)===
  JSON.stringify(b,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const encode=b=>btoa(String.fromCharCode(...b));
function pack(a){
  const tiles={},pool=new Map();
  for(const t of serializeAnimationPool(a)){
    if(t.bytes)pool.set(t.tileId,encode(t.bytes));
    tiles[JSON.stringify([t.frameId,t.layerId,t.x,t.y,t.width,t.height])]=pool.get(t.tileId);
  }
  const {drawRewardBonusColors,...meta}=a;
  return {meta,tiles};
}
function unpack(d){
  const rows=Object.entries(d.tiles).map(([key,value])=>{
    const [frameId,layerId,x,y,width,height]=JSON.parse(key);
    if(typeof value!=='string'||value.length>1368)throw Error('タイルデータが不正です');
    return {frameId,layerId,x,y,width,height,bytes:Uint8Array.from(atob(value),c=>c.charCodeAt(0))};
  });
  const {drawRewardBonusColors,...meta}=d.meta;
  return createAnimationFromSerialized(meta,rows);
}
function diff(a,b){
  const tiles={},remove=[];
  for(const k of Object.keys(a.tiles))if(!(k in b.tiles))remove.push(k);
  for(const [k,v] of Object.entries(b.tiles))if(v!==a.tiles[k])tiles[k]=v;
  const meta=equal(a.meta,b.meta)?null:b.meta;
  return meta||remove.length||Object.keys(tiles).length?{...(meta?{meta}:{}),tiles,remove}:null;
}
function patch(a,d){
  const tiles={...a.tiles,...d.tiles};
  for(const k of d.remove)delete tiles[k];
  return {meta:d.meta||a.meta,tiles};
}
function conflict(){throw Error('構造変更が競合しました。端末に保存し、共有作品を開き直してください');}
function mergeValue(a,b,c){
  if(equal(a,b))return c;
  if(equal(a,c)||equal(b,c))return b;
  if([a,b,c].every(Array.isArray)&&a.length===b.length&&b.length===c.length){
    return a.map((v,i)=>mergeValue(v,b[i],c[i]));
  }
  if([a,b,c].every(v=>v&&typeof v==='object'&&!Array.isArray(v))){
    if(a.id&&(a.id!==b.id||a.id!==c.id))conflict();
    return Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b),...Object.keys(c)])].map(k=>[k,mergeValue(a[k],b[k],c[k])]));
  }
  conflict();
}
// Rebase only locally changed bytes. A concurrent stroke in the same tile survives.
function rebase(a,b,c){
  const change=diff(a,b);
  if(!change)return c;
  if(equal(b.meta,c.meta)&&!diff(b,c))return c;
  if([b,c].some(v=>v.meta.width!==a.meta.width||v.meta.height!==a.meta.height))conflict();
  const meta=mergeValue(a.meta,b.meta,c.meta),tiles={...c.tiles};
  for(const k of [...change.remove,...Object.keys(change.tiles)]){
    const [f,l,,,w,h]=JSON.parse(k);
    if(!meta.frames.some(v=>v.id===f)||!meta.layers.some(v=>v.id===l)){
      if(c.tiles[k]!==a.tiles[k]||b.tiles[k])conflict();
      delete tiles[k];continue;
    }
    const bytes=d=>d.tiles[k]?atob(d.tiles[k]):'\0'.repeat(w*h);
    const old=bytes(a),mine=bytes(b),theirs=bytes(c);
    const result=Uint8Array.from(mine,(v,i)=>(old[i]===v?theirs[i]:v).charCodeAt(0));
    if(result.some(Boolean))tiles[k]=encode(result);else delete tiles[k];
  }
  return {meta,tiles};
}

export function projects(editor){
  const auth=createGuestAuthAdapter();
  let session,live,dialog,disposed=false;
  const badge=document.createElement('button');
  badge.style.cssText='position:fixed;top:55px;right:10px;z-index:95;border:0;border-radius:15px;padding:6px 11px;background:#164e44;color:white;font:12px sans-serif;max-width:55vw';
  badge.hidden=true;document.body.append(badge);
  async function call(action,pid,payload={},expected=0){
    if(!session||session.expires_at<Date.now()/1000+60)session=await auth.getSession();
    if(live&&session&&live.account!==session.user.id){stop();throw Error('アカウントが切り替わりました');}
    if(!session||session.user.is_anonymous)throw Error('マイページで登録・ログインしてください');
    const res=await fetch(config.url+'/rest/v1/rpc/draw_project_v2',{method:'POST',signal:AbortSignal.timeout(15000),
      headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
      body:JSON.stringify({action,pid,payload,expected})});
    if(res.status===401)session=null;
    const data=await res.json();
    if(!res.ok)throw Error(({stale:'更新が多いため競合しました。端末に保存して開き直してください',capacity:'空き枠がありません',denied:'参加権限がありません',size:'共有データの上限を超えました',registered:'登録済みアカウントが必要です'})[data.message]||'接続できません');
    return data;
  }
  function stop(){
    const s=live;live=null;badge.hidden=true;
    if(!s)return;
    clearInterval(s.tick);clearInterval(s.beat);clearTimeout(s.retry);s.socket?.close();
  }
  function listen(s){
    if(s!==live)return;
    const ws=s.socket=new WebSocket(config.url.replace('https:','wss:')+'/realtime/v1/websocket?apikey='+config.publishableKey+'&vsn=1.0.0');
    let ref=0;
    const send=(topic,event,payload)=>ws.send(JSON.stringify({topic,event,payload,ref:String(++ref)}));
    ws.onopen=()=>{
      send('realtime:'+s.topic,'phx_join',{config:{broadcast:{self:false,ack:false},presence:{enabled:false},postgres_changes:[]},access_token:session.access_token});
      s.beat=setInterval(()=>{if(ws.readyState===1)send('phoenix','heartbeat',{});},22000);
    };
    ws.onmessage=e=>{if(JSON.parse(e.data).event==='broadcast')s.next=0;};
    ws.onclose=()=>{clearInterval(s.beat);if(live===s)s.retry=setTimeout(()=>listen(s),4000);};
  }
  function pending(s){return s.busy||s.out||s.local!==editor.read();}
  async function tick(s){
    if(live!==s||s.busy||s.failed)return;
    if(!editor.same(s.binding)){stop();return;}
    if(!editor.ready()||Date.now()<s.backoff)return;
    const current=editor.read();
    if(s.account!==session?.user?.id&&session){stop();return;}
    if(!s.out&&current===s.local&&Date.now()<s.next)return;
    s.busy=true;
    try{
      if(!s.out&&current!==s.local){
        const doc=pack(current),delta=diff(s.base,doc);
        if(delta)s.out={doc,delta:{...delta,op:crypto.randomUUID()},current};
        else s.local=current;
      }
      const out=s.out;
      if(out)badge.textContent='共有・送信中';
      s.next=Date.now()+3500;
      const r=await call(out?'push':'pull',s.id,out?.delta,s.rev);
      if(live!==s||!editor.same(s.binding))return;
      if(r.accepted){
        s.local=out.current;s.base=out.doc;s.out=null;s.rev=r.revision;s.next=0;
      }else if(r.revision!==s.rev){
        if(!editor.ready()){s.next=0;return;}
        const remote=r.delta?patch(s.base,r.delta):r.document;
        const now=editor.read(),mine=now===s.local?s.base:pack(now);
        const merged=now===s.local?remote:rebase(s.base,mine,remote);
        if(diff(mine,merged)===null){
          s.base=remote;s.rev=r.revision;s.out=null;s.local=diff(remote,merged)?null:now;return;
        }
        const animation=unpack(merged);
        editor.install(animation);
        s.base=remote;s.rev=r.revision;s.out=null;
        s.local=diff(remote,merged)?null:editor.read();
      }
      badge.textContent=editor.read()===s.local?'共有中 · '+s.rev:'共有・同期中';
    }catch(e){
      if(live!==s)return;
      if(/権限|競合|上限|不正|ログイン/.test(e.message)){s.failed=true;badge.textContent=e.message;}
      else{badge.textContent='共有・再接続中';s.backoff=Date.now()+2500;}
    }finally{s.busy=false;}
  }
  async function connect(id,created){
    if(live)throw Error('先に現在の共有を切断してください');
    const binding=editor.binding();
    const r=await call('pull',id);
    if(!editor.same(binding))throw Error('作品が切り替わりました');
    if(disposed||!editor.ready())throw Error('編集中の操作を完了してください');
    const a=unpack(r.document);
    if(!created){
      if(!confirm('今の作品を端末に保存し、共有プロジェクトを開きますか？'))return;
      await editor.open(a);
    }
    if(disposed)return;
    const s=live={id,account:session.user.id,topic:r.topic,rev:r.revision,base:r.document,local:created||editor.read(),binding:editor.binding(),next:0,backoff:0};
    badge.hidden=false;badge.textContent='共有中 · '+s.rev;
    dialog.close();
    s.tick=setInterval(()=>tick(s),140);
    try{listen(s);}catch{/* Periodic catch-up stays active. */}
  }
  function warn(e){if(live&&pending(live)){e.preventDefault();e.returnValue=true;}}
  window.addEventListener('beforeunload',warn);
  let working=false;
  function show(){
    if(working||disposed||dialog?.open)return;
    dialog?.remove();
    dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(94vw,490px);max-height:85dvh;overflow:auto;background:#18242e;color:white;border:1px solid #52606c;border-radius:16px;padding:20px;font:14px/1.6 sans-serif';
    dialog.innerHTML=`<style>.pxshare button,.pxshare input{padding:10px;margin:3px;border-radius:9px;border:1px solid #697885;color:white;background:#2d3d49;font:inherit;max-width:95%}.pxshare article{padding:12px 0;border-bottom:1px solid #475866;overflow-wrap:anywhere}.pxshare button:first-of-type{background:#16675f}</style><section class="pxshare"><button style="float:right">閉じる</button><h2>共有プロジェクト</h2><p role="status"></p><div class="pxshare-body"></div></section>`;
    document.body.append(dialog);dialog.showModal();
    dialog.onkeydown=e=>e.stopPropagation();
    dialog.oncancel=e=>{if(working)e.preventDefault();};
    dialog.querySelector('button').onclick=()=>{if(!working)dialog.close();};
    const body=dialog.querySelector('.pxshare-body'),status=dialog.querySelector('p');
    async function run(fn){
      if(working)return;
      working=true;status.textContent='処理中…';
      try{await fn();status.textContent='';}catch(e){status.textContent=e.message;}finally{working=false;}
    }
    function el(parent,tag,label){
      const node=document.createElement(tag);node.textContent=label;parent.append(node);return node;
    }
    function button(parent,label,fn){const b=el(parent,'button',label);b.onclick=()=>run(fn);return b;}
    async function manage(p,action='info',target){
      const data=await call(action,p.id,{target});
      body.replaceChildren();
      button(body,'一覧へ',list);
      el(body,'h3',p.title);
      el(body,'p','コードを知る登録ユーザーは全レイヤーを編集できます。ブロックするとコードも変わります。');
      const code=el(body,'input','');code.value=data.invite;code.readOnly=true;
      button(body,'招待コードをコピー',async()=>{code.select();await navigator.clipboard.writeText(code.value);});
      button(body,'コードを更新',()=>manage(p,'rotate'));
      for(const m of data.members){
        const row=el(body,'article','参加者 '+m.id.slice(0,8)+' ');
        button(row,m.blocked?'解除':'ブロック',()=>manage(p,m.blocked?'allow':'block',m.id));
      }
      button(body,'共有作品を削除',async()=>{
        if(!confirm('参加者全員が開けなくなります。共有作品を削除して枠を空けますか？'))return;
        await call('delete',p.id);if(live?.id===p.id)stop();await list();
      });
    }
    async function list(){
      const data=await call('list');
      body.replaceChildren();
      el(body,'p','所有 '+data.projects.filter(p=>p.owner).length+' / '+data.slots+' 枠　参加は枠を使いません');
      el(body,'p','あなたの参加者ID　'+session.user.id.slice(0,8));
      if(live){
        el(body,'p',badge.textContent);
        button(body,'切断して端末で編集',async()=>{
          if(pending(live)&&!confirm('未同期の変更は端末にのみ残ります。切断しますか？'))return;
          stop();await list();
        });
      }else{
        button(body,'今の作品を共有する',async()=>{
          if(!editor.ready())throw Error('操作を完了してください');
          const title=prompt('全レイヤー・全コマとパレットを共有します。作品名を入力してください','共同制作')?.trim();
          if(!title)return;
          const a=editor.read(),binding=editor.binding();
          const {id}=await call('create',null,{title,document:pack(a)});
          if(!editor.same(binding))throw Error('共有作品を一覧から開き直してください');
          await connect(id,a);
        });
        button(body,'コードで参加',async()=>{
          const code=prompt('招待コード')?.trim();if(!code)return;
          const {id}=await call('join',code);await connect(id);
        });
      }
      for(const p of data.projects){
        const row=el(body,'article',p.title+(p.id===live?.id?' · 接続中':''));
        if(!live)button(row,'開く',()=>connect(p.id));
        if(p.owner)button(row,'招待・管理',()=>manage(p));
        else button(row,'退出',async()=>{
          if(!confirm('再参加には招待コードが必要です。退出しますか？'))return;
          await call('leave',p.id);if(live?.id===p.id)stop();await list();
        });
      }
      await purchases(body,button,el,list,session);
    }
    run(list);
  }
  badge.onclick=show;
  return {show,dispose(){disposed=true;stop();dialog?.remove();badge.remove();window.removeEventListener('beforeunload',warn);}};
}

async function purchases(body,button,el,list,session){
  const key='draw-order:'+session.user.id;
  async function request(data){
    const r=await fetch(config.url+'/functions/v1/draw-slots',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(12000)});
    if(!r.ok)throw Error('決済を確認できませんでした');
    return r.json();
  }
  const order=localStorage.getItem(key);
  if(order)button(body,'購入結果を確認',async()=>{
    const r=await request({order});
    if(!r.paid)throw Error('決済が完了していません');
    localStorage.removeItem(key);await list();
  });
  const enabled=await request({check:true}).catch(()=>null);
  if(!enabled?.ready)return;
  el(body,'p','追加枠は買い切りです。削除後も再利用できます。');
  for(const [currency,prices] of [['jpy',['100円','1,000円']],['usd',['$1','$10']]]){
    for(const count of [1,11])button(body,count+'枠 '+prices[count===1?0:1],async()=>{
      const tab=window.open('about:blank','_blank');
      if(!tab)throw Error('決済画面を開けませんでした');
      try{
        const r=await request({count,currency});
        localStorage.setItem(key,r.order);tab.opener=null;tab.location.replace(r.url);await list();
      }catch(e){tab.close();throw e;}
    });
  }
}
