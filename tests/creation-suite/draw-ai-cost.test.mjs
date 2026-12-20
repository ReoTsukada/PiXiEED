import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from '../../scripts/draw-cost-summary.mjs';

test('separate billed estimates from unknown usage and MCP traffic',async()=>{
  const step={event:'draw_ai_step',runId:'private',step:0,actualNanoUsd:30};
  const report=await summarize([step,step,{...step,step:1,review:true,actualNanoUsd:7},
    {event:'draw_ai_failed_settlement',runId:'private',step:2,settledNanoUsd:99},
    {event:'draw_mcp_ack',operations:3,status:'applied',commandBytes:9,ackBytes:11,elapsedMs:13}
  ].map(x=>JSON.stringify(x)));
  assert.equal(report.luna.measuredNanoUsd,37);
  assert.equal(report.luna.byRun[0].reviewNanoUsd,7);
  assert.equal(report.luna.byRun[0].failedSettlementNanoUsd,99);
  assert.equal(report.duplicates,1);
  assert.equal(report.mcp.operations,3);
  assert.ok(!JSON.stringify(report).includes('private'));
});
