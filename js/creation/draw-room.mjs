import {supabaseConfig as config} from '../../data/site-config.js?rev=20261004-puzzle-share-1';
import {createGuestAuthAdapter} from '../social/guest-auth-adapter.mjs?rev=20261213-auth-recovery-2';
import {serializeAnimationPool,createAnimationFromSerialized} from './animation-core.mjs?rev=20261116-normal-release-2';

import * as core from './animation-core.mjs?rev=20261116-normal-release-2';

const equal=(a,b)=>a===b||JSON.stringify(a,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)===
  JSON.stringify(b,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const encode=b=>btoa(String.fromCharCode(...b));
function pack(a,state){
  const tiles={},pool=new Map(),previous=state?.encoded;
  for(const t of serializeAnimationPool(a,previous)){
    if(!pool.has(t.tileId))pool.set(t.tileId,previous?.get(t.tileId)??encode(t.bytes));
    tiles[JSON.stringify([t.frameId,t.layerId,t.x,t.y,t.width,t.height])]=pool.get(t.tileId);
  }
  if(state)state.encoded=pool;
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
function receive(now,merged,delta){
  if(!delta||delta.meta||!core.applySharedTileChanges)return unpack(merged);
  const changes=[];
  for(const key of [...delta.remove,...Object.keys(delta.tiles)]){
    const coords=JSON.parse(key);
    if(!Array.isArray(coords)||coords.length!==6||JSON.stringify(coords)!==key)throw Error('タイル位置が不正です');
    const [frameId,layerId,x,y,width,height]=coords;
    const value=merged.tiles[key];
    if(value!==undefined&&(typeof value!=='string'||value.length>1368))throw Error('タイルデータが不正です');
    changes.push({frameId,layerId,x,y,width,height,bytes:value===undefined?null:Uint8Array.from(atob(value),c=>c.charCodeAt(0))});
  }
  return core.applySharedTileChanges(now,changes);
}
function diff(a,b){
  if(a===b)return null;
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
    if(!session||session.user.is_anonymous||session.expires_at<Date.now()/1000+60)session=await auth.getSession();
    if(live&&session&&live.account!==session.user.id){stop();throw Error('アカウントが切り替わりました');}
    if(!session||session.user.is_anonymous)throw Error('マイページで登録・ログインしてください');
    const res=await fetch(config.url+'/rest/v1/rpc/'+(['discussion','post','remove'].includes(action)?'draw_discussion_v1':'draw_project_v2'),{method:'POST',signal:AbortSignal.timeout(15000),
      headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
      body:JSON.stringify({action,pid,payload,expected})});
    if(res.status===401)session=null;
    const data=await res.json();
    if(!res.ok)throw Error(({slow:'送信間隔を少し空けてください',stale:'更新が多いため競合しました。端末に保存して開き直してください',capacity:'空き枠がありません',denied:'参加権限がありません',size:'共有データの上限を超えました',registered:'登録済みアカウントが必要です'})[data.message]||'接続できません');
    return data;
  }
  function stop(){
    const s=live;live=null;badge.hidden=true;if(s&&dialog?.open)dialog.close();
    if(!s)return;
    if(!disposed)editor.leave(editor.same(s.binding)&&Boolean(s.out||s.local!==editor.read()));
    document.removeEventListener('visibilitychange',s.wake);
    clearInterval(s.tick);clearInterval(s.beat);clearTimeout(s.retry);s.socket?.close();
  }
  function listen(s){
    if(s!==live)return;
    const ws=s.socket=new WebSocket(config.url.replace('https:','wss:')+'/realtime/v1/websocket?apikey='+config.publishableKey+'&vsn=1.0.0');
    let ref=0;
    const send=(topic,event,payload)=>ws.send(JSON.stringify({topic,event,payload,ref:String(++ref)}));
    ws.onopen=()=>{
      if(live!==s||!session){ws.close();return;}
      send('realtime:'+s.topic,'phx_join',{config:{broadcast:{self:false,ack:false},presence:{enabled:false},postgres_changes:[]},access_token:session.access_token});
      s.beat=setInterval(()=>{if(ws.readyState===1)send('phoenix','heartbeat',{});},22000);
    };
    ws.onmessage=e=>{
      const m=JSON.parse(e.data);
      if(m.event==='phx_reply'&&m.topic==='realtime:'+s.topic&&m.payload?.status==='ok'){s.online=true;s.next=0;}
      if(m.event==='broadcast')s.next=0;
      if(m.event==='phx_error'||m.event==='phx_close'){s.online=false;s.next=0;}
    };
    ws.onclose=()=>{s.online=false;s.next=0;clearInterval(s.beat);if(live===s)s.retry=setTimeout(()=>listen(s),4000);};
  }
  function pending(s){return s.out||s.local!==editor.read();}
  async function tick(s){
    if(live!==s||s.busy||s.failed)return;
    if(!editor.same(s.binding)){stop();return;}
    if(!editor.ready()||Date.now()<s.backoff)return;
    const current=editor.read();
    if(s.account!==session?.user?.id&&session){stop();return;}
    if(!s.out&&current===s.local&&(document.hidden||Date.now()<s.next))return;
    s.busy=true;
    try{
      if(!s.out&&current!==s.local){
        const doc=pack(current,s),delta=diff(s.base,doc);
        if(delta)s.out={doc,delta:{...delta,op:crypto.randomUUID()},current};
        else {s.local=current;if(Date.now()<s.next)return;}
      }
      const out=s.out;
      if(out)badge.textContent='共有・送信中';
      // Set before awaiting so an in-flight broadcast always schedules catch-up.
      s.next=Date.now()+(s.online?12000:3200)+Math.random()*600;
      const r=await call(out?'push':'pull',s.id,out?.delta,s.rev);
      if(live!==s||!editor.same(s.binding))return;
      if(r.accepted){
        s.local=out.current;s.base=out.doc;s.out=null;s.rev=r.revision;
      }else if(r.revision!==s.rev){
        if(!editor.ready()){s.next=0;return;}
        const remote=r.delta?patch(s.base,r.delta):r.document;
        const now=editor.read(),mine=now===s.local?s.base:now===out?.current?out.doc:pack(now,s);
        const merged=now===s.local?remote:rebase(s.base,mine,remote);
        const changed=now===s.local&&r.delta?r.delta:diff(mine,merged);
        if(changed)editor.install(receive(now,merged,changed));
        s.base=remote;s.rev=r.revision;s.out=null;
        s.local=diff(remote,merged)?null:editor.read();
      }
      badge.textContent=editor.read()===s.local?'共有中 · '+s.rev:'共有・同期中';
    }catch(e){
      if(live!==s)return;
      if(/権限|競合|上限|不正|ログイン/.test(e.message)){s.failed=true;badge.textContent=e.message;}
      else{badge.textContent='共有・再接続中';s.next=0;s.backoff=Date.now()+2500;}
    }finally{s.busy=false;}
  }
  async function connect(id,created,projectTitle){
    if(live)throw Error('先に現在の共有を切断してください');
    const binding=editor.binding();
    const r=await call('pull',id);
    if(!editor.same(binding))throw Error('作品が切り替わりました');
    if(disposed||!editor.ready())throw Error('編集中の操作を完了してください');
    const a=unpack(r.document);
    if(!created&&!confirm('共有作品を開きますか？ 現在の作品に未保存の編集があれば、先に端末に保存します。'))return;
    const title=projectTitle||'共有プロジェクト';
    await editor.open(created?null:a,title,()=>Boolean(live&&(live.out||live.local!==editor.read())));
    if(disposed)return;
    const s=live={id,title,account:session.user.id,topic:r.topic,rev:r.revision,base:r.document,local:created||editor.read(),binding:editor.binding(),next:0,backoff:0};
    badge.hidden=false;badge.textContent='共有中 · '+s.rev;
    dialog.close();
    s.next=Date.now()+3500;
    s.wake=()=>{if(!document.hidden){s.next=0;void tick(s);}};
    document.addEventListener('visibilitychange',s.wake);
    s.tick=setInterval(()=>tick(s),140);
    try{listen(s);}catch{/* Periodic catch-up stays active. */}
  }
  function warn(e){if(live&&pending(live)){e.preventDefault();e.returnValue=true;}}
  function invalidateAccount(event){
    if(event.key && !['PiXiEED:legacy-owner-session:v1','sb-kyyiuakrqomzlikfaire-auth-token'].includes(event.key))return;
    if(!live)session=null;
    if(live){
      const current=live;
      auth.getSession().then(next=>{
        if(live!==current)return;
        session=next;
        if(current.account!==next?.user?.id)stop();
      }).catch(()=>{if(live===current){session=null;stop();}});
    }
  }
  window.addEventListener('storage',invalidateAccount);
  window.addEventListener('pixieed:account-change',invalidateAccount);
  window.addEventListener('beforeunload',warn);
  let working=false;
  function show(inProject=false,selected=null){
    if(working||disposed||dialog?.open)return;
    dialog?.remove();
    dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(94vw,490px);max-height:85dvh;overflow:auto;background:#18242e;color:white;border:1px solid #52606c;border-radius:16px;padding:20px;font:14px/1.6 sans-serif';
    dialog.innerHTML=`<style>.pxshare button,.pxshare input{padding:10px;margin:3px;border-radius:9px;border:1px solid #697885;color:white;background:#2d3d49;font:inherit;max-width:95%}.pxshare article{padding:12px 0;border-bottom:1px solid #475866;overflow-wrap:anywhere}.pxshare h2{margin:4px 0 16px;font-size:18px;overflow-wrap:anywhere}.pxshare button{cursor:pointer;padding:9px 12px;border-color:#435362}.pxshare button:hover{background:#38505b}.pxshare button:focus-visible,.pxshare textarea:focus-visible{outline:2px solid #77e7ce}.pxshare small{color:#b3c6ce}.pxshare p:empty{display:none}.pxshare .px-tabs:not([hidden]),.pxshare .px-compose{display:flex;gap:5px}.px-tabs{background:#101c24;padding:4px;border-radius:12px;margin-bottom:12px}.pxshare .px-tabs button{flex:1;border:0;margin:0;padding:9px 2px;background:transparent}.pxshare .px-tabs [aria-pressed=true],.pxshare .px-compose button,.pxshare-body>button:first-child{background:#137367;color:white}.px-feed{height:min(42dvh,360px);overflow:auto;overscroll-behavior:contain;padding:4px}.px-feed article{background:#243541;border:0;border-radius:12px;padding:10px 12px;margin:6px 9% 6px 0;white-space:pre-wrap}.px-feed article.px-mine{margin:6px 0 6px 9%;background:#164a48}.px-feed article button{float:right;font-size:12px;margin:0;padding:2px 5px;background:none;border:0;color:#cfdbdf}.px-feed article div{margin-top:6px}.px-compose{margin-top:10px}.px-compose textarea{min-width:0;flex:1;border-radius:10px;background:#101c24;border:1px solid #475866;color:white;padding:10px;font:16px sans-serif;resize:none}.pxshare-body article>button{margin-left:9px} .px-quota{display:flex;align-items:center;gap:15px;padding:15px;margin:12px 0 6px;background:#213a44;border:1px solid #37606b;border-radius:16px}.px-quota>div{display:grid;gap:5px;flex:1;min-width:0}.px-quota strong{font-size:17px}.px-quota progress{width:100%;height:7px;accent-color:#48dfbd}.pxshare .px-quota button{background:#78ebce;color:#10312d;font-size:26px;line-height:1;width:44px;height:44px;padding:0;border-radius:14px}.pxshare .px-plan{display:block;text-align:left;width:100%;max-width:100%;margin:9px 0;padding:14px}.pxshare .px-plan[aria-pressed=true]{background:#124941;border-color:#73e6c9}.px-plan strong{float:right}.px-plan small{display:block}.pxshare .px-pay{width:100%;max-width:100%;margin:14px 0 0;background:#76e5c7;color:#0c332d;font-weight:bold}.pxshare select{float:right;background:#243541;color:white;border:1px solid #658187;padding:8px;border-radius:9px}</style><section class="pxshare"><button style="float:right">閉じる</button><h2>共有キャンバス</h2><div class="px-tabs" hidden></div><p role="status"></p><div class="pxshare-body"></div></section>`;
    document.body.append(dialog);dialog.setAttribute('aria-label',inProject?'共有パネル':'共有キャンバス');dialog.showModal();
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
    const host=dialog;
    let page=0,refresh,activeTab='',draft='';
    function clearPanel(){
      page++;clearInterval(refresh);
      body.replaceChildren();activeTab='';
      host.querySelector('.px-tabs').hidden=true;
      host.querySelector('h2').textContent='共有キャンバス';
    }
    host.addEventListener('close',()=>{clearInterval(refresh);page++;});
    async function panel(name='コメント'){
      const s=live;
      if(!s)return list();
      const version=++page;
      clearInterval(refresh);
      const valid=()=>live===s&&host.open&&page===version;
      const info=await call('discussion',s.id);
      if(!valid())return;
      const tabs=host.querySelector('.px-tabs');
      tabs.hidden=false;tabs.replaceChildren();body.replaceChildren();
      activeTab=name;
      host.querySelector('h2').textContent=s.title||'共有プロジェクト';
      for(const label of ['コメント','参加者','設定']){
        const b=button(tabs,label,()=>panel(label));
        b.setAttribute('aria-pressed',String(label===name));
      }
      if(name==='参加者'){
        el(body,'small','メンバー '+info.members.length+'人');
        for(const m of info.members)el(body,'article',(m.mine?'あなた':'参加者')+' · '+m.label+(m.owner?'　オーナー':''));
        if(info.owner)button(body,'招待・ブロック管理',()=>manage({id:s.id,title:s.title}));
      }else if(name==='設定'){
        el(body,'article',badge.textContent);
        if(info.owner)button(body,'招待コード・参加権限・削除',()=>manage({id:s.id,title:s.title}));
        button(body,'共有キャンバス一覧',list);
        button(body,'切断して端末で編集',async()=>{
          if(pending(s)&&!confirm('未同期の変更は端末にのみ残ります。切断しますか？'))return;
          stop();host.close();
        });
      }else{
        const feed=el(body,'div','');feed.className='px-feed';feed.setAttribute('aria-label','作品のコメント');
        const compose=el(body,'div','');compose.className='px-compose';
        const input=el(compose,'textarea','');input.maxLength=500;input.rows=2;input.value=draft;
        input.placeholder='コメントを書く';input.setAttribute('aria-label','コメントを書く');
        input.oninput=()=>{draft=input.value;};
        let data=info.messages, request=0;
        const send=button(compose,'送信',async()=>{
          const value=input.value.trim();if(!value){input.focus();return;}
          input.disabled=true;
          try{
            const result=await call('post',s.id,{body:value});
            if(!valid())return;
            request++;draft=input.value='';data=result.messages;render(true);
          }finally{input.disabled=false;input.focus();}
        });
        input.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing)send.click();};
        function render(bottom=false){
          const pos=feed.scrollTop;
          feed.replaceChildren();
          if(!data.length)el(feed,'p','まだコメントはありません。制作の相談やメモを残せます。');
          if(data.length>=40)button(feed,'以前のコメント',async()=>{
            const older=await call('discussion',s.id,{},Number(data[0].id));
            if(!valid())return;
            if(!older.messages.length){feed.firstChild.remove();return;}
            const h=feed.scrollHeight;data=[...older.messages,...data];render();feed.scrollTop+=feed.scrollHeight-h;
          });
          for(const msg of data){
            const row=el(feed,'article','');row.className=msg.mine?'px-mine':'';
            el(row,'small',(msg.mine?'あなた':msg.name)+'　'+new Date(msg.time).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}));
            if(info.owner||msg.mine)button(row,'削除',async()=>{
              if(!confirm('このコメントを削除しますか？'))return;
              const result=await call('remove',s.id,{id:msg.id});
              if(valid()){request++;data=result.messages;render();}
            });
            el(row,'div',msg.body);
          }
          feed.scrollTop=bottom?feed.scrollHeight:pos;
        }
        render(true);
        refresh=setInterval(async()=>{
          if(!valid()){clearInterval(refresh);return;}
          if(working||document.hidden||data.length>40)return;
          const ticket=++request;
          try{
            const result=await call('discussion',s.id);
            if(!valid()||ticket!==request||working||equal(data,result.messages))return;
            data=result.messages;render(feed.scrollHeight-feed.clientHeight-feed.scrollTop<40);
          }catch(e){if(valid()){status.textContent=e.message;if(e.message.includes('権限')){feed.replaceChildren();clearInterval(refresh);}}}
        },5000);
      }
    }
    async function manage(p,action='info',target){
      const data=await call(action,p.id,{target});
      clearPanel();
      button(body,live?'共有パネルに戻る':'一覧へ',live?()=>panel('設定'):list);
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
        await call('delete',p.id);if(live?.id===p.id){stop();return;}await list();
      });
    }
    async function list(){
      let data;
      try{data=await call('list');}
      catch(e){
        if(!editor.account||!e.message.includes('ログイン'))throw e;
        clearPanel();el(body,'p','共有作品を開くにはログインしてください。');
        button(body,'マイページで登録・ログイン',async()=>{if(await editor.account()){session=null;await list();}});
        return;
      }
      clearPanel();
      if(live)button(body,'共有パネルを開く',()=>panel());
      const used=data.projects.filter(p=>p.owner).length;
      const card=el(body,'div','');card.className='px-quota';
      const meter=el(card,'div','');
      el(meter,'small','共有キャンバス　残り '+Math.max(0,data.slots-used)+' 枠');
      el(meter,'strong',used+' / '+data.slots+' 枠 使用中');
      const bar=el(meter,'progress','');bar.max=data.slots;bar.value=used;bar.setAttribute('aria-label','所有枠の使用状況');
      const plus=button(card,'＋',async()=>{
        clearPanel();host.querySelector('h2').textContent='共有枠を追加';
        button(body,'‹ 一覧へ',list);
        await purchases(body,button,el,list,session,data.slots);
      });
      plus.title='共有枠を追加';plus.setAttribute('aria-label',plus.title);
      el(body,'small','招待された作品は枠を使いません');
      if(used>=data.slots)el(body,'small','既存の作品は引き続き開けます。新規作成には空き枠が必要です。');
      el(body,'p','あなたの参加者ID　'+session.user.id.slice(0,8));
      if(live){
        el(body,'p',badge.textContent);
        button(body,'切断して端末で編集',async()=>{
          if(pending(live)&&!confirm('未同期の変更は端末にのみ残ります。切断しますか？'))return;
          stop();await list();
        });
      }else{
        if(used<data.slots)button(body,'今の作品を共有する',async()=>{
          if(!editor.ready())throw Error('操作を完了してください');
          const title=prompt('全レイヤー・全コマとパレットを共有します。作品名を入力してください','共同制作')?.trim();
          if(!title)return;
          const a=editor.read(),binding=editor.binding();
          const {id}=await call('create',null,{title,document:pack(a)});
          if(!editor.same(binding))throw Error('共有作品を一覧から開き直してください');
          await connect(id,a,title);
        });
        button(body,'コードで参加',async()=>{
          const code=prompt('招待コード')?.trim();if(!code)return;
          const {id}=await call('join',code);await connect(id,null,(await call('list')).projects.find(p=>p.id===id)?.title);
        });
      }
      for(const p of data.projects){
        const row=el(body,'article',p.title+(p.id===live?.id?' · 接続中':''));
        if(!live)button(row,'開く',()=>connect(p.id,null,p.title));
        if(p.owner)button(row,'招待・管理',()=>manage(p));
        else button(row,'退出',async()=>{
          if(!confirm('再参加には招待コードが必要です。退出しますか？'))return;
          await call('leave',p.id);if(live?.id===p.id)stop();await list();
        });
      }

    }
    run(inProject&&live?()=>panel():selected&&!live?async()=>{
      button(body,'‹ 一覧へ',list);
      el(body,'h3',selected.title);
      await connect(selected.id,null,selected.title);
      if(dialog.open)await list();
    }:list);
  }
  badge.title='共有パネルを開く';badge.setAttribute('aria-label','共有パネルを開く');badge.onclick=()=>show(true);
  return {show,async library(){
    const data=await call('list');
    return data.projects.map(p=>({...p,active:p.id===live?.id}));
  },connected:()=>Boolean(live),dispose(){disposed=true;window.removeEventListener('storage',invalidateAccount);window.removeEventListener('pixieed:account-change',invalidateAccount);stop();dialog?.remove();badge.remove();window.removeEventListener('beforeunload',warn);}};
}

