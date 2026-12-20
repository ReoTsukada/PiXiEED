const color=c=>typeof c==='string'&&/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c);
const keys=(x,names)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===names.length&&names.every(n=>Object.hasOwn(x,n));
export function validProfileCommand(op){
  return keys(op,['type','action','name','style','character','world'])&&op.type==='style.profile'&&
    ['remember','read','detach'].includes(op.action)&&[op.name,op.style,op.character,op.world].every(x=>typeof x==='string'&&x.length<=240)&&
    op.name.length<=48&&(op.action!=='remember'||Boolean(op.name.trim()));
}
export function validVariants(op){
  return keys(op,['type','variants'])&&op.type==='asset.variants'&&Array.isArray(op.variants)&&op.variants.length>=1&&op.variants.length<=16&&
    op.variants.every(v=>{
      if(typeof v?.name!=='string'||!v.name.trim()||v.name.length>48)return false;
      if(keys(v,['name','base','x','y','rows']))return (['blank','reference'].includes(v.base)||(v.base==='active'&&op.variants.length===1))&&
        [v.x,v.y].every(n=>Number.isInteger(n)&&n>=0&&n<=1027)&&Array.isArray(v.rows)&&v.rows.length>=1&&v.rows.length<=64&&
        v.rows.every(row=>typeof row==='string'&&(v.base==='active'?/^[0-9A-Za-z.-]{1,64}$/:/^[0-9A-Za-z.]{1,64}$/).test(row)&&row.length===v.rows[0].length);
      return keys(v,['name','flipX','swaps'])&&typeof v.flipX==='boolean'&&
        Array.isArray(v.swaps)&&v.swaps.length<=16&&v.swaps.every(s=>keys(s,['from','to'])&&color(s.from)&&color(s.to));
    })&&
    new Set(op.variants.map(v=>v.name.trim())).size===op.variants.length;
}
