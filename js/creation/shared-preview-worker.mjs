import {createAnimationFromSerialized,composeAnimationFrameRgba} from './animation-core.mjs?rev=20261116-normal-release-2';
function unpack(d){
  const rows=Object.entries(d.tiles).map(([key,value])=>{
    const [frameId,layerId,x,y,width,height]=JSON.parse(key);
    if(typeof value!=='string'||value.length>1368)throw Error('タイルデータが不正です');
    return {frameId,layerId,x,y,width,height,bytes:Uint8Array.from(atob(value),c=>c.charCodeAt(0))};
  });
  const {drawRewardBonusColors,...meta}=d.meta;
  return createAnimationFromSerialized(meta,rows);
}

self.onmessage=async({data:{url,apikey,token,id,expected}})=>{
  try{
    async function pull(rev){
      const res=await fetch(url+'/rest/v1/rpc/draw_project_v2',{method:'POST',
        headers:{apikey,Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({action:'pull',pid:id,payload:{},expected:rev})});
      if(!res.ok)throw Error();
      return res.json();
    }
    let result=await pull(expected);
    if(result.delta)result=await pull(0);
    const {document,revision}=result;
    if(!document&&revision===expected&&expected){self.postMessage({revision});return;}
    const a=unpack(document);
    const image=composeAnimationFrameRgba(a,a.frames[0].id,{excludeMusic:true});
    const scale=Math.min(1,144/Math.max(image.width,image.height));
    const width=Math.max(1,Math.round(image.width*scale)),height=Math.max(1,Math.round(image.height*scale));
    const rgb=new Uint8Array(width*height*3);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const src=4*(Math.floor((y+.5)*image.height/height)*image.width+Math.floor((x+.5)*image.width/width));
      const alpha=image.rgba[src+3]/255,bg=((x>>2)^(y>>2))&1?196:230;
      for(let c=0;c<3;c++)rgb[3*(y*width+x)+c]=Math.round(image.rgba[src+c]*alpha+bg*(1-alpha));
    }
    self.postMessage({revision,sample:{width,height,rgb}},[rgb.buffer]);
  }catch{self.postMessage(null);}
};
