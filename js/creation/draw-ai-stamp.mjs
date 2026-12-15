// Expand a compact, reusable pixel grid into bounded placements on the native canvas.
import {gridRuns,GRID_SYMBOLS} from './draw-ai-pixel-methods.mjs?rev=20261215-pixel-methods-1';
export function stampRuns(rows,colors,placements,width,height,mask=null){
  // Validate the source independently of placement and reject all invalid inputs before editing.
  gridRuns(rows,colors,{x:0,y:0},128,128);
  if(!Array.isArray(placements)||placements.length<1||placements.length>32)throw Error('配置が不正です。');
  let work=0;const runs=[];
  for(const p of placements){
    if(!Number.isInteger(p?.scale)||p.scale<1||p.scale>8||!Number.isInteger(p.turns)||p.turns<0||p.turns>3||
      typeof p.flipX!=='boolean'||!Number.isInteger(p.at?.x)||!Number.isInteger(p.at?.y)||p.at.x<0||p.at.y<0)throw Error('配置が不正です。');
    const sw=rows[0].length,sh=rows.length,rw=p.turns%2?sh:sw,rh=p.turns%2?sw:sh;
    work+=rw*rh*p.scale*p.scale;
    if(work>1_100_000||p.at.x+rw*p.scale>width||p.at.y+rh*p.scale>height)throw Error('配置がキャンバスの範囲または処理量を超えています。');
    // Rotate source cells, keeping transparent holes transparent.
    const rotated=Array.from({length:rh},()=>Array(rw).fill('.'));
    for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
      let u=p.flipX?sw-1-x:x,v=y,w=sw,h=sh;
      for(let turn=0;turn<p.turns;turn++){[u,v]=[h-1-v,u];[w,h]=[h,w];}
      rotated[v][u]=rows[y][x];
    }
    const expanded=rotated.flatMap(row=>Array(p.scale).fill(row.map(c=>c.repeat(p.scale)).join('')));
    // A scaled stamp may exceed the grid API's 128-cell limit. Emit horizontal strips directly.
    for(let dy=0;dy<expanded.length;dy++){
      const y=p.at.y+dy;let start=-1,last=-2;
      for(let dx=0;dx<=expanded[dy].length;dx++){
        const ch=expanded[dy][dx],x=p.at.x+dx;
        const v=ch===undefined||ch==='.'||mask&&!mask[y*width+x]?-2:ch==='_'?-1:GRID_SYMBOLS.indexOf(ch);
        if(v!==last){if(last!==-2)runs.push({y,x1:start,x2:x-1,colorIndex:last===-1?null:last});start=x;last=v;}
      }
    }
  }
  return runs;
}
