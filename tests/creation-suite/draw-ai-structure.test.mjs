import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectStructure,compareStructure,describeReference} from '../../js/creation/draw-structure.mjs';
import {reviewPixelArt} from '../../js/mcp/pixel-art-review.mjs';

const palette=['#fffdfa','#3f5bb8','#415bb5','#ffbc17','#c81c32'];
const doc=rows=>({width:rows[0].length,height:rows.length,palette,pixels:Array.from(rows.join(''),s=>'01234'.indexOf(s))});
const inspect=rows=>inspectStructure(doc(rows));

test('transparent gaps and estimated background are distinct evidence',()=>{
 const ring=inspect(['......','.1111.','.1..1.','.1111.','......']);
 assert.equal(ring.background,'alpha');assert.equal(ring.holes,1);
 assert.equal(ring.shells,1);assert.equal(ring.holeBoxes.length,1);
 const image=inspect(['000000','011110','010010','011110','000000']);
 assert.match(image.background,/estimated/);assert.equal(image.holes,1);
 assert.equal(inspect(['0000','0000','0000','0000']).background,'unknown');
 assert.equal(inspect(['...']),null);
});
test('a one pixel flower core remains in contact with petals across similar tones',()=>{
 const s=inspect(['.122','1132','.122']);
 assert.equal(s.regions,2);assert.deepEqual(s.contacts,[[0,1]]);
 assert.ok(s.parts.some(p=>p[0]===palette[3]&&p[5]===1));
 assert.equal(inspect(['1.','.1']).shells,2);
});
test('masked pixels stay out of the palette, contacts and shape estimates',()=>{
 const s=inspectStructure(doc(['1114','1114']),new Uint8Array([1,1,1,0,1,1,1,0]));
 assert.equal(s.regions,1);assert.equal(s.parts[0][5],6);
 assert.ok(!JSON.stringify(s).includes(palette[4]));
});
test('principal direction is not a semantic label or an orientation for symmetric shapes',()=>{
 const a=inspect(['111111.']),b=inspect(['1','1','1','1','1','1','.']);
 assert.deepEqual(compareStructure({...a,shells:81,holes:36},b),[]);
 assert.deepEqual(compareStructure({...a,background:'unknown'},b),[]);
 assert.equal(a.axisDeg,0);assert.equal(Math.abs(b.axisDeg),90);
 assert.deepEqual(compareStructure(a,b),['major axis shifted']);
 assert.equal(inspect(['11','11']).axisDeg,null);
});
test('MCP sees the same internal opening on a solid backdrop; removal only suggests review',()=>{
 const before={width:5,height:5,palette,rows:['00000','01110','01010','01110','00000']};
 const art={...before,rows:['00000','01110','01110','01110','00000']};
 const r=reviewPixelArt({art,before});
 assert.deepEqual(r.technical.geometry.structure,inspect(art.rows));
 assert.deepEqual(r.technical.geometry.structuralChanges,['fewer openings']);
 assert.equal(r.visual.status,'not_assessed');
});
test('bounded cost for 1028px canvas, checkerboard and transparent reference',()=>{
 const full=inspectStructure({width:1028,height:1028,pixels:new Uint8Array(1028*1028),palette});
 assert.deepEqual(full.grid,[256,256]);
 const busy=inspectStructure({width:256,height:256,pixels:Int16Array.from({length:65536},(_,i)=>(((i>>8)^i)&1)?1:-1),palette});
 assert.equal(busy.contours,'complex');assert.equal(busy.parts.length,8);
 assert.ok(JSON.stringify(busy).length<1000);
 assert.equal(describeReference({width:1,height:1,data:[255,255,255,0]}),null);
 assert.throws(()=>describeReference({width:257,height:1,data:[]}));
});