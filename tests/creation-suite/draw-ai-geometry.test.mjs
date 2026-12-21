import test from 'node:test';
import assert from 'node:assert/strict';
import {shapeEvidence} from '../../js/creation/draw-pixel-audit.mjs';
import {resolveParts,resolutionStrategy} from '../../js/creation/draw-resolution.mjs';
import {reviewPixelArt} from '../../js/mcp/pixel-art-review.mjs';

const shape=rows=>shapeEvidence(rows[0].length,rows.length,Uint8Array.from(rows.join(''),Number));
test('convex coverage uses whole pixel squares, not centers',()=>{
 assert.equal(shape(['0']),null);
 for(const rows of [['1'],['00111'],['10','10'],['111','111']])
   assert.deepEqual(shape(rows),{solidity:1,splitRows:0,splitColumns:0});
 assert.deepEqual(shape(['111','101','111']),{solidity:.889,splitRows:1,splitColumns:1});
 assert.deepEqual(shape(['111','101','101']),{solidity:.778,splitRows:2,splitColumns:0});
 assert.deepEqual(shape(['11','10','11']),{solidity:.833,splitRows:0,splitColumns:1});
});
test('MCP flags filled openings without deciding whether the edit is desirable',()=>{
 const art={width:3,height:3,palette:['#114477'],rows:['000','000','000']};
 const before={...art,rows:['000','0.0','0.0']};
 const r=reviewPixelArt({art,before});
 assert.equal(r.technical.geometry.shape.solidity,1);
 assert.ok(r.nextActions.some(x=>x.includes('開口部')));
 assert.equal(r.visual.status,'not_assessed');
 assert.ok(!reviewPixelArt({art:before,before}).nextActions.some(x=>x.includes('開口部')));
});
test('closed contours simplify redundant vertices but keep door recess and protected parts',()=>{
 const points=[[0,0],[2,0],[6,0],[6,6],[4,6],[4,2],[2,2],[2,6],[0,6]].map(([x,y])=>({x,y}));
 const plan=feature=>resolveParts([{name:'arch',feature,role:'mass',points}],8,8,resolutionStrategy(8,8)).parts[0].points;
 assert.deepEqual(plan('structure'),points.filter((_,i)=>i!==1));
 assert.deepEqual(plan('identity'),points);
});
