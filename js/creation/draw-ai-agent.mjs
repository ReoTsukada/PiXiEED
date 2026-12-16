import { describeDrawAi, inspectDrawAi, inspectDrawAiObjects, drawAiPreview, drawAiDifference, applyDrawAiEdits, inspectDrawAiQuality, hasNativeDrawChange, isPlainRedRoseRequest, drawRedRose } from './draw-ai-tools.mjs?rev=20261215-progress-1';

const memoryFields=['goal','style','palette','character','preferences','plan'];
const cleanMemory=value=>Object.fromEntries(memoryFields.map(k=>[k,typeof value?.[k]==='string'?value[k].slice(0,500):'']));
const waitForPaint=()=>new Promise(resolve=>setTimeout(resolve,0));
const abortCheck=signal=>{if(signal?.aborted)throw new DOMException('Cancelled','AbortError');};
const safeMessage=value=>typeof value==='string'?value.slice(0,1200):'';
const canonical=value=>JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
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
export async function readDrawAiResponse(response,onStatus=()=>{},onEdit=async()=>{}) {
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
      if(event==='edit'||event==='edit_rows'||event==='edit_points')await onEdit(event,data);
      if(event==='result')result=data;
    }
    if(done)break;
  }
  if(!result||typeof result.status!=='number')throw new Error('AI応答が途中で終了しました。');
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
export async function runDrawAiAgent({draw,config,token,prompt,history=[],memory={},signal,isAuthorized,onStatus=()=>{},fetcher=fetch,preview=drawAiPreview,onMetrics=()=>{}}) {
  let session=draw.beginAiSession({isAuthorized});
  let continuation=null,observations=null,failures=0,staged=false,visualEdit=false,lastSignature='',lastPreview=null,quota=null;
  let reviewing=false,initial,pendingMessage='',pendingMemory=null,rejectedSnapshot=null,rejectedImage=null,rejectedIssues=[],lastReviewIssues='',repeatedReview=0;
  const needsEdit=isDrawAiEditRequest(prompt,history);
  const previousUser=[...history].reverse().find(m=>m.role==='user')?.content||'';
  const drawingRequest=/(?:描いて|書いて|塗って|draw\b|paint\b)/iu.test(
    /^(?:お願いします|お願い|はい)[。！!\s]*$/u.test(prompt.trim())?previousUser:prompt);
  const overall=signal||new AbortController().signal;
  const check=()=>{abortCheck(overall);if(!isAuthorized())throw new Error('作品の状態が変わりました。');};
  // Publish each successful batch to the editor. Subsequent edits start from
  // the committed canvas, so review corrections preserve the rest of the work.
  const commit=()=>{check();return session.commit(true);};
  const reopen=()=>{session.close();session=draw.beginAiSession({isAuthorized});};
  const publishBatch=()=>{
    if(initial.mask){
      const quality=inspectDrawAiQuality(initial,session.snapshot());
      if(quality.comparable&&quality.outsideSelection>0)throw Error('選択範囲外の変更を拒否しました。');
    }
    const result=commit();
    staged=staged||result.changed;
    reopen();
  };
  const applyPublished=async edits=>{
    if(rejectedSnapshot&&edits?.some(e=>['clear','resize'].includes(e.kind)||
      ['layer','frame'].includes(e.kind)&&e.action!=='select'||
      e.kind==='palette'&&e.action==='replace'||e.kind==='adjust'&&e.scope==='whole'))throw Error('品質修正では指摘された領域だけを編集してください。');
    const before=session.snapshot();
    try {
      const results=await applyDrawAiEdits(session,edits,overall);
      const after=session.snapshot(),difference=drawAiDifference(before,after);
      if(after.animation!==before.animation||after.active.frameId!==before.active.frameId||after.active.layerId!==before.active.layerId){
        const visibleChange=difference.activePixelDifference>0||hasNativeDrawChange(before,after);
        publishBatch();visualEdit=visualEdit||visibleChange;inspected.clear();
      }
      return {results,difference};
    }catch(error){
      check();
      // A stale session means the user changed the canvas while the AI ran.
      // Never open a new session over that change.
      session.snapshot();reopen();throw error;
    }
  };
  let step=0;
  const inspected=new Set();
  const recover=async reason=>{
    check();
    if(staged)return {message:reason+' 反映済みの描画は残しています。Undoで戻せます。',memory,quota};
    throw Error(reason+' 変更は適用していません。');
  };
  try {
    check();
    initial=session.snapshot();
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
    while(true){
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
        body:JSON.stringify({prompt,history:history.slice(-24),memory:cleanMemory(memory),editor,
          observations:rejectedSnapshot&&!reviewing?{...observations,reviewIssues:rejectedIssues}:observations,
          images:reviewing&&rejectedImage?[lastPreview.images[0],rejectedImage]:lastPreview.images,continuation,failures,review:reviewing}),
        signal:AbortSignal.any([overall,AbortSignal.timeout(105000)])});
      const streamed=[];
      let rows=null,points=null;
      const envelope=await readDrawAiResponse(res,onStatus,async(event,part)=>{
        onStatus('描画をリアルタイムで反映しています…');
        if(reviewing||!Number.isInteger(part.index)||part.index!==streamed.length||part.index>=32)throw Error('編集ストリームの順序が不正です。');
        if(event==='edit_rows'){
          const e=part.edit;
          if(e?.kind!=='grid'||!Array.isArray(e.rows)||!e.rows.length||!Number.isInteger(part.offset)||part.offset!==(rows?.rows.length??0))throw Error('グリッドの受信順序が不正です。');
          if(!rows)rows={kind:'grid',at:{...e.at},colors:[...e.colors],rows:[]};
          if(points||e.at.x!==rows.at.x||e.at.y!==rows.at.y+part.offset||canonical(e.colors)!==canonical(rows.colors)||part.offset+e.rows.length>128)throw Error('グリッドの位置が不正です。');
          await applyPublished([e]);rows.rows.push(...e.rows);
        }else if(event==='edit_points'){
          const e=part.edit,offset=points?.points.length??0;
          if(rows||e?.kind!=='paint'||!Array.isArray(e.points)||!e.points.length||part.offset!==offset||
            offset&&canonical(e.points[0])!==canonical(points.points.at(-1)))throw Error('筆跡の受信順序が不正です。');
          if(!points)points={kind:'paint',color:e.color,size:e.size,points:[]};
          if(e.color!==points.color||e.size!==points.size||offset+e.points.length-(offset?1:0)>1024)throw Error('筆跡が不正です。');
          await applyPublished([e]);points.points.push(...e.points.slice(offset?1:0));
        }else{
          if(part.pointsStreamed){
            if(!points||rows||canonical(points)!==canonical(part.edit))throw Error('筆跡の内容が一致しません。');
          }else if(part.rowsStreamed){
            if(!rows||canonical(rows)!==canonical(part.edit))throw Error('グリッドの内容が一致しません。');
          }else{
            if(rows||points)throw Error('編集ストリームが一致しません。');
            await applyPublished([part.edit]);
          }
          streamed.push(part.edit);rows=null;points=null;
        }
      }),data=envelope.body||{};
      if(data.tool==='apply_edits'&&(!Array.isArray(data.args?.edits)||rows||points||
        streamed.some((e,i)=>canonical(e)!==canonical(data.args.edits[i]))))throw Error('編集結果がストリームと一致しません。');
      // Session-only counters contain no prompt, image or account data.
      onMetrics({step,review:reviewing,skills:Array.isArray(data.skills)?data.skills:[],nanoUsd:Number.isSafeInteger(data.actual)?data.actual:null,effort:data.effort??null,reviewAccepted:data.tool==='review_result'?data.args?.accepted:null});
      step++;
      if(envelope.status<200||envelope.status>=300){
        if(data.reason==='limit')return await recover('AI利用枠を使い切りました。');
        if(data.reason==='inspection_limit')return await recover('確認だけが続いたため停止しました。');
        const message=data.reason==='limit'?'AI利用枠を使い切りました。':data.reason==='cooldown'?'少し待ってから送信してください。':
          envelope.status===401?'マイページでログインしてください。':data.reason==='continuation'?'AIの継続期限が切れました。':'AIに接続できませんでした。';
        throw new Error(message);
      }
      continuation=data.continuation;
      quota={tier:data.tier,remaining:data.remaining,budget:data.budget,resetAt:data.resetAt};
      if(reviewing&&data.tool==='review_result'){
        reviewing=false;
        if(data.args?.accepted===true){
          const quality=inspectDrawAiQuality(initial,session.snapshot());
          if(quality.comparable&&quality.outsideSelection>0)throw new Error('選択範囲外の変更を拒否しました。');
          return {message:pendingMessage+(staged?' Undoで戻せます。':''),memory:pendingMemory||memory,quota};
        }
        if(!continuation)return await recover('品質確認を継続できませんでした。');
        rejectedSnapshot=session.snapshot();rejectedImage=lastPreview.images[0];
        rejectedIssues=Array.isArray(data.args?.issues)?data.args.issues.slice(0,4).map(s=>safeMessage(s).slice(0,300)):[];
        const issueKey=JSON.stringify([...rejectedIssues].sort());
        repeatedReview=issueKey===lastReviewIssues?repeatedReview+1:1;lastReviewIssues=issueKey;
        if(repeatedReview>1)return await recover('同じ指摘が続いたため修正を停止しました。');
        observations={reviewIssues:Array.isArray(data.args?.issues)?data.args.issues.slice(0,4).map(s=>safeMessage(s).slice(0,300)):[],quality:inspectDrawAiQuality(initial,session.snapshot())};
        failures++;continue;
      }
      if(reviewing&&data.retry){failures++;if(!continuation||failures>2)return await recover('品質確認が進みませんでした。');continue;}
      if(reviewing)throw new Error('品質確認の応答が不正です。');
      if(data.retry){failures++;observations={error:'前回の出力が未完了でした。短いツール呼び出しに分割してください。'};if(!continuation||failures>2)return await recover('AI応答を完成できませんでした。');continue;}
      if(['inspect_region','inspect_objects','inspect_quality'].includes(data.tool)){
        const signature=JSON.stringify([data.tool,data.args,snap.active]);
        if(inspected.has(signature)){
          failures++;observations={error:'同じ状態の確認を繰り返しています。編集を進めるか完了してください。'};
          if(failures>2)return await recover('同じ確認が繰り返されました。');
          if(!continuation)return await recover('AIの継続情報がありません。');
          continue;
        }
        if(inspected.size>=64)inspected.delete(inspected.values().next().value);
        inspected.add(signature);
      }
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
        const remainingEdits=data.args?.edits?.slice(streamed.length);
        if(streamed.length){
          lastSignature=signature;failures=0;observations={streamedEdits:streamed.length};
        }
        if(streamed.length&&!remainingEdits?.length){
          // The stream already committed these edits.
        }else
        if(signature===lastSignature){failures++;observations={error:'同じ編集の繰り返しを拒否しました。結果を確認してください。'};}
        else{
          lastSignature=signature;onStatus('編集を反映しています…');
          let result=null;
          try{
            result=await applyPublished(remainingEdits);
          }catch(e){
            check();
            failures++;observations={error:String(e.message).slice(0,300),note:'失敗した編集は破棄しました。反映済みの部分は維持されています。'};
          }
          if(result){if(result.difference.structureChanged||result.difference.activePixelDifference>0)failures=0;else failures++;observations=result;}
        }
      }else if(data.tool==='editor_action'){
        if(!['undo','redo','save'].includes(data.args?.action))throw new Error('操作が不正です。');
        const action=data.args.action,labels={undo:'元に戻す',redo:'やり直す',save:'このブラウザーに保存する'};
        const explicit={undo:/元に戻|取り消|undo/i,redo:/やり直|redo/i,save:/保存|save/i};
        if(!explicit[action].test(prompt))throw Error('明示された操作のみ実行できます。');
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
          if(!continuation)return await recover('品質確認を継続できませんでした。');
          const quality=inspectDrawAiQuality(initial,session.snapshot());
          if(quality.comparable&&quality.outsideSelection>0)throw new Error('選択範囲外の変更を拒否しました。');
          const comparison=rejectedSnapshot?inspectDrawAiQuality(rejectedSnapshot,session.snapshot()):null;
          if(comparison?.comparable&&comparison.changed===0)return await recover('修正による描画の変化がありませんでした。');
          pendingMessage=message;pendingMemory=cleanMemory(data.args?.memory);reviewing=true;
          observations={quality,reviewComparison:comparison?{...comparison,issues:rejectedIssues}:null};failures=0;continue;
        }
        return {message:staged?message+' Undoで戻せます。':message,memory:cleanMemory(data.args?.memory),quota};
      }else throw new Error('不明なAI操作です。');
      if(!continuation)return await recover('AIの継続情報がありません。');
      if(failures>2)return await recover('編集が進まないため処理を停止しました。');
    }
  } catch(error) {
    if(staged)return {message:(error?.name==='AbortError'?'処理を中断しました。':'処理を終了しました。 '+String(error?.message||'').slice(0,200))+' 反映済みの描画は残しています。Undoで戻せます。',memory,quota};
    throw error;
  } finally {session.close();}
}