async function purchases(body,button,el,list,session,slots){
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
  if(!enabled?.ready){el(body,'p','現在購入できません。時間をおいて再度お試しください。');return;}
  const currencyPicker=el(body,'select','');currencyPicker.setAttribute('aria-label','決済通貨');
  currencyPicker.add(new Option('日本円','jpy'));currencyPicker.add(new Option('USD','usd'));
  currencyPicker.value=navigator.language.startsWith('ja')?'jpy':'usd';
  el(body,'p','現在の所有枠　'+slots+' 枠');
  let count=1;
  const plans=[1,11].map(n=>{
    const b=button(body,'',()=>{count=n;update();});b.className='px-plan';
    const price=el(b,'strong','');el(b,'b',n===1?'＋ 1 枠':'＋ 11 枠');el(b,'small',n===1?'必要な分だけ追加':'10枠分の料金で1枠プレゼント');
    return {b,n,price};
  });
  const summary=el(body,'p','');
  el(body,'small','買い切り・自動更新なし。作品を削除すると枠は再利用できます。');
  const pay=button(body,'',async()=>{
      const currency=currencyPicker.value;
      const tab=window.open('about:blank','_blank');
      if(!tab)throw Error('決済画面を開けませんでした');
      try{
        const r=await request({count,currency});
        localStorage.setItem(key,r.order);tab.opener=null;tab.location.replace(r.url);
        body.replaceChildren();button(body,'‹ 一覧へ',list);
        await purchases(body,button,el,list,session,slots);
      }catch(e){tab.close();throw e;}
  });
  pay.className='px-pay';
  function update(){
    const amount=n=>currencyPicker.value==='jpy'?(n===1?'100円':'1,000円'):(n===1?'$1':'$10');
    for(const {b,n,price} of plans){b.setAttribute('aria-pressed',String(n===count));price.textContent=amount(n);}
    summary.textContent='購入後の所有枠　'+slots+' → '+(slots+count)+' 枠';
    pay.textContent=amount(count)+'　Stripeで決済へ →';
  }
  currencyPicker.onchange=update;update();
}
