import {DividedMaze,RNG} from './draw-floor-rot.mjs?rev=floor-1';

export const themes=['ruins','ice','ember'];
export function validFloor(op){
  return op?.type==='floor.generate'&&Object.keys(op).length===5&&themes.includes(op.theme)&&
    [8,16].includes(op.tile)&&Number.isInteger(op.seed)&&op.seed>=1&&op.seed<=999999&&
    Number.isInteger(op.chests)&&op.chests>=1&&op.chests<=6;
}
export function floorLabel({theme,tile,seed,chests}){
  return ['Floor1',theme,tile,seed,chests].join(':');
}
export function parseFloor(label){
  const [key,theme,tile,seed,chests]=String(label).split(':');
  const op={type:'floor.generate',theme,tile:+tile,seed:+seed,chests:+chests};
  return key==='Floor1'&&validFloor(op)&&floorLabel(op)===label?op:null;
}

const ramps={
  ruins:['19232d','29343e','394648','52615b','879477','b6be87','2a493e','527942','90ac57'],
  ice:['132239','203457','355279','587fa1','8fbfcf','dbf4ea','366884','50aabb','97f9ed'],
  ember:['271b32','39243a','563143','884545','b4684d','ebac70','742d34','cc4230','ff8637']
};
// Coordinates in the eight pixel motifs are logical units. At 16px texture and bevels use individual pixels.
const symbols={
  entry:['........','...55...','..5995..','.599995.','...99...','...99...','...55...','........'],
  exit:['00000000','05555550','04444440','00333330','00555550','00033330','00005550','00000000'],
  chest:['........','..0000..','.0bbba0.','0baaaac0','0ba99aa0','0cc9ccc0','0aaaaac0','00000000'],
  torch:['...b....','..bab...','..b9ab..','..a9a...','..050...','...c....','...a....','...0....'],
  torch2:['....b...','...ba...','..a9ab..','..a9b...','..050...','...c....','...a....','...0....'],
  enemy:['........','.0....0.','.d0000d.','0dddddd0','0e0dd0e0','0dddddd0','.0cccc0.','..0000..'],
  boss:['b..bb..b','ababbaba','0aaaaaa0','0dddddd0','099dd990','0dddddd0','0c0550c0','.000000.'],
  plant:['........','...8..7.','.8.7.76.','.78776..','..676.8.','.867776.','..6666..','........']
};
function makeTiles(size){
  const tiles=[],names=[];
  const add=(name,paint)=>{
    const pixels=new Uint8Array(size*size);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)pixels[y*size+x]=paint(x,y)+1;
    names.push(name);tiles.push(pixels);return tiles.length;
  };
  const ground=Array.from({length:16},(_,variant)=>add('floor'+variant,(x,y)=>{
    const i=variant%4,shadow=variant>>2;
    if((shadow&1)&&y<Math.ceil(size/5)||(shadow&2)&&x<Math.ceil(size/8))return 1;
    const u=Math.floor(x*8/size),v=Math.floor(y*8/size);
    if(size===16){
      const seam=(x+(y<8?3:11))%16;
      if(y===7||y===15||seam===0)return 15;
      if(y===0&&seam>2&&seam<9||y===8&&seam>4&&seam<14)return 16;
    }
    if(!i)return 2;
    if(i===1&&((u===2&&v===3)||(u===3&&v===2)||(u===4&&v===2)))return 1;
    if(i===2&&u>1&&u<6&&v>2&&v<6)return (u+2*v)%4?6:7;
    if(i===3&&u>1&&u<6&&v>1&&v<6)return u===2||v===2?3:15;
    return 2;
  }));
  const walls=Array.from({length:16},(_,mask)=>add('wall'+mask,(x,y)=>{
    const east=!(mask&2),west=!(mask&8),south=!(mask&4),north=!(mask&1);
    if(east&&x===size-1||south&&y===size-1||west&&!x||north&&!y)return 0;
    if(south&&y>=size*.625){
      if(y===size-2||x===size/2)return 1;
      if(size===16&&y===10&&x%8>1)return 4;
      return 3;
    }
    if(north&&y===1||west&&x===1)return 5;
    if(east&&x===size-2||south&&y===Math.ceil(size*.625)-1)return 3;
    if(size===16){
      if((x===4&&y===4)||(x===5&&y===3)||y===2&&x>3&&x<9)return 5;
      if((x===10&&y===6)||(x===11&&y===7)||x===0&&y<8||y===8&&x<5)return 3;
      if(y===1&&x>10&&x<14||x===13&&y===2)return 7;
    }
    return 4;
  }));
  const props={};
  for(const [name,rows] of Object.entries(symbols)){
    props[name]=add(name,(x,y)=>{
      const c=rows[Math.floor(y*8/size)][Math.floor(x*8/size)];
      return c==='.'?-1:parseInt(c,16);
    });
  }
  return {tiles,names,ground,walls,props};
}

