import {polygonArea,polygonHull} from './draw-geometry-oss.mjs?rev=phase12-1';
import {toOklab} from './draw-ai-pixel-methods.mjs?rev=20261215-pixel-methods-1';

// Native alpha geometry only. No inference about intent or subject.
export function silhouette(width,height,occupied) {
  let left=width,top=height,right=-1,bottom=-1,area=0;
  for(let i=0;i<occupied.length;i++) {
    if(!occupied[i]) continue;
    const x=i%width,y=Math.floor(i/width);
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);area++;
  }
  return area?{left,top,right,bottom,area}:null;
}

// The two extreme occupied cells per row suffice for the hull of unit pixel squares.
// Internal gaps are distinct from a sloped roof or an exterior indentation.
export function shapeEvidence(width,height,occupied,bounds=silhouette(width,height,occupied)){
  if(!bounds)return null;
  const corners=[];
  let splitRows=0,splitColumns=0;
  const {left,top,right,bottom,area}=bounds;
  for(let y=top;y<=bottom;y++){
    let x0=left,x1=right;
    const row=y*width;
    while(x0<=x1&&!occupied[row+x0])x0++;
    if(x0>x1)continue;
    while(!occupied[row+x1])x1--;
    for(let x=x0+1;x<x1;x++)if(!occupied[row+x]){splitRows++;break;}
    corners.push([x0,y],[x1+1,y],[x0,y+1],[x1+1,y+1]);
  }
  for(let x=left;x<=right;x++){
    let seen=false,gap=false;
    for(let y=top;y<=bottom;y++){
      if(!occupied[y*width+x]){if(seen)gap=true;}
      else if(gap){splitColumns++;break;}
      else seen=true;
    }
  }
  const hullArea=Math.abs(polygonArea(polygonHull(corners)));
  return {solidity:+(area/hullArea).toFixed(3),splitRows,splitColumns};
}

export function inspectAlpha(width,height,occupied,includeShape=true) {
  const bounds=silhouette(width,height,occupied);
  const specks={count:0,samples:[]},pinholes={count:0,samples:[]};
  const note=(group,x,y)=>{
    group.count++;
    if(group.samples.length<6)group.samples.push({x,y});
  };
  if(bounds)for(let y=bounds.top;y<=bounds.bottom;y++){
    for(let x=bounds.left;x<=bounds.right;x++){
      const i=y*width+x;
      if(!occupied[i]){
        if(x>0&&y>0&&x+1<width&&y+1<height&&occupied[i-1]&&occupied[i+1]&&occupied[i-width]&&occupied[i+width])note(pinholes,x,y);
        continue;
      }
      // Diagonal neighbours count, so a 1px diagonal is not a cloud of specks.
      let connected=false;
      for(let v=Math.max(0,y-1);v<=Math.min(height-1,y+1)&&!connected;v++)
        for(let u=Math.max(0,x-1);u<=Math.min(width-1,x+1);u++)
          if((u!==x||v!==y)&&occupied[v*width+u]){connected=true;break;}
      if(!connected)note(specks,x,y);
    }
  }
  // A single protruding pixel on a five-pixel flat run. Do not classify
  // sloped staircases, diagonals or thin lines as silhouette defects.
  const edgeSpurs={count:0,samples:[]};
  function spur(i,along,inward){
    return !occupied[i-inward]&&!occupied[i-along]&&!occupied[i+along]&&
      !occupied[i-2*along]&&!occupied[i+2*along]&&occupied[i+inward]&&
      occupied[i+inward-along]&&occupied[i+inward+along]&&
      occupied[i+inward-2*along]&&occupied[i+inward+2*along];
  }
  if(bounds)for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const i=y*width+x;
    if(!occupied[i])continue;
    if((x>=2&&x<width-2&&(spur(i,1,width)||spur(i,1,-width)))||
       (y>=2&&y<height-2&&(spur(i,width,1)||spur(i,width,-1))))note(edgeSpurs,x,y);
  }
  return {bounds,specks,pinholes,edgeSpurs,...(includeShape?{shape:shapeEvidence(width,height,occupied,bounds)}:{})};
}

export function celCoverage(doc) {
  const visible=doc.palette.map(c=>Boolean(c)&&!(c.length===9&&c.endsWith('00')));
  return Uint8Array.from(doc.pixels,index=>index>=0&&visible[index]?1:0);
}

// Only report touching opaque colors. Low contrast can be intentional (AA or texture).
export function inspectPaletteEdges({palette,pixels,width}) {
  const labs=palette.map(hex=>/^#[0-9a-f]{6}(ff)?$/i.test(hex)?toOklab(hex.slice(0,7)):null);
  const pairs=new Map(), n=labs.length;
  function edge(i,j){
    const a=pixels[i], b=pixels[j];
    if(a===b||!labs[a]||!labs[b])return;
    const key=Math.min(a,b)*n+Math.max(a,b);
    if(!pairs.has(key)){
      const distance=Math.hypot(...labs[a].map((v,k)=>v-labs[b][k]));
      pairs.set(key,distance<0.04&&distance>0?{
        colors:[palette[a],palette[b]],distance:+distance.toFixed(4),edges:0,
        at:{x:i%width,y:Math.floor(i/width)}
      }:null);
    }
    const pair=pairs.get(key);
    if(pair)pair.edges++;
  }
  for(let i=0;i<pixels.length;i++){
    if(i%width)edge(i,i-1);
    if(i>=width)edge(i,i-width);
  }
  return [...pairs.values()].filter(Boolean).sort((a,b)=>b.edges-a.edges).slice(0,4);
}
