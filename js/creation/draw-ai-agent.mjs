import {compareStructure} from './draw-structure.mjs?rev=vision-1';
import { reviewFeatures, usedCelColors, drawCyclePreview, describeDrawAi, inspectDrawAi, inspectDrawAiObjects, drawAiPreview, drawAiDifference, applyDrawAiEdits, inspectDrawAiQuality, hasNativeDrawChange, designReview } from './draw-ai-tools.mjs?rev=phase11-1';

const memoryFields=['goal','style','palette','character','preferences','plan'];
const cleanMemory=value=>Object.fromEntries(memoryFields.map(k=>[k,typeof value?.[k]==='string'?value[k].slice(0,500):'']));
const waitForPaint=()=>new Promise(resolve=>setTimeout(resolve,0));
const abortCheck=signal=>{if(signal?.aborted)throw new DOMException('Cancelled','AbortError');};
const safeMessage=value=>typeof value==='string'?value.slice(0,1200):'';
const canonical=value=>JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
import {auditAssets,formatAssetAudit} from './draw-style-library.mjs?rev=phase11-1';
// Only guard explicit editing requests. Questions and discussion can finish without edits.
export function isDrawAiEditRequest(prompt,history=[]) {
  const text=String(prompt).trim();
  if(/^(?:お願いします|お願い|やって(?:ください)?|はい|please|go ahead)[。！!\s]*$/iu.test(text)){
    const previous=[...history].reverse().find(m=>m.role==='user');
    return previous?isDrawAiEditRequest(previous.content,[]):false;
  }
  if(/[?？]$|(?:ですか|ますか|でしょうか)[。！!\s]*$/u.test(text))return false;
  return /(?:量産して|色違いを作成|分割して|分離して|切り分けて|分けて|切り出して|塗り替えて|描いて|書いて|塗って|作って|制作して|生成して|変更して|修正して|直して|移動して|消して|消去して|削除して|追加して|反転して|回転して|色を変えて|青くして|赤くして|立体的にして|かわいくして|歩かせて|走らせて|動かして|アニメ化して|完成させて)|\b(?:split|separate|extract|draw|paint|create|generate|recolou?r|move|delete|erase|rotate|flip|make)\b/iu.test(text);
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
export async function runDrawAiAgent({draw,config,token,prompt,attachment=null,history=[],memory={},signal,isAuthorized,onStatus=()=>{},fetcher=fetch,preview=drawAiPreview,onMetrics=()=>{}}) {
  let session=draw.beginAiSession({isAuthorized});
  let continuation=null,observations=null,failures=0,staged=false,visualEdit=false,lastSignature='',lastPreview=null,quota=null;
  let latestCycle=null,assetQuality=null;
  let reviewing=false,initial,pendingMessage='',pendingMemory=null,rejectedSnapshot=null,rejectedImage=null,rejectedIssues=[],lastReviewIssues='',repeatedReview=0;
  const needsEdit=!/^前回の未完了部分だけを再開/.test(prompt)&&isDrawAiEditRequest(prompt,history);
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
  let plan=null;
  const policy={};
  const started=performance.now();
  const reference=draw.styleSummary?.()??null;
  const applyPublished=async edits=>{
    if(edits.some(e=>e.kind==='resize')){
      const size=prompt.trim().match(/^(?:キャンバス(?:サイズ)?を|resize (?:the )?canvas to)\s*(\d+)\s*[×xX]\s*(\d+)(?:\s*に(?:変更して|リサイズして|して)(?:ください|下さい)?[。！!]?|$)$/i);
      if(!/^(?:resize|キャンバス.*に(?:変更して|リサイズして|して))/i.test(prompt.trim()))throw Error('サイズ変更の依頼を確認してください。');
      if(!size||/しない|禁止|don't|do not/i.test(prompt)||edits.some(e=>e.kind==='resize'&&(e.width!==+size[1]||e.height!==+size[2])))throw Error('キャンバスの変更には明示的なサイズ変更依頼が必要です。');
    }
    if(rejectedSnapshot&&edits?.some(e=>['scene','clear','resize','region','cycle','variants','floor'].includes(e.kind)||
      ['layer','frame'].includes(e.kind)&&e.action!=='select'||
      e.kind==='palette'&&e.action==='replace'||e.kind==='adjust'&&e.scope==='whole'))throw Error('品質修正では指摘された領域だけを編集してください。');
    const before=session.snapshot();
    try {
      let candidate=null;
      const results=await applyDrawAiEdits(session,edits,overall,{...policy,onScene:(built,active)=>{
        candidate={...active,owner:built.owner,summary:built.summary};
      }});
      if(policy.maxColors&&usedCelColors(session.snapshot())>Math.max(policy.maxColors,usedCelColors(before)))throw Error('指定の使用色数を超えています。');
      if(policy.locked&&JSON.stringify(session.snapshot().animation.palette)!==JSON.stringify(initial.animation.palette))throw Error('指定パレット外の色変更を拒否しました。');
      const after=session.snapshot(),difference=drawAiDifference(before,after);
      if(after.animation!==before.animation||after.active.frameId!==before.active.frameId||after.active.layerId!==before.active.layerId){
        // A verified decomposition changes the active layer but not the rendered image.
        const splitOnly=edits.every(e=>e.kind==='region'&&e.action==='split')&&results.every(r=>r.verifiedFrames>0);
        const visibleChange=!splitOnly&&(difference.activePixelDifference>0||hasNativeDrawChange(before,after));
        if(!rejectedSnapshot)publishBatch();
        if(candidate)plan=candidate;
        else if(before.animation.width!==after.animation.width||before.animation.height!==after.animation.height)plan=null;
        const variantResult=results.findLast(r=>r.kind==='variants');
        assetQuality=variantResult?.quality?{before:variantResult.before,items:variantResult.quality}:null;
        latestCycle=results.findLast(r=>r.kind==='cycle'||(r.kind==='variants'&&!r.repair))??null;
        visualEdit=visualEdit||visibleChange;inspected.clear();
      }
      return {results,difference};
    }catch(error){
      check();
      // A stale session means the user changed the canvas while the AI ran.
      // Never open a new session over that change.
      session.snapshot();reopen();throw error;
    }
  };
  let step=0,reviews=0;
  const resume=/^前回の未完了部分だけを再開/.test(prompt);
  const assets=/素材|アイコン|色違い|量産|差分|タイル|variants?|assets?|icons?/iu.test(prompt);
  const limitMessage='制作または品質確認の回数上限に達しました。';
  const inspected=new Set();
  const recover=async reason=>{
    check();
    if(staged)return {resumable:true,message:reason+' 反映済みの描画は残しています。Undoで戻せます。',memory,quota};
    throw Error(reason+' 変更は適用していません。');
  };
  try {
    check();
    initial=session.snapshot();
    if(/既存(?:の)?パレット|パレット.{0,6}(?:のみ|限定|だけ|固定)|existing palette|palette only|パレットを変えず|パレットの色だけ/i.test(prompt))
      policy.locked=initial.animation.palette.map(c=>c.replace(/^(#[0-9a-f]{6})ff$/i,'$1'));
    const cap=prompt.match(/([0-9]{1,3})\s*(?:色(?:以内|まで|限定|だけ)|colou?rs? max)/i);
    if(cap)policy.maxColors=Math.max(1,Number(cap[1]));
    // Only unambiguous, explicit commands bypass a paid model request.
    if(/^(?:素材(?:を)?チェック|asset audit)(?:して|してください)?[。！!]?$/iu.test(prompt.trim())){
      check();
      const audit=auditAssets(initial.animation,initial.active,draw.styleSummary?.());
      if(!audit)return {message:'65,536画素以内の表示中の描画レイヤーを選んでください。',memory,quota:null};
      return {message:formatAssetAudit(audit),memory,quota:null};
    }
    const clear=/^(?:現在の|選択中の)?(?:描画)?レイヤー(?:を|の描画を)(?:すべて|全部)?(?:クリア|消去|削除)(?:して|してください)?[。！!]?$/u.test(prompt.trim());
    if(clear&&!initial.mask) {
      await session.stage([{type:'cel.clear',frameId:'$active',layerId:'$active'}],overall);
        const result=commit();
        return {message:result?(result.changed?'現在のレイヤーをクリアしました。Undoで戻せます。':'変更はありませんでした。'):'変更を適用しませんでした。',memory,quota:null};
    }
    while(true){
      check();
      if(performance.now()-started>300000)return await recover('制作時間の上限に達しました。');
      if(step>=24||(reviewing&&reviews>=3))return await recover(limitMessage);
      if(reviewing)reviews++;
      onStatus(step===0?'キャンバスを確認しています…':'結果を確認しています…');
      await waitForPaint();check();
      const snap=session.snapshot(),editor=describeDrawAi(snap);
      editor.paletteLimit=policy.maxColors;editor.paletteLocked=!!policy.locked;
      editor.styleProfile=reference;
      if(assets||resume||latestCycle?.kind==='variants'){
        editor.productionPlan={
          mode:resume?'inspect_remaining':latestCycle?.kind==='variants'?'verify_batch':'plan_assets',
          stepsLeft:24-step,reviewsLeft:3-reviews,
          targetFrame:snap.animation.frames.findIndex(f=>f.id===snap.active.frameId)+1,
          paletteSize:editor.styleProfile?.palette?.length??null,
          referenceBounds:editor.styleProfile?.bounds??null,
          checks:['silhouette','palette','margins','distinct poses','consistent lighting']
        };
      }
      if(resume||/継ぎ目|余白|色数|登録外|素材チェック|seam|margin|color count|asset audit/i.test(prompt)){
        editor.assetAudit=auditAssets(snap.animation,snap.active,editor.styleProfile);
      }
      if(!lastPreview||lastPreview.animation!==snap.animation||lastPreview.frame!==snap.active.frameId||lastPreview.layer!==snap.active.layerId){
        const visible=snap.animation.layers.filter(l=>l.visible&&l.role!=='normal'&&l.role!=='music'&&(l.opacity??1)>0);
        const composite=snap.animation.width*snap.animation.height*Math.max(1,visible.length)<=32_000_000;
        const images=composite?[preview(snap,false,512)]:[];
        if(!composite||visible.length!==1||visible[0].id!==snap.active.layerId)images.push(preview(snap,true,512));
        const cycle=latestCycle&&preview===drawAiPreview?drawCyclePreview(snap.animation,latestCycle):null;
        lastPreview={animation:snap.animation,frame:snap.active.frameId,layer:snap.active.layerId,images,composite,cycle};
      }
      editor.preview={composite:lastPreview.composite,activeLayer:!lastPreview.composite||lastPreview.images.length>1};
      let images=lastPreview.images;
      if(lastPreview.cycle){
        editor.preview.cycle=lastPreview.cycle.layout;
        editor.preview.activeLayer=false;
        images=reviewing?[lastPreview.cycle.image]:[lastPreview.images[0],lastPreview.cycle.image];
        if(reviewing)observations={...observations,quality:{...observations?.quality,cycleSheet:lastPreview.cycle.layout}};
      }
      if(reviewing&&!lastPreview.cycle&&preview===drawAiPreview&&snap.animation.width*snap.animation.height*snap.animation.layers.length<=8000000){
        const sheet=designReview(snap,plan);
        if(sheet){
          images=[sheet.image];
          observations={...observations,quality:{...observations.quality,views:sheet.layout,design:plan?.summary}};
        }
      }
      if(attachment){
        // Preserve both review images on retries. Do not resend the reference on tool steps.
        const include=(!reviewing&&step===0)||(reviewing&&reviews===1&&!rejectedImage);
        editor.referenceImage={structure:attachment.structure,attached:include};
        if(include){
          const base=images.at(-1);
          if(!reviewing&&images.length>1)editor.preview.composite=false;
          images=[base,attachment.png];
        }
      }
      if(reviewing){
        const source=attachment?.structure??reference?.structure;
        if(source){
          const quality=observations?.quality??{};
          observations={...observations,quality:{...quality,referenceStructure:source,
            referenceImage:!!editor.referenceImage?.attached,
            structuralChanges:compareStructure(source,quality.geometry?.structure)}};
        }
      }
      check();onStatus(staged?'編集結果を検証しています…':'AIが制作方針を考えています…');
      const res=await fetcher(config.url+'/functions/v1/draw-ai-agent',{method:'POST',
        headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({prompt,history:history.slice(-24),memory:cleanMemory(memory),editor,
          observations:rejectedSnapshot&&!reviewing?{...observations,reviewIssues:rejectedIssues}:observations,
          images:reviewing&&rejectedImage?[images[0],rejectedImage]:images,continuation,failures,review:reviewing}),
        signal:AbortSignal.any([overall,AbortSignal.timeout(105000)])});
      const streamed=[];
      let rows=null,points=null,deferredFrom=null;
      const envelope=await readDrawAiResponse(res,onStatus,async(event,part)=>{
        onStatus('描画をリアルタイムで反映しています…');
        if(reviewing||!Number.isInteger(part.index)||part.index!==streamed.length||part.index>=32)throw Error('編集ストリームの順序が不正です。');
        if(event==='edit_rows'){
          const e=part.edit;
          if(e?.kind!=='grid'||!Array.isArray(e.rows)||!e.rows.length||!Number.isInteger(part.offset)||part.offset!==(rows?.rows.length??0))throw Error('グリッドの受信順序が不正です。');
          if(!rows)rows={kind:'grid',at:{...e.at},colors:[...e.colors],rows:[]};
          if(points||e.at.x!==rows.at.x||e.at.y!==rows.at.y+part.offset||canonical(e.colors)!==canonical(rows.colors)||part.offset+e.rows.length>128)throw Error('グリッドの位置が不正です。');
          if(deferredFrom===null)await applyPublished([e]);
          rows.rows.push(...e.rows);
        }else if(event==='edit_points'){
          const e=part.edit,offset=points?.points.length??0;
          if(rows||e?.kind!=='paint'||!Array.isArray(e.points)||!e.points.length||part.offset!==offset||
            offset&&canonical(e.points[0])!==canonical(points.points.at(-1)))throw Error('筆跡の受信順序が不正です。');
          if(!points)points={kind:'paint',color:e.color,size:e.size,points:[]};
          if(e.color!==points.color||e.size!==points.size||offset+e.points.length-(offset?1:0)>1024)throw Error('筆跡が不正です。');
          if(deferredFrom===null)await applyPublished([e]);
          points.points.push(...e.points.slice(offset?1:0));
        }else{
          if(part.pointsStreamed){
            if(!points||rows||canonical(points)!==canonical(part.edit))throw Error('筆跡の内容が一致しません。');
          }else if(part.rowsStreamed){
            if(!rows||canonical(rows)!==canonical(part.edit))throw Error('グリッドの内容が一致しません。');
          }else{
            if(rows||points)throw Error('編集ストリームが一致しません。');
            // Keep destructive edits and their dependent suffix detached until the final tool result.
            const e=part.edit;
            if(deferredFrom===null&&(['scene','clear','resize','region','cycle','variants','floor'].includes(e.kind)||
              e.kind==='palette'&&e.action==='replace'||e.kind==='adjust'&&e.scope==='whole')){
              deferredFrom=streamed.length;
            }
            if(deferredFrom===null)await applyPublished([e]);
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
        if(data.reason==='production_limit')return await recover(limitMessage);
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
          if(rejectedSnapshot)publishBatch();
          return {message:pendingMessage+(staged?' Undoで戻せます。':''),memory:pendingMemory||memory,quota};
        }
        if(reviews>=3)return await recover(limitMessage);
        if(!continuation)return await recover('品質確認を継続できませんでした。');
        if(rejectedSnapshot){
          // Discard an unapproved correction without undoing any user history.
          session.snapshot();reopen();lastPreview=null;
        }else{rejectedSnapshot=session.snapshot();rejectedImage=images[0];}
        rejectedIssues=Array.isArray(data.args?.issues)?data.args.issues.slice(0,4).map(s=>safeMessage(s).slice(0,300)):[];
        const issueKey=JSON.stringify([...rejectedIssues].sort());
        repeatedReview=issueKey===lastReviewIssues?repeatedReview+1:1;lastReviewIssues=issueKey;
        if(repeatedReview>1)return await recover('同じ指摘が続いたため修正を停止しました。');
        observations={reviewIssues:Array.isArray(data.args?.issues)?data.args.issues.slice(0,4).map(s=>safeMessage(s).slice(0,300)):[],quality:inspectDrawAiQuality(initial,session.snapshot())};
        failures++;continue;
      }
      if(reviewing&&data.retry){failures++;if(!continuation||failures>2)return await recover('品質確認が進みませんでした。');continue;}
      if(reviewing)throw new Error('品質確認の応答が不正です。');
      if(rejectedSnapshot&&!data.retry&&!['apply_edits','finish','inspect_quality','inspect_objects','inspect_region'].includes(data.tool))return await recover('修正範囲外の操作を停止しました。');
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
        const published=deferredFrom??streamed.length;
        const remainingEdits=data.args?.edits?.slice(published);
        if(published&&!remainingEdits?.length){
          lastSignature=signature;failures=0;observations={streamedEdits:streamed.length};
        }
        else if(!published&&signature===lastSignature){failures++;observations={error:'同じ編集の繰り返しを拒否しました。結果を確認してください。'};}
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
      }else if(data.tool==='style_profile'){
        const remember=data.args?.action==='remember';
        if(!remember&&data.args?.action!=='detach')throw Error('作風の操作が不正です。');
        if(!(remember?/覚え|記憶|作風.*保存|登録|remember|save.*style/iu:/解除|忘れ|detach|forget/iu).test(prompt))
          throw Error('作風の記憶・解除は明示してください。');
        check();session.snapshot();session.close();
        const current=draw.getAgentState({includePixels:false});
        await draw.executeAgentOperation({expectedRevision:current.revision,projectBinding:current.projectBinding,
          operation:{...data.args,type:'style.profile'},responseMode:'summary'},{isAuthorized});
        return {message:remember?'作風と現在のレイヤーをこの端末に記憶しました。':'この作品の作風設定を解除しました。保存済みの作風は「作風」から削除できます。',memory,quota};
      }else if(data.tool==='sprite_sheet'){
        if(!/出力|書き出|シート|スプライト|アトラス|コマ一覧|sprite|atlas|sheet|export/iu.test(prompt))throw Error('シートの出力を明示してください。');
        check();session.snapshot();session.close();
        const current=draw.getAgentState({includePixels:false});
        await draw.executeAgentOperation({expectedRevision:current.revision,projectBinding:current.projectBinding,
          operation:{...data.args,type:'sprite.sheet'},responseMode:'summary'},{isAuthorized});
        return {message:'出力設定を用意しました。「出力ツールへ」を押し、出力ページで生成・保存してください。',memory,quota};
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
          if(reference)quality.reference={silhouette:reference.silhouette,used:reference.used?.slice(0,16),character:reference.character};
          const features=reviewFeatures(plan,session.snapshot());
          if(features)quality.features=features;
          const comparison=rejectedSnapshot?inspectDrawAiQuality(rejectedSnapshot,session.snapshot()):null;
          if(comparison?.comparable&&comparison.changed===0)return await recover('修正による描画の変化がありませんでした。');
          pendingMessage=message;pendingMemory=cleanMemory(data.args?.memory);reviewing=true;
          observations={quality:assetQuality?{...quality,assetQuality}:quality,reviewComparison:comparison?{...comparison,issues:rejectedIssues}:null};failures=0;continue;
        }
        return {message:staged?message+' Undoで戻せます。':message,memory:cleanMemory(data.args?.memory),quota};
      }else throw new Error('不明なAI操作です。');
      if(!continuation)return await recover('AIの継続情報がありません。');
      if(failures>2)return await recover('編集が進まないため処理を停止しました。');
    }
  } catch(error) {
    if(staged)return {resumable:true,message:(error?.name==='AbortError'?'処理を中断しました。':'処理を終了しました。 '+String(error?.message||'').slice(0,200))+' 反映済みの描画は残しています。Undoで戻せます。',memory,quota};
    throw error;
  } finally {session.close();}
}
