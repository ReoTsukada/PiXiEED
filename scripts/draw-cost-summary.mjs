/** Feed raw JSON events (one per line) on stdin. Do not retain request content. */
import {createInterface} from 'node:readline';
import {pathToFileURL} from 'node:url';

export async function summarize(lines) {
  const runs=new Map(), seen=new Set();
  const mcp={acks:0,operations:0,commandBytes:0,ackBytes:0,elapsedMs:0,missingCommandBytes:0,notApplied:0,unknown:0};
  let skipped=0,duplicates=0;
  const valid=n=>Number.isSafeInteger(n)&&n>=0;
  for await(const line of lines){
    let e;
    try { e=JSON.parse(line); } catch { skipped++; continue; }
    if(e?.event==='draw_mcp_ack'){
      if(![e.operations,e.ackBytes,e.elapsedMs].every(valid)||!['applied','not_applied','unknown'].includes(e.status)){skipped++;continue;}
      mcp.acks++;
      for(const key of ['operations','ackBytes','elapsedMs'])mcp[key]+=e[key];
      if(valid(e.commandBytes))mcp.commandBytes+=e.commandBytes;else mcp.missingCommandBytes++;
      if(e.status==='not_applied')mcp.notApplied++;
      if(e.status==='unknown')mcp.unknown++;
      continue;
    }
    const failed=e?.event==='draw_ai_failed_settlement';
    if(!failed&&e?.event!=='draw_ai_step')continue;
    const cost=failed?e.settledNanoUsd:e.actualNanoUsd;
    if(!valid(cost)||!valid(e.step)||typeof e.runId!=='string'||!e.runId){skipped++;continue;}
    const key=JSON.stringify([e.runId,e.step]);
    if(seen.has(key)){duplicates++;continue;}
    seen.add(key);
    const r=runs.get(e.runId)??{steps:0,reviewSteps:0,measuredNanoUsd:0,reviewNanoUsd:0,unmeasuredSteps:0,failedSettlementNanoUsd:0,sharedPreviews:0};
    runs.set(e.runId,r);
    r.steps++;
    if(failed){r.unmeasuredSteps++;r.failedSettlementNanoUsd+=cost;continue;}
    r.measuredNanoUsd+=cost;
    if(e.review){r.reviewSteps++;r.reviewNanoUsd+=cost;}
    if(e.sharedPreview)r.sharedPreviews++;
  }
  const byRun=[...runs.values()];
  return {luna:{runs:runs.size,measuredNanoUsd:byRun.reduce((s,r)=>s+r.measuredNanoUsd,0),byRun},mcp,skipped,duplicates};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify(await summarize(createInterface({input:process.stdin})),null,2));
}
