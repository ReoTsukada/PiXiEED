import { supabaseConfig as config } from '../../data/site-config.js?rev=20261004-puzzle-share-1';
import { createGuestAuthAdapter } from '../social/guest-auth-adapter.mjs';

export function openRoom(source, apply) {
  const dialog = document.createElement('dialog');
  dialog.style.cssText='width:min(94vw,640px);max-height:92dvh;padding:16px;background:#171923;color:white;border:1px solid #555;border-radius:16px;overflow:auto';
  dialog.innerHTML=`<style>
  .pxroom button,.pxroom input{background:#303443;color:white;border:1px solid #686c80;padding:9px;border-radius:8px;margin:3px;font:inherit}
  .pxroom button:disabled{opacity:.45}.pxroom button[aria-pressed=true]{outline:2px solid #42e4cb}
  .pxroom canvas{display:block;image-rendering:pixelated;touch-action:none;background:repeating-conic-gradient(#bbb 0 25%,#eee 0 50%) 0 0/20px 20px}
  </style><section class="pxroom"><button style="float:right" id="leave">退出</button><strong>共同編集 β</strong>
  <p id="intro">未ログイン時はゲスト登録します。取り込みには同じサイズと使用色の作品が必要です。今のコマの選択レイヤーとパレットを共有します。コードを知る人全員が2時間編集できます。参加時は共有レイヤーを開きます。作品への反映は「取り込む」で行います。</p>
  <input id="code" placeholder="招待コード" aria-label="招待コード" style="width:60%"><button id="copy" hidden>コピー</button>
  <div id="start"><button id="create">部屋を作る</button><button id="join">参加する</button></div>
  <p id="status" role="status"></p><div id="editor" hidden>
  <div id="port" style="height:42dvh;overflow:auto"><canvas></canvas></div>
  <button id="minus">−</button><button id="plus">＋</button><button id="move">移動</button><button id="erase">消しゴム</button>
  <div id="colors" style="display:flex;overflow:auto;padding:4px"></div>
  <button id="apply">取り込む</button><button id="save">PNG保存</button><button id="end" hidden>全員の編集を終了</button></div></section>`;
  document.body.append(dialog);
  dialog.showModal();
  const get=id=>dialog.querySelector('#'+id), canvas=dialog.querySelector('canvas'), ctx=canvas.getContext('2d');
  const status=msg=>get('status').textContent=msg;
  const auth=createGuestAuthAdapter();
  let rid, session, seed, pixels, seq=0, socket, timer, beat, reconnect, busy=false, wake=false, stopped=false, synced=false;
  let color=0, moving=false, zoom=1, last=null, active=null, sending=null, failures=0;
  const pending=new Map();
  const dirty=()=>sending || pending.size;
  function cleanup(){
    stopped=true;clearTimeout(timer);clearInterval(beat);clearTimeout(reconnect);socket?.close();
    window.removeEventListener('beforeunload',warn);
  }
  function warn(e){if(dirty()){e.preventDefault();e.returnValue=true;}}
  window.addEventListener('beforeunload',warn);
  dialog.oncancel=e=>{e.preventDefault();get('leave').click();};
  dialog.onkeydown=e=>e.stopPropagation();
  get('leave').onclick=()=>{
    if(dirty()&&!confirm('未送信の変更を破棄して退出しますか？'))return;
    cleanup();dialog.close();dialog.remove();
  };
  get('copy').onclick=async()=>{try{await navigator.clipboard.writeText(rid);status('招待コードをコピーしました');}catch{get('code').select();}};
  async function rpc(args){
    if(!session)session=await auth.getSession();
    const res=await fetch(config.url+'/rest/v1/rpc/draw_sync_v1',{method:'POST',
      headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
      body:JSON.stringify({rid,...args}),signal:AbortSignal.timeout(10000)});
    if(res.status===401){session=await auth.getSession()||session;throw Error('再認証中');}
    if(!res.ok){const err=await res.json();throw Error(({closed:'部屋が終了しています',limit:'作成上限に達しました','invalid patch':'編集上限に達しました'})[err.message]||'接続できません');}
    return res.json();
  }
  function listen(topic){
    if(stopped)return;
    const ws=socket=new WebSocket(config.url.replace('https:','wss:')+'/realtime/v1/websocket?apikey='+config.publishableKey+'&vsn=1.0.0');
    let ref=0;
    const send=(channel,event,payload)=>ws.send(JSON.stringify({topic:channel,event,payload,ref:String(++ref)}));
    ws.onopen=()=>{
      send('realtime:'+topic,'phx_join',{config:{broadcast:{self:false,ack:false},presence:{enabled:false},postgres_changes:[]},access_token:session.access_token});
      beat=setInterval(()=>{if(ws.readyState===1)send('phoenix','heartbeat',{});},22000);
    };
    ws.onmessage=e=>{
      const m=JSON.parse(e.data);
      if(m.event==='broadcast'||m.event==='phx_reply'&&m.ref==='1')schedule(40);
    };
    ws.onclose=()=>{clearInterval(beat);if(!stopped)reconnect=setTimeout(()=>listen(topic),3000);};
  }
  function paint(i,v){
    const x=i%seed.width,y=Math.floor(i/seed.width);
    ctx.clearRect(x,y,1,1);
    if(v>=0){ctx.fillStyle=seed.palette[v];ctx.fillRect(x,y,1,1);}
  }
  function schedule(ms){
    if(stopped)return;
    if(busy){wake=true;return;}
    clearTimeout(timer);timer=setTimeout(sync,ms);
  }
  async function sync(){
    busy=true;wake=false;
    try{
      if(!sending&&pending.size){
        const changes=[];
        for(const pair of pending){changes.push(pair);pending.delete(pair[0]);if(changes.length===512)break;}
        sending={operation:crypto.randomUUID(),changes};
      }
      const data=await rpc({cursor_seq:seq,...sending});
      if(stopped)return;
      const touched=new Set();
      for(const [n,id,patch] of data.events||[]){
        if(n!==seq+1)throw Error('同期順を確認中');
        for(const [i,v] of patch){pixels[i]=v;touched.add(i);}
        if(id===sending?.operation)sending=null;
        seq=n;
      }
      for(const i of touched)paint(i,pixels[i]);
      if(touched.size){
        for(const [i,v] of sending?.changes||[])paint(i,v);
        for(const [i,v] of pending)paint(i,v);
      }
      failures=0;synced=seq===data.rev&&!dirty();
      status((synced?'同期済み':'同期中')+' · '+seq+' / 6000 · '+seed.width+'×'+seed.height);
      if(!synced)wake=true;
    }catch(e){failures++;synced=false;status(e.message+' · 未確定の編集はこの画面に保持中');}
    finally{
      busy=false;get('apply').disabled=!synced;
      schedule(failures?Math.min(15000,1000*2**failures):wake?40:2500);
    }
  }
  function resize(){
    const port=get('port');
    canvas.style.width=Math.max(1,Math.floor(Math.min(port.clientWidth/seed.width,port.clientHeight/seed.height)*seed.width*zoom))+'px';
    canvas.style.height='auto';
  }
  get('plus').onclick=()=>{zoom=Math.min(32,zoom*2);resize();};
  get('minus').onclick=()=>{zoom=Math.max(1,zoom/2);resize();};
  function select(button,index){
    moving=index===null;
    if(!moving)color=index;
    canvas.style.touchAction=moving?'auto':'none';
    for(const b of dialog.querySelectorAll('[aria-pressed]'))b.setAttribute('aria-pressed','false');
    button.setAttribute('aria-pressed','true');
  }
  get('move').onclick=()=>select(get('move'),null);
  get('erase').onclick=()=>select(get('erase'),-1);
  function stroke(e){
    if(active!==e.pointerId||moving||stopped)return;
    const rect=canvas.getBoundingClientRect();
    const x=Math.floor((e.clientX-rect.left)*seed.width/rect.width),y=Math.floor((e.clientY-rect.top)*seed.height/rect.height);
    if(x<0||y<0||x>=seed.width||y>=seed.height){last=null;return;}
    const [a,b]=last||[x,y],steps=Math.max(1,Math.abs(x-a),Math.abs(y-b)),first=!pending.size;
    for(let k=last?1:0;k<=steps;k++){
      const i=Math.round(a+(x-a)*k/steps)+seed.width*Math.round(b+(y-b)*k/steps);
      pending.set(i,color);paint(i,color);
    }
    last=[x,y];synced=false;get('apply').disabled=true;
    if(first){status('同期中');schedule(60);}
  }
  canvas.onpointerdown=e=>{
    if(active!==null||moving)return;
    canvas.setPointerCapture(e.pointerId);active=e.pointerId;stroke(e);
  };
  canvas.onpointermove=stroke;
  canvas.onlostpointercapture=e=>{if(active===e.pointerId){active=null;last=null;}};
  get('save').onclick=()=>{const a=document.createElement('a');a.download='PiXiEED-collab.png';a.href=canvas.toDataURL();a.click();};
  get('apply').onclick=()=>{
    if(!synced||dirty()||!confirm('選択レイヤーを共同編集の内容で置き換えますか？'))return;
    if(apply({...seed,pixels:[...pixels]}))get('leave').click();
    else status('元のレイヤーが変更されたか、編集できません。PNG保存をご利用ください。');
  };
  get('end').onclick=async()=>{
    if(dirty()||!synced){status('同期完了後に終了できます');return;}
    if(!confirm('全員の部屋データを削除します。必要な作品は保存しましたか？'))return;
    try{await rpc({cursor_seq:seq,finish:true});get('leave').click();}catch{status('終了できませんでした');}
  };
  async function start(create){
    rid=create?crypto.randomUUID():get('code').value.trim().toLowerCase();
    if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(rid)){status('招待コードを確認してください');return;}
    get('start').hidden=true;status('接続中…');
    try{
      session=await auth.getSession()||await auth.ensureGuestSession();
      if(stopped)return;
      const data=await rpc({cursor_seq:-1,initial:create?source:null});
      if(stopped)return;
      seed=data.seed;
      const {width,height,palette,pixels:values}=seed;
      if(![width,height].every(n=>Number.isInteger(n)&&n>0&&n<=1028)||!Array.isArray(palette)||!palette.length||palette.length>4096||
        !palette.every(c=>typeof c==='string'&&/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c))||
        !Array.isArray(values)||values.length!==width*height||!values.every(v=>Number.isInteger(v)&&v>=-1&&v<palette.length))throw Error('共有データが不正です');
      pixels=values.slice();
      get('code').value=rid;get('code').readOnly=true;get('copy').hidden=false;
      get('intro').textContent='招待コード · '+new Date(data.expires).toLocaleTimeString()+' まで';
      get('editor').hidden=false;get('end').hidden=!data.owner;get('apply').disabled=true;
      canvas.width=width;canvas.height=height;resize();
      pixels.forEach((v,i)=>{if(v>=0)paint(i,v);});
      palette.forEach((c,i)=>{
        const b=document.createElement('button');b.title=c;b.setAttribute('aria-label',c);
        b.style.cssText='flex:0 0 32px;height:32px;background:'+c;
        b.onclick=()=>select(b,i);get('colors').append(b);if(!i)b.click();
      });
      schedule(0);
      try{listen(data.topic);}catch{/* Periodic catch-up remains active. */}
    }catch(e){get('start').hidden=false;status(e.message);}
  }
  get('create').onclick=()=>start(true);
  get('join').onclick=()=>start(false);
  return ()=>{cleanup();dialog.remove();};
}
