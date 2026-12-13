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
  return {type:'color.adjust',scope:'cel',...s.active,settings:{brightness,contrast,saturation,paletteMode:'nearest'}};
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

export function openAssistant(draw,scope,isActive,external){
 const d=document.createElement('dialog');
 d.className='px-assist';
 d.innerHTML=`<style>
 dialog.px-assist{box-sizing:border-box;width:min(540px,96vw);height:min(620px,92dvh);max-width:none;max-height:none;color:#f4fbff;background:#13212a;border:1px solid #405760;border-radius:18px;padding:16px;font:14px/1.5 system-ui;color-scheme:dark;margin:auto}
 .px-assist[open]{display:flex;flex-direction:column;gap:10px}.px-assist::backdrop{background:#061118bb}
 .px-assist div{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.px-assist strong{font-size:18px;margin-right:auto}
 .px-assist section{overflow:auto;flex:1;min-height:56px;white-space:pre-wrap;overflow-wrap:anywhere}
 .px-assist p{background:#203743;padding:10px;border-radius:12px;margin:6px 0;color:white}
 .px-assist button,.px-assist textarea{box-sizing:border-box;border:1px solid #47616b;border-radius:10px;background:#203440;color:white;padding:9px;min-height:42px;font:inherit}
 .px-assist textarea{width:100%;resize:none;background:#0d1920;font-size:16px}
 .px-assist button{cursor:pointer}.px-assist button:disabled{opacity:.55}.px-assist button.primary{background:#89e3c9;color:#10372c;font-weight:bold;margin-left:auto}
 .px-assist canvas{display:block;margin:auto;image-rendering:pixelated;width:100%;height:170px;object-fit:contain;background:#374650}
 .px-assist small{color:#c0d6dd}.px-assist [hidden]{display:none!important}
 @media(max-height:500px){dialog.px-assist{height:98dvh;overflow:auto;padding:8px}.px-assist section{flex:none;max-height:40dvh}.px-assist textarea{height:48px}}
 </style><div><strong>PiXiEED AI</strong><button aria-label="閉じる">×</button></div>
 <section role="log"><b>やりたいことを選ぶか、文章で伝えてください。</b><p>まずは無料枠でお試しできます。AIは依頼文だけを受け取り、作品画像や過去の会話は見ません。</p><div><button>少し明るく</button><button>彩度を上げる</button><button>低彩度</button></div><div><small>依頼文の例</small><button class="example">中央に赤いハート</button><button class="example">右上に黄色い星</button><button class="example">青い丸を描く</button></div></section>
 <div><button hidden class="primary">プレビューを適用</button></div>
 <small role="status">色補正ボタンは端末内で処理します。</small>
 <textarea rows="2" maxlength="600" aria-label="AIへの依頼" placeholder="例：中央に赤いハートを描いて"></textarea>
 <small>無料枠は毎月回復します。作業の大きさに応じて消費量が変わり、残量をここに表示します。</small>
 <div><button>Proの利用枠を見る</button><button>自分のChatGPTを使う ↗</button><button class="primary">編集案を作る</button></div>`;
 const buttons=[...d.querySelectorAll('button:not(.example)')];
 const [close,light,vivid,gray,apply,back,other,send]=buttons;
 const examples=d.querySelectorAll('button.example');
 const input=d.querySelector('textarea'),log=d.querySelector('section'),status=d.querySelector('[role=status]');
 const controller=new AbortController();
 for(const example of examples)example.onclick=()=>{input.value=example.textContent.trim();input.focus();};
 const say=text=>{const p=document.createElement('p');p.textContent=text;log.append(p);log.scrollTop=log.scrollHeight;};
 const valid=()=>d.open&&isActive()&&!draw.isSharedCanvas()&&!draw.proTargetStatus()&&!controller.signal.aborted;
 const lock=value=>{for(const b of [light,vivid,gray,send,apply,...examples])b.disabled=value;};
 async function request(local){
  const prompt=input.value.trim();
  if(!local&&!prompt){input.focus();return;}
  lock(true);apply.hidden=true;apply.onclick=null;log.querySelector('canvas')?.remove();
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
    status.textContent='編集案を作成中…';
    const res=await fetch(config.url+'/functions/v1/draw-ai',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({prompt}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(43000)])});
    const data=await res.json();
    if(!res.ok){status.textContent=res.status===401?'無料AIを使うには、マイページでログインしてください。':res.status===403&&data.reason==='limit'?'今月の無料AI枠を使い切りました。明日の回復を待つか、Proの利用枠をご確認ください。':res.status===429&&data.reason==='cooldown'?'続けて送信するには4秒ほどお待ちください。':res.status===503?'AIに接続できません。色補正と外部ChatGPT連携は利用できます。':'AIの返答を取得できませんでした。';return;}
    const budget=data.tier==='pro'?100000000:20000000;
    const remaining=Math.max(0,Math.min(100,Math.round((data.remainingNanoUsd||0)/budget*100)));
    left='今月のAI枠 残り約'+remaining+'%';
    say('あなた　'+prompt);say(data.message);if(input.value.trim()===prompt)input.value='';
    commands=data.commands;
   }
   status.textContent=left;
   if(!commands.length)return;
   if(commands.length>32||!valid()||timeline!==draw.getTimeline())throw Error();
   const operation={type:'batch',operations:commands.map(c=>command(c,s))};
   const plan=await prepareDrawAgentPlan(timeline,s.active,operation,{});
   if(!plan.result.changed){status.textContent='現在のパレットでは変化がありません。 '+left;return;}
   const frame=composeAnimationFrameRgba(plan.animation,s.active.frameId);
   const canvas=document.createElement('canvas');canvas.width=s.width;canvas.height=s.height;
   canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(frame.rgba),s.width,s.height),0,0);
   log.append(canvas);log.scrollTop=log.scrollHeight;
   status.textContent='適用前 · '+layer.name+'（レイヤー全体） '+left;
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
 send.onclick=()=>request();close.onclick=()=>d.close();
 back.onclick=()=>{d.close();draw.openAccount();};other.onclick=()=>{d.close();external();};
 d.onclose=()=>{controller.abort();d.remove();};
 const reset=()=>d.close();
 window.addEventListener('pixieed:account-change',reset,{signal:controller.signal});
 window.addEventListener('storage',e=>{if(!e.key||/session|auth-token/.test(e.key))reset();},{signal:controller.signal});
 document.body.append(d);d.showModal();
 return d;
}