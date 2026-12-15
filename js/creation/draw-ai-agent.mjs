import { describeDrawAi, inspectDrawAi, inspectDrawAiObjects, drawAiPreview, drawAiDifference, applyDrawAiEdits, inspectDrawAiQuality, hasNativeDrawChange, isPlainRedRoseRequest, drawRedRose } from './draw-ai-tools.mjs?rev=20261215-pixel-skills-1';

const memoryFields=['goal','style','palette','character','preferences','plan'];
const cleanMemory=value=>Object.fromEntries(memoryFields.map(k=>[k,typeof value?.[k]==='string'?value[k].slice(0,500):'']));
const waitForPaint=()=>new Promise(resolve=>setTimeout(resolve,0));
const abortCheck=signal=>{if(signal?.aborted)throw new DOMException('Cancelled','AbortError');};
const safeMessage=value=>typeof value==='string'?value.slice(0,1200):'';
// Only guard explicit editing requests. Questions and discussion can finish without edits.
export function isDrawAiEditRequest(prompt,history=[]) {
  const text=String(prompt).trim();
  if(/^(?:お願いします|お願い|やって(?:ください)?|はい|please|go ahead)[。！!\s]*$/iu.test(text)){
    const previous=[...history].reverse().find(m=>m.role==='user');
    return previous?isDrawAiEditRequest(previous.content,[]):false;
  }
  if(/[?？]$|(?:ですか|ますか|でしょうか)[。！!\s]*$/u.test(text))return false;
  return /(?:描いて|書いて|塗って|作って|制作して|生成して|変更して|修正して|直して|移動して|消して|消去して|削除して|追加して|反転して|回転して|色を変えて|青くして|赤くして|立体的にして|かわいくして|歩かせて|完成させて)|\b(?:draw|paint|create|generate|recolou?r|move|delete|erase|rotate|flip|make)\b/iu.test(text);
}
const cacheKey=(user,binding)=>'pixieed:draw-ai:v1:'+JSON.stringify([user,binding.projectId,binding.openEpoch]);
export async function readDrawAiResponse(response,onStatus=()=>{}) {
  if(!response.headers.get('content-type')?.includes('text/event-stream'))return {status:response.status,body:await response.json().catch(()=>({}))};
  const reader=response.body?.getReader();if(!reader)throw new Error('AI応答を読み取れませんでした。');
  const decoder=new TextDecoder();let buffer='',result=null;
  while(true){
    const {done,value}=await reader.read();buffer+=decoder.decode(value,{stream:!done});
    if(buffer.length>2_000_000)throw new Error('AI応答が大きすぎます。');
    buffer=buffer.replace(/\r\n/g,'\n');let end;
    while((end=buffer.indexOf('\n\n'))>=0){
      const block=buffer.slice(0,end);buffer=buffer.slice(end+2);
      const event=block.split('\n').find(l=>l.startsWith('event:'))?.slice(6).trim();
      const line=block.split('\n').find(l=>l.startsWith('data:'));if(!line)continue;
      const data=JSON.parse(line.slice(5));
      if(event==='progress')onStatus(data.phase==='tool'?'編集手順を受信しています…':'AIが制作方針を考えています…');
      if(event==='result')result=data;
    }
    if(done)break;
  }
  if(!result||typeof result.status!=='number')throw new Error('AI応答が途中で終了しました。変更は適用していません。');
  return result;
}
export function readDrawAiMemory(user,binding) {
  try {
    const value=JSON.parse(sessionStorage.getItem(cacheKey(user,binding))||'{}');
    return {history:Array.isArray(value.history)?value.history.filter(m=>['user','assistant'].includes(m.role)&&typeof m.content==='string').slice(-24).map(m=>({role:m.role,content:m.content.slice(0,1200)})):[],memory:cleanMemory(value.memory)};
  } catch {return {history:[],memory:cleanMemory(null)};}
}
export function writeDrawAiMemory(user,binding,history,memory) {
  try {sessionStorage.setItem(cacheKey(user,binding),JSON.stringify({history:history.slice(-24).map(m=>({role:m.role,content:safeMessage(m.content)})),memory:cleanMemory(memory)}));}catch{}
}
export async function runDrawAiAgent({draw,config,token,prompt,history=[],memory={},signal,isAuthorized,onStatus=()=>{},confirmAction=message=>window.confirm(message),fetcher=fetch,preview=drawAiPreview,onMetrics=()=>{}}) {
  const session=draw.beginAiSession({isAuthorized});
  let continuation=null,observations=null,failures=0,staged=false,visualEdit=false,lastSignature='',lastPreview=null,quota=null;
  let reviewing=false,reviews=0,pendingMessage='',pendingMemory=null,rejectedSnapshot=null,rejectedImage=null,rejectedIssues=[];
  const needsEdit=isDrawAiEditRequest(prompt,history);
  const previousUser=[...history].reverse().find(m=>m.role==='user')?.content||'';
  const drawingRequest=/(?:描いて|書いて|塗って|draw\b|paint\b)/iu.test(
    /^(?:お願いします|お願い|はい)[。！!\s]*$/u.test(prompt.trim())?previousUser:prompt);
  const overall=AbortSignal.any([signal,AbortSignal.timeout(360000)].filter(Boolean));
  const check=()=>{abortCheck(overall);if(!isAuthorized())throw new Error('作品の状態が変わりました。');};
  const commit=()=>{
    check();
    const confirmed=!session.requiresConfirmation||confirmAction('この変更は作品全体や描画内容に影響します。適用しますか？');
    if(!confirmed)return null;
    return session.commit(confirmed);
  };
  try {
    check();
    const initial=session.snapshot();
    const previous=[...history].reverse().find(m=>m.role==='user')?.content;
    const roseRequest=isPlainRedRoseRequest(prompt)?prompt:
      /^(?:お願いします|お願い|はい)[。！!\s]*$/u.test(prompt.trim())?previous:null;
    if(roseRequest&&isPlainRedRoseRequest(roseRequest)&&await drawRedRose(session,overall)){
      const result=commit();
      return {message:result?.changed?'赤い薔薇を描画しました。Undoで戻せます。':'変更を適用しませんでした。',memory,quota:null};
    }
    // Only unambiguous, explicit commands bypass a paid model request.
    const clear=/^(?:現在の|選択中の)?(?:描画)?レイヤー(?:を|の描画を)(?:すべて|全部)?(?:クリア|消去|削除)(?:して|してください)?[。！!]?$/u.test(prompt.trim());
    if(clear&&!initial.mask) {
      await session.stage([{type:'cel.clear',frameId:'$active',layerId:'$active'}],overall);
        const result=commit();
        return {message:result?(result.changed?'現在のレイヤーをクリアしました。Undoで戻せます。':'変更はありませんでした。'):'変更を適用しませんでした。',memory,quota:null};
    }
    for(let step=0;step<12;step++){
      check();onStatus(step===0?'キャンバスを確認しています…':'結果を確認しています…');
      await waitForPaint();check();
      const snap=session.snapshot(),editor=describeDrawAi(snap);
      if(!lastPreview||lastPreview.animation!==snap.animation||lastPreview.frame!==snap.active.frameId||lastPreview.layer!==snap.active.layerId){
        const visible=snap.animation.layers.filter(l=>l.visible&&l.role!=='normal'&&l.role!=='music'&&(l.opacity??1)>0);
        const composite=snap.animation.width*snap.animation.height*Math.max(1,visible.length)<=32_000_000;
        const images=composite?[preview(snap,false,512)]:[];
        if(!composite||visible.length!==1||visible[0].id!==snap.active.layerId)images.push(preview(snap,true,512));
        lastPreview={animation:snap.animation,frame:snap.active.frameId,layer:snap.active.layerId,images,composite};
      }
      editor.preview={composite:lastPreview.composite,activeLayer:!lastPreview.composite||lastPreview.images.length>1};
      check();onStatus(staged?'編集結果を検証しています…':'AIが制作方針を考えています…');
      const res=await fetcher(config.url+'/functions/v1/draw-ai-agent',{method:'POST',
        headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({prompt,history:history.slice(-24),memory:cleanMemory(memory),editor,observations,images:reviewing&&rejectedImage?[lastPreview.images[0],rejectedImage]:lastPreview.images,continuation,failures,review:reviewing}),
        signal:AbortSignal.any([overall,AbortSignal.timeout(105000)])});
      const envelope=await readDrawAiResponse(res,onStatus),data=envelope.body||{};
      // Session-only counters contain no prompt, image or account data.
      onMetrics({step,review:reviewing,skills:Array.isArray(data.skills)?data.skills:[],nanoUsd:Number.isSafeInteger(data.actual)?data.actual:null,effort:data.effort??null,reviewAccepted:data.tool==='review_result'?data.args?.accepted:null});
      if(envelope.status<200||envelope.status>=300){
        const message=data.reason==='limit'?'AI利用枠を使い切りました。':data.reason==='cooldown'?'少し待ってから送信してください。':
          envelope.status===401?'マイページでログインしてください。':data.reason==='continuation'?'AIの継続期限が切れました。':'AIに接続できませんでした。変更は適用していません。';
        throw new Error(message);
      }
      continuation=data.continuation;
      quota={tier:data.tier,remaining:data.remaining,budget:data.budget,resetAt:data.resetAt};
      if(reviewing&&data.tool==='review_result'){
        reviewing=false;
        if(data.args?.accepted===true){
          const quality=inspectDrawAiQuality(initial,session.snapshot());
          if(quality.comparable&&quality.outsideSelection>0)throw new Error('選択範囲外の変更を拒否しました。');
          const applied=commit();
          return {message:applied?(applied.changed?pendingMessage+' Undoで戻せます。':'描画内容に変更はありませんでした。'):'変更を適用しませんでした。',memory:pendingMemory||memory,quota};
        }
        if(reviews>=2||!continuation)throw new Error('品質確認で改善を確認できなかったため、変更は適用していません。');
        rejectedSnapshot=session.snapshot();rejectedImage=lastPreview.images[0];
        rejectedIssues=Array.isArray(data.args?.issues)?data.args.issues.slice(0,4).map(s=>safeMessage(s).slice(0,300)):[];
        observations={reviewIssues:Array.isArray(data.args?.issues)?data.args.issues.slice(0,4).map(s=>safeMessage(s).slice(0,300)):[],quality:inspectDrawAiQuality(initial,session.snapshot())};
        failures++;continue;
      }
      if(reviewing&&data.retry){failures++;if(!continuation||failures>2)throw new Error('品質確認を完了できませんでした。');continue;}
      if(reviewing)throw new Error('品質確認の応答が不正です。');
      if(data.retry){failures++;observations={error:'前回の出力が未完了でした。短いツール呼び出しに分割してください。'};if(!continuation||failures>2)break;continue;}
      if(data.tool==='inspect_region'){
        try{observations={inspection:inspectDrawAi(snap,data.args)};failures=0;}
        catch(e){failures++;observations={error:String(e.message).slice(0,300)};}
      }else if(data.tool==='inspect_quality'){
        observations={quality:inspectDrawAiQuality(initial,snap)};failures=0;
      }else if(data.tool==='inspect_objects'){
        try{observations={objects:inspectDrawAiObjects(snap,data.args)};failures=0;}
        catch(e){failures++;observations={error:String(e.message).slice(0,300)};}
      }else if(data.tool==='apply_edits'){
        const signature=JSON.stringify(data.args);
        if(signature===lastSignature){failures++;observations={error:'同じ編集の繰り返しを拒否しました。結果を確認してください。'};}
        else{
          lastSignature=signature;onStatus('編集を一時状態に適用しています…');
          try{
            const results=await applyDrawAiEdits(session,data.args?.edits,overall);
            const after=session.snapshot();staged=staged||after.animation!==initial.animation||after.active.frameId!==initial.active.frameId||after.active.layerId!==initial.active.layerId;
            const difference=drawAiDifference(snap,after);
            visualEdit=visualEdit||difference.activePixelDifference>0||hasNativeDrawChange(snap,after);
            observations={results,difference};failures=0;
          }catch(e){
            check();const after=session.snapshot();staged=after.animation!==initial.animation||after.active.frameId!==initial.active.frameId||after.active.layerId!==initial.active.layerId;
            failures++;observations={error:String(e.message).slice(0,300),difference:drawAiDifference(snap,after),note:'一部が一時状態に反映されている可能性があります。'};
          }
        }
      }else if(data.tool==='editor_action'){
        if(staged||!['undo','redo','save'].includes(data.args?.action))throw new Error('編集中の操作は先に確定してください。');
        const action=data.args.action,labels={undo:'元に戻す',redo:'やり直す',save:'このブラウザーに保存する'};
        if(!confirmAction(labels[action]+'操作を実行しますか？'))return {message:'操作を取り消しました。',memory,quota};
        check();session.close();
        const current=draw.getAgentState({includePixels:false});
        await draw.executeAgentOperation({expectedRevision:current.revision,projectBinding:current.projectBinding,operation:{type:action},responseMode:'summary'},{isAuthorized});
        return {message:labels[action]+'操作を実行しました。',memory,quota};
      }else if(data.tool==='finish'){
        const message=safeMessage(data.args?.message);
        if(!message)throw new Error('AIの応答が不正です。');
        if(needsEdit&&(!staged||drawingRequest&&!visualEdit)){
          failures++;
          if(!continuation||failures>2)throw new Error('描画を実行できませんでした。変更は適用していません。');
          observations={error:'The user requested an actual edit but no change was staged. Call apply_edits with valid operations, or explain the specific reason no change is needed.'};
          continue;
        }
        if(staged&&visualEdit){
          if(!continuation||reviews>=2)throw new Error('品質確認の回数上限に達しました。変更は適用していません。');
          const quality=inspectDrawAiQuality(initial,session.snapshot());
          if(quality.comparable&&quality.outsideSelection>0)throw new Error('選択範囲外の変更を拒否しました。');
          const comparison=rejectedSnapshot?inspectDrawAiQuality(rejectedSnapshot,session.snapshot()):null;
          if(comparison?.comparable&&comparison.changed===0)throw new Error('修正による描画の変化がありません。変更は適用していません。');
          pendingMessage=message;pendingMemory=cleanMemory(data.args?.memory);reviewing=true;reviews++;
          observations={quality,reviewComparison:comparison?{...comparison,issues:rejectedIssues}:null};failures=0;continue;
        }
        const applied=staged?commit():null;
        return {message:staged?(applied?(applied.changed?message+' Undoで戻せます。':'描画内容に変更はありませんでした。'):'変更は適用しませんでした。'):message,memory:cleanMemory(data.args?.memory),quota};
      }else throw new Error('不明なAI操作です。');
      if(!continuation||failures>2)break;
    }
    throw new Error('検証回数の上限に達しました。変更は適用していません。');
  } finally {session.close();}
}