export function generateFloor(width,height,op){
  if(!validFloor(op))throw Error('フロア設定が不正です。');
  const size=op.tile,w=width/size,h=height/size;
  if(![w,h].every(v=>Number.isInteger(v)&&v>=9&&v<=64))throw Error('縦横9〜64マスで、チップの整数倍のキャンバスが必要です。');
  const rng=new RNG().setSeed(op.seed),n=w*h;
  const collision=new Uint8Array(n);
  const index=(x,y)=>y*w+x;
  new DividedMaze(w,h,rng).create((x,y,solid)=>{collision[index(x,y)]=solid;});
  // Open extra chambers while preserving the connected corridors and solid perimeter.
  for(let i=0;i<Math.ceil(n/90);i++){
    const x=rng.getUniformInt(1,w-5),y=rng.getUniformInt(1,h-5);
    for(let j=y;j<y+4;j++)collision.fill(0,index(x,j),index(x+4,j));
  }
  const dist=new Int32Array(n).fill(-1),queue=[w+1];
  dist[w+1]=0;
  for(let k=0;k<queue.length;k++){
    const i=queue[k];
    for(const j of [i-w,i+1,i+w,i-1])if(!collision[j]&&dist[j]===-1){
      dist[j]=dist[i]+1;queue.push(j);
    }
  }
  if(queue.length!==n-collision.reduce((a,b)=>a+b,0))throw Error('未接続の通路があります。');
  const {tiles,names,ground,walls,props}=makeTiles(size);
  const terrain=new Uint8Array(n),objects=new Uint8Array(n),events=[];
  for(let i=0;i<n;i++){
    const x=i%w;
    const mask=Number(!!collision[i-w])+2*Number(x<w-1&&!!collision[i+1])+4*Number(!!collision[i+w])+8*Number(x>0&&!!collision[i-1]);
    const shadow=(mask&1?1:0)+(mask&8?2:0);
    terrain[i]=collision[i]?walls[mask]:ground[4*shadow+(rng.getUniform()<.72?0:rng.getUniformInt(1,3))];
  }
  const put=(name,i)=>{
    if(!Number.isInteger(i)||dist[i]<0||objects[i])throw Error('配置可能なマスが不足しています。');
    objects[i]=props[name];events.push({name,x:i%w,y:Math.floor(i/w),distance:dist[i]});
  };
  const end=queue.at(-1);
  put('entry',queue[0]);put('exit',end);
  put('boss',[end-w,end+1,end+w,end-1].find(j=>dist[j]===dist[end]-1));
  const free=rng.shuffle(queue.filter(i=>!objects[i]&&dist[i]>2));
  for(let i=0;i<op.chests;i++)put('chest',free.pop());
  for(let i=0;i<Math.floor(n/42)&&free.length>=3;i++){
    put('torch',free.pop());put('plant',free.pop());put('enemy',free.pop());
  }
  const layers=[terrain,objects].map(grid=>{
    const bytes=new Uint8Array(width*height);
    for(let i=0;i<n;i++){
      if(!grid[i])continue;
      const src=tiles[grid[i]-1],at=Math.floor(i/w)*size*width+i%w*size;
      for(let y=0;y<size;y++)bytes.set(src.subarray(y*size,(y+1)*size),at+y*width);
    }
    return bytes;
  });
  const palette=[...ramps[op.theme],'fff3a6','ce792f','ffbf46','73373a','934572','f5bdd0',
    ...({ruins:['333f43','425152'],ice:['2c496c','44648b'],ember:['492b3c','683846']})[op.theme]].map(c=>'#'+c);
  return {w,h,size,tiles,names,props,palette,terrain,objects,collision,events,layers,steps:dist[end]};
}
