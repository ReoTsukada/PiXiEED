import {generateFloor} from './draw-floor.mjs?rev=floor-1';

// Only the Output page encodes game files. Revalidate the actual imported pixels
// against the seed before attaching collision or event data to a drawing.
export function packFloor(frame,op){
  const {width,height,data}=frame;
  const {w,h,tiles,names,terrain,objects,events,props,collision,layers,palette,size}=generateFloor(width,height,op);
  const colors=[[0,0,0,0],...palette.map(c=>[1,3,5].map(k=>parseInt(c.slice(k,k+2),16)).concat(255))];
  if(data.length!==width*height*4)throw Error('画像サイズが不正です。');
  for(let i=0;i<width*height;i++){
    const expected=colors[layers[1][i]||layers[0][i]];
    for(let k=0;k<4;k++)if(data[4*i+k]!==expected[k])
      throw Error('生成後の編集または表示状態の変更を検出しました。古い配置・通行情報の出力を停止しました。');
  }
  const columns=8,imagewidth=columns*size,imageheight=Math.ceil(tiles.length/columns)*size;
  const rgba=new Uint8ClampedArray(imagewidth*imageheight*4);
  tiles.forEach((tile,id)=>tile.forEach((pixel,i)=>{
    const x=id%columns*size+i%size,y=Math.floor(id/columns)*size+Math.floor(i/size);
    rgba.set(colors[pixel],(y*imagewidth+x)*4);
  }));
  const layer=(name,id,grid)=>({name,id,type:'tilelayer',width:w,height:h,x:0,y:0,visible:true,opacity:1,data:Array.from(grid)});
  const eventLayer={type:'objectgroup',id:3,name:'Events',visible:true,opacity:1,x:0,y:0,
    objects:events.map(({x,y,name},i)=>({id:i+1,name,type:name,point:true,visible:true,x:(x+.5)*size,y:(y+.5)*size,width:0,height:0,rotation:0}))};
  const tileset={firstgid:1,name:op.theme,columns,tilecount:tiles.length,tilewidth:size,tileheight:size,
    margin:0,spacing:0,image:'tiles.png',imagewidth,imageheight,
    tiles:names.map((name,id)=>({id,type:name,properties:[{name:'blocked',type:'bool',value:name.startsWith('wall')}],
      ...(name==='torch'?{animation:[props.torch,props.torch2].map(v=>({tileid:v-1,duration:180}))}:{})}))};
  const map={type:'map',version:'1.10',orientation:'orthogonal',renderorder:'right-down',infinite:false,
    width:w,height:h,tilewidth:size,tileheight:size,nextlayerid:4,nextobjectid:events.length+1,
    tilesets:[tileset],layers:[layer('Terrain',1,terrain),layer('Objects',2,objects),eventLayer]};
  return {map,rgba,imagewidth,imageheight,collision:{width:w,height:h,blocked:Array.from(collision)}};
}

export function addFloorOutput(panel,frame,op,guard){
  const action=document.createElement('button'),area=document.createElement('div');
  action.type='button';action.textContent='タイルセットとフロアを生成（'+op.tile+'px）';
  action.style.cssText='min-height:44px;width:100%;margin:8px auto';
  const hint=document.createElement('p');
  hint.textContent='配置と通行情報は生成時の絵と一致する場合のみ作成できます。';
  panel.querySelector('summary').after(hint,action,area);
  let urls=[];
  const clear=()=>{for(const url of urls)URL.revokeObjectURL(url);urls=[];area.replaceChildren();};
  action.onclick=async()=>{
    clear();action.disabled=true;
    try{
      guard();
      const {map,rgba,imagewidth,imageheight,collision}=packFloor(frame,op);
      const canvas=document.createElement('canvas');canvas.width=imagewidth;canvas.height=imageheight;
      canvas.style.cssText='width:100%;max-width:448px;image-rendering:pixelated;display:block';
      canvas.getContext('2d').putImageData(new ImageData(rgba,imagewidth,imageheight),0,0);
      const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      guard();if(!png)throw Error('PNGの作成に失敗しました。');
      area.append(canvas,'PNGとTMJは同じフォルダーに保存してください。通行情報は1が壁、0が通路です。');
      for(const [name,value] of [['tiles.png',png],['floor.tmj',map],['collision.json',collision]]){
        const link=document.createElement('a');
        link.download=name;link.textContent=name+' を保存';
        link.style.cssText='display:block;padding:10px 0;overflow-wrap:anywhere';
        link.href=URL.createObjectURL(value===png?png:new Blob([JSON.stringify(value)],{type:'application/json'}));
        urls.push(link.href);area.append(link);
      }
    }catch(e){clear();area.textContent=e.message;}finally{action.disabled=false;}
  };
  return clear;
}
