export const cycleModes=['idle','walk','run','jump','custom'];
export const partRoles=['body','leftLeg','rightLeg','leftArm','rightArm'];
const int=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&
  Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const id=x=>typeof x==='string'&&(x==='$active'||/^[A-Za-z0-9_-]{1,128}$/.test(x));
export function validCycle(op){
  if(!exact(op,['type','sourceFrameId','mode','count','durationMs','amplitude','tracks'])||
      op.type!=='animation.cycle'||!id(op.sourceFrameId)||!cycleModes.includes(op.mode)||
      !int(op.count,2,32)||!int(op.durationMs,1,60000)||!int(op.amplitude,1,128)||
      !Array.isArray(op.tracks)||!int(op.tracks.length,1,8))return false;
  if(!op.tracks.every(t=>exact(t,['layerId','role','offsets'])&&id(t.layerId)&&partRoles.includes(t.role)&&
    Array.isArray(t.offsets)&&t.offsets.length===(op.mode==='custom'?op.count:0)&&
    t.offsets.every(p=>exact(p,['x','y'])&&int(p.x,-1028,1028)&&int(p.y,-1028,1028))))return false;
  if(new Set(op.tracks.map(t=>t.layerId)).size!==op.tracks.length)return false;
  if(['walk','run'].includes(op.mode))return op.count>=4&&['leftLeg','rightLeg'].every(role=>op.tracks.some(t=>t.role===role));
  return op.mode!=='jump'||op.count>=3;
}

export function validSheet(op){
  return exact(op,['type','start','count','columns','padding','rows','pivotX','pivotY'])&&op.type==='sprite.sheet'&&
    int(op.start,0,127)&&int(op.count,1,128-op.start)&&int(op.columns,1,op.count)&&int(op.padding,0,32)&&
    int(op.pivotX,-1,1028)&&int(op.pivotY,-1,1028)&&Array.isArray(op.rows)&&
    (op.rows.length===0||op.rows.length===Math.ceil(op.count/op.columns))&&
    op.rows.every(s=>typeof s==='string'&&s.trim().length>0&&s.length<=48);
}
