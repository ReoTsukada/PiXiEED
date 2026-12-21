import {toOklab} from './draw-ai-pixel-methods.mjs?rev=20261215-pixel-methods-1';

const directions={nw:[-1,-1],ne:[1,-1],sw:[-1,1],se:[1,1]};
const exact=(o,fields)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k));
const opaque=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
export function validFinish(op,w=1028,h=1028){
  if(!exact(op,['type','mode','from','to','bounds','light','strength'])||op.type!=='pixel.finish'||
    !['rim','shade','dither','aa'].includes(op.mode)||typeof op.light!=='string'||!Object.hasOwn(directions,op.light)||
    !Number.isInteger(op.strength)||op.strength<1||op.strength>4||
    !opaque(op.from)||!opaque(op.to)||op.from.toLowerCase()===op.to.toLowerCase()||
    !exact(op.bounds,['x','y','width','height']))return false;
  const {x,y,width,height}=op.bounds;
  return [x,y,width,height].every(Number.isInteger)&&x>=0&&y>=0&&width>0&&height>0&&x+width<=w&&y+height<=h;
}

// Match against the original grid even when earlier pixels have already changed.
// The bounds and selection clip writes, never create artificial material edges.
export function finishPixels(doc,op,mask){
  const {width:w,height:h,palette,pixels}=doc;
  if(!validFinish(op,w,h)||mask&&mask.length!==w*h)throw Error('仕上げの範囲・色・強度を確認してください。');
  const {mode,bounds:b,strength}=op;
  const from=op.from.toLowerCase(),to=op.to.toLowerCase();
  const colors=palette.map(c=>c.toLowerCase().replace(/^(#[0-9a-f]{6})ff$/,'$1'));
  const dest=colors.includes(to)?colors.indexOf(to):colors.length;
  const srcL=toOklab(from)[0],dstL=toOklab(to)[0];
  if(mode==='rim'&&dstL<=srcL||mode==='shade'&&dstL>=srcL)throw Error('光には明るい色、影には暗い色を指定してください。');
  const [dx,dy]=directions[op.light].map(n=>mode==='shade'?-n:n);
  const at=(x,y)=>x<0||x>=w||y<0||y>=h?null:colors[pixels[y*w+x]];
  const levels=new Map();
  function corner(x,y){
    const ring=[at(x,y-1),at(x+1,y),at(x,y+1),at(x-1,y)];
    for(let j=0;j<4;j++){
      const c=ring[j];
      if(!opaque(c)||c===from||ring[(j+1)%4]!==c||ring[(j+2)%4]!==from||ring[(j+3)%4]!==from)continue;
      if(!levels.has(c))levels.set(c,toOklab(c)[0]);
      return (srcL-dstL)*(levels.get(c)-dstL)<0;
    }
    return false;
  }
  const output=pixels.slice();
  let changedCount=0;
  for(let y=b.y;y<b.y+b.height;y++)for(let x=b.x;x<b.x+b.width;x++){
    const i=y*w+x;
    if((mask&&!mask[i])||at(x,y)!==from)continue;
    let paint=false;
    if(mode==='dither'){
      // Canvas-anchored ordered pattern, 12.5%, 25%, 37.5%, 50%.
      paint=bayer[(y%4)*4+x%4]<strength*2;
    }else if(mode==='aa')paint=corner(x,y);
    else{
      for(let k=1;k<=strength;k++){
        if((at(x+dx*k,y)!==from&&at(x-dx,y)===from)||
           (at(x,y+dy*k)!==from&&at(x,y-dy)===from)){paint=true;break;}
      }
    }
    if(paint){output[i]=dest;changedCount++;}
  }
  return {pixels:output,changedCount,add:changedCount&&dest===palette.length?to:null};
}
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
