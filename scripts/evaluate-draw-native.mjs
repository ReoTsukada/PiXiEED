import {subjects,study,sizes} from './draw-art-studies.mjs';
import {createAnimation,getAnimationCelDocument} from '../js/creation/animation-core.mjs';
import {prepareDrawAgentPlan} from '../js/creation/draw-agent-plan.mjs';
import {applyDrawAiEdits} from '../js/creation/draw-ai-tools.mjs';
import {inspectAlpha,celCoverage} from '../js/creation/draw-pixel-audit.mjs';
import {analyzeRegions} from '../js/creation/draw-native-design.mjs';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const rows=[];
for(const name of subjects)for(const size of sizes){
 const parts=study(name,size);
 const row={name,size};
 for(const mode of ['polygon','scene']){
  let animation=createAnimation({width:size,height:size,palette:['#000000']});
  let active={frameId:animation.frames[0].id,layerId:animation.layers[0].id};
  const session={snapshot:()=>({animation,active}),stage:async operations=>{
    const plan=await prepareDrawAgentPlan(animation,active,{type:'batch',operations});
    animation=plan.animation;active=plan.active;return plan.result;
  }};
  const edits=mode==='polygon'?parts.map(({color,points})=>({kind:'polygon',points,color})):
    [{kind:'scene',parts,light:'nw',key:'#fff1b8',ambient:'#24163f'}];
  const start=performance.now();
  const result=await applyDrawAiEdits(session,edits);
  const ms=performance.now()-start;
  const doc=getAnimationCelDocument(animation,active.frameId,active.layerId);
  const {count,singles,lightnessSpan}=analyzeRegions(doc);
  const {specks,pinholes,edgeSpurs}=inspectAlpha(size,size,celCoverage(doc));
  const packed=[];
  for(const p of doc.pixels){
    if(packed.length&&packed.at(-2)===p)packed[packed.length-1]++;
    else packed.push(p,1);
  }
  assert.ok(doc.pixels.some(p=>p>=0));
  row[mode]={ms:+ms.toFixed(2),count,singles,specks:specks.count,pinholes:pinholes.count,spurs:edgeSpurs.count,lightnessSpan,hidden:result[0].hidden??[],colors:doc.palette,packed};
 }
 rows.push(row);
}
for(const mode of ['polygon','scene']){
 const times=rows.map(r=>r[mode].ms).sort((a,b)=>a-b);
 const sum=k=>rows.reduce((s,r)=>s+r[mode][k],0);
 console.log(mode,{cases:rows.length,median:times[45],p95:times[86],sum:sum('ms'),singles:sum('singles'),specks:sum('specks'),pinholes:sum('pinholes'),spurs:sum('spurs'),span:sum('lightnessSpan')/rows.length,hidden:rows.reduce((s,r)=>s+r[mode].hidden.length,0)});
}
if(process.argv[2])await writeFile(process.argv[2],`<!doctype html><meta charset=utf-8><html lang=ja><title>PiXiEEDraw | 原寸比較</title>
<style>body{background:#121828;color:#ebf1ff;font:15px system-ui;margin:3vw}h1{font-size:22px}main{display:flex;flex-wrap:wrap;gap:14px}article{background:#212b41;border-radius:12px;padding:12px}canvas{background:#b3bdcc;image-rendering:pixelated}figure{display:inline-grid;margin:4px;gap:5px}small{color:#b5c8df}button,select{padding:8px;margin:6px}header{position:sticky;top:0;background:#121828;padding-bottom:10px}</style>
<header><h1>PiXiEEDraw　描画処理の比較</h1>検証用の手描きの頂点を両方式に入力。GPT-6 Lunaの生成結果ではありません。時間はローカル描画のみ。<br>
<select id="size"></select><button id="zoom">原寸にする</button><button id="blind">方式名を隠して左右を混ぜる</button><small>描画時間 / 同じ色が上下左右にない画素 / 周囲8方向が透明な点。斜線や目も含みます。</small><br><output></output>（判定はページを閉じると消えます）</header><main></main>
<script>const data=${JSON.stringify(rows)},main=document.querySelector('main'),select=document.querySelector('select');
for(const n of ${JSON.stringify(sizes)})select.add(new Option(n+' × '+n,n,n===32,n===32));
let native=false,hidden=false;
function show(){
 main.replaceChildren();
 for(const r of data.filter(r=>r.size===+select.value)){
 const a=document.createElement('article');a.textContent=r.name;a.append(document.createElement('br'));main.append(a);
 if(hidden&&r.swap===undefined)r.swap=Math.random()<.5;
 for(const mode of r.swap?['scene','polygon']:['polygon','scene']){
 const f=document.createElement('figure'),c=document.createElement('canvas'),label=document.createElement('small'),v=r[mode];
 const n=r.size;c.width=c.height=n;c.style.width=n*(native?1:Math.max(1,Math.floor(128/n)))+'px';
 let i=0;const g=c.getContext('2d');
 for(let j=0;j<v.packed.length;j+=2){
 const p=v.packed[j];if(p>=0)g.fillStyle=v.colors[p];for(let z=0;z<v.packed[j+1];z++,i++)if(p>=0)g.fillRect(i%n,Math.floor(i/n),1,1);
 }
 label.textContent=hidden?'？':(mode==='scene'?'新・構造':'旧・多角形')+' '+v.ms+'ms / '+v.singles+' / '+v.specks;
 f.append(c,label);a.append(f);
 }
 if(hidden){
   const pick=document.createElement('div');
   for(const [i,title] of ['左','同等','右'].entries()){
     const b=document.createElement('button');b.textContent=title;
     b.onclick=()=>{r.vote=i;show()};if(r.vote===i)b.style.background='#91deb7';pick.append(b);
   }
   a.append(pick);
 }
 }
 const votes=data.filter(r=>r.vote!==undefined);
 const wins=votes.filter(r=>r.vote===(r.swap?0:2)).length;
 document.querySelector('output').textContent=hidden?'判定 '+votes.length+' / 91':'判定 '+votes.length+' 件　新 '+wins+' ／ 同等 '+votes.filter(r=>r.vote===1).length+' ／ 旧 '+votes.filter(r=>r.vote===(r.swap?2:0)).length;
 }
 select.onchange=show;zoom.onclick=()=>{native=!native;zoom.textContent=native?'整数倍にする':'原寸にする';show()};
 blind.onclick=()=>{hidden=!hidden;blind.textContent=hidden?'方式名を表示':'方式名を隠して左右を混ぜる';show()};show();
</script>`);
