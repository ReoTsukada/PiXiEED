import {inspectStructure} from './draw-structure.mjs?rev=vision-1';
import {supabaseConfig as drawStyleConfig} from '../../data/site-config.js?rev=20261004-puzzle-share-1';
// Local namespace only. Server authorization still checks the session.
export function drawStyleOwner(){
  try{
    const project=new URL(drawStyleConfig.url).hostname.split('.')[0];
    for(const key of ['PiXiEED:legacy-owner-session:v1','sb-'+project+'-auth-token']){
      const session=JSON.parse(localStorage.getItem(key)||'null');
      const id=session?.user_id||session?.user?.id;
      if(typeof id==='string'&&id)return id;
    }
  }catch{}
  return null;
}
import {referenceShape} from './draw-resolution.mjs?rev=phase11-1';
import {analyzeRegions} from './draw-native-design.mjs?rev=phase11-1';
import {inspectAlpha} from './draw-pixel-audit.mjs?rev=phase11-1';
import {addAnimationFrame,getAnimationCelDocument,setAnimationPalette,writeAnimationCel,ANIMATION_MAX_PALETTE_ENTRIES} from './animation-core.mjs?rev=20261116-normal-release-2';

const color=c=>typeof c==='string'&&/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c);
const canonical=c=>c.toLowerCase().replace(/^(#[0-9a-f]{6})ff$/,'$1');
const canonicalColor=c=>!c||alpha(c)==='00'?null:canonical(c);
const alpha=c=>c.length===9?c.slice(7):'ff';
import {validProfileCommand,validVariants} from './draw-style-contract.mjs?rev=phase11-1';
export function captureProfile(animation,active,op){
  if(!validProfileCommand(op)||op.action!=='remember')throw Error('作風の名前と説明を確認してください。');
  const layer=animation.layers.find(l=>l.id===active.layerId);
  if(!layer?.visible||layer.opacity===0||['normal','music'].includes(layer.role))throw Error('表示中の描画レイヤーを選んでください。');
  const {width,height,pixels,palette}=getAnimationCelDocument(animation,active.frameId,active.layerId);
  if(width*height>65536)throw Error('参照画像は65,536画素以内にしてください。');
  const colors=palette.map(canonical);
  let left=width,right=-1,top=height,bottom=-1;
  const counts=new Map();
  const bytes=Uint8Array.from(pixels,(p,i)=>{
    if(p<0||alpha(colors[p])==='00')return 0;
    const x=i%width,y=Math.floor(i/width);
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    counts.set(colors[p],(counts.get(colors[p])||0)+1);return p+1;
  });
  if(!counts.size)throw Error('基準にする絵が空です。');
  let binary='';
  for(let i=0;i<bytes.length;i+=4096)binary+=String.fromCharCode(...bytes.subarray(i,i+4096));
  return {name:op.name.trim(),style:op.style,character:op.character,world:op.world,width,height,
    bounds:{left,right,top,bottom},palette:colors,used:[...counts.keys()],reference:btoa(binary)};
}
export function profileSummary(profile){
  if(!profile)return null;
  const {name,style,character,world,width,height,bounds,palette,used}=profile;
  const summary={name,style,character,world,width,height,bounds,palette,used};
  if(profile.reference&&bounds)summary.silhouette=referenceShape(width,height,bounds,atob(profile.reference));
  if(profile.reference){
    const pixels=Int16Array.from(atob(profile.reference),v=>v.charCodeAt(0)-1);
    const doc={width,height,palette,pixels};
    summary.structure=inspectStructure(doc);
    if(width*height>1024)summary.landmarks=analyzeRegions(doc);
  }
  // Small native references can be reused without sending an extra image.
  if(width*height<=1024&&palette.length<=62){
    const symbols='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const raw=atob(profile.reference);
    summary.rows=Array.from({length:height},(_,y)=>Array.from(raw.slice(y*width,(y+1)*width),c=>symbols[c.charCodeAt(0)-1]??'.').join(''));
  }
  return summary;
}

// The UI alone can browse the local library. AI reads only the current project's binding.
export function styleLibrary(storage,owner,project,unsavedKey){
  if(!owner||!project)throw Error('作風の保存にはログインが必要です。');
  const key='pixieed:draw-style:v1:'+owner;
  function load(){
    const {items=[],links=[]}=JSON.parse(storage.getItem(key)||'{}');
    return {items,links};
  }
  function update(items,links){
    storage.setItem(key,JSON.stringify({items,links:links.slice(-100)}));
  }
  // First save assigns a persistent project ID within the same open document.
  if(unsavedKey && unsavedKey!==project){
    const {items,links}=load();
    const pending=links.find(l=>l.project===unsavedKey);
    if(pending){
      const next=links.filter(l=>l.project!==unsavedKey);
      if(!next.some(l=>l.project===project))next.push({project,id:pending.id});
      update(items,next);
    }
  }
  return {
    list(){return load().items.map(({id,name,width,height})=>({id,name,width,height}));},
    current(){const {items,links}=load();return items.find(p=>p.id===links.find(l=>l.project===project)?.id)||null;},
    save(profile){
      const {items,links}=load();
      if(items.length>=24)throw Error('作風の上限は24件です。不要な作風を削除してください。');
      const id=crypto.randomUUID();
      update([...items,{...profile,id}],[...links.filter(l=>l.project!==project),{project,id}]);
    },
    attach(id){
      const {items,links}=load();
      if(id&&!items.some(p=>p.id===id))throw Error('作風が見つかりません。');
      const next=links.filter(l=>l.project!==project);
      if(id)next.push({project,id});
      update(items,next);
    },
    remove(id){
      const {items,links}=load();
      update(items.filter(p=>p.id!==id),links.filter(l=>l.id!==id));
    }
  };
}

export async function makeVariants(animation,active,profile,op,checkFresh,mask){
  if(!validVariants(op)||!profile)throw Error('先に作風を保存または選択してください。');
  const {width,height,frames,layers}=animation;
  const repair=op.variants[0].base==='active';
  if(width!==profile.width||height!==profile.height||(!repair&&frames.length+op.variants.length>128))
    throw Error('基準絵のサイズ、または追加後のコマ数を確認してください。');
  const layer=layers.find(l=>l.id===active.layerId);
  if(!layer?.visible||layer.locked||layer.opacity===0||['music','normal'].includes(layer.role))
    throw Error('編集可能な描画レイヤーを選択してください。');
  const ref=atob(profile.reference);
  if(ref.length!==width*height)throw Error('参照絵のサイズが不正です。');
  const palette=[...animation.palette],indices=new Map(palette.map((c,i)=>[canonical(c),i]));
  const put=dest=>{
    if(!color(dest)||alpha(dest)==='00')throw Error('参照パレットの色が不正です。');
    if(!indices.has(dest)){
      if(palette.length>=ANIMATION_MAX_PALETTE_ENTRIES)throw Error('パレットが上限です。');
      indices.set(dest,palette.length);palette.push(dest);
    }
    return indices.get(dest)+1;
  };
  const results=[];
  for(const v of op.variants){
    const swaps=new Map();
    for(const {from,to} of v.swaps??[]){
      const a=canonical(from),b=canonical(to);
      if(!profile.used.includes(a)||!profile.palette.includes(b)||alpha(a)!==alpha(b)||swaps.has(a))
        throw Error('基準絵にある色から同じ透明度の登録パレット色を選んでください。');
      swaps.set(a,b);
    }
    const pixels=new Uint8Array(ref.length);
    if(repair){
      const cel=getAnimationCelDocument(animation,active.frameId,active.layerId);
      pixels.set(Array.from(cel.pixels,p=>p+1));
    }else if(v.base!=='blank')for(let i=0;i<ref.length;i++){
      const code=ref.charCodeAt(i);
      if(!code)continue;
      const src=profile.palette[code-1],dest=swaps.get(src)??src;
      pixels[v.flipX?i+width-1-2*(i%width):i]=put(dest);
    }
    if(v.rows){
      if(v.x+v.rows[0].length>width||v.y+v.rows.length>height)throw Error('素材がキャンバスからはみ出します。');
      const symbols='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
      for(const [dy,row] of v.rows.entries())for(let dx=0;dx<row.length;dx++){
        if(row[dx]!=='.')pixels[(dy+v.y)*width+v.x+dx]=row[dx]==='-'?0:put(profile.palette[symbols.indexOf(row[dx])]);
      }
    }
    if(!pixels.some(Boolean))throw Error('空の素材は作成できません。');
    if(results.some(r=>r.pixels.every((p,i)=>p===pixels[i])))throw Error('同じ絵になる指定が重複しています。');
    results.push({name:v.name.trim(),pixels});
  }
  let next=palette.length===animation.palette.length?animation:setAnimationPalette(animation,palette);
  if(repair){
    await checkFresh?.();
    const {frameId,layerId}=active;
    const original=getAnimationCelDocument(animation,frameId,layerId);
    const {pixels,name}=results[0];
    if(mask&&(mask.length!==pixels.length||pixels.some((p,i)=>!mask[i]&&p!==original.pixels[i]+1)))
      throw Error('選択範囲外の修正を拒否しました。');
    const changedPixels=pixels.reduce((n,p,i)=>n+Number(canonicalColor(palette[p-1])!==canonicalColor(original.palette[original.pixels[i]])),0);
    if(!changedPixels)throw Error('修正による見た目の変化がありません。');
    next=writeAnimationCel(next,frameId,layerId,{width,height,pixels});
    return {animation:next,active,result:{type:op.type,changed:true,repair:true,changedPixels,
      start:frames.findIndex(f=>f.id===frameId),count:1,assets:[{name,frameId}],
      before:auditAssets(animation,active,profile,null,1).items[0],quality:auditAssets(next,active,profile,null,1).items}};
  }
  const added=[];
  for(const r of results){
    await checkFresh?.();
    next=addAnimationFrame(next,{sourceFrameId:active.frameId,copy:true});
    const frameId=next.frames.at(-1).id;
    next=writeAnimationCel(next,frameId,active.layerId,{width,height,pixels:r.pixels});
    added.push({name:r.name,frameId});
  }
  return {animation:next,active:{...active,frameId:added[0].frameId},result:{type:op.type,changed:true,start:frames.length,count:added.length,assets:added,
    quality:auditAssets(next,{...active,frameId:added[0].frameId},profile,null,added.length).items}};
}

// Only aggregate measurements leave the editor. The preview callback stays local.
export function auditAssets(animation,active,profile,preview,limit=16){
  const {width,height,frames,layers}=animation;
  const start=frames.findIndex(f=>f.id===active.frameId);
  const layer=layers.find(l=>l.id===active.layerId);
  if(start<0||!layer?.visible||layer.opacity===0||['normal','music'].includes(layer.role)||width*height>65536)return null;
  const registered=profile&&new Set(profile.palette.map(canonical));
  const items=frames.slice(start,start+Math.min(limit,16)).map((frame,index)=>{
    const {pixels,palette}=getAnimationCelDocument(animation,frame.id,active.layerId);
    const colors=palette.map(c=>alpha(c)==='00'?null:canonical(c));
    const at=i=>colors[pixels[i]]??null;
    const used=new Set(),occupied=new Uint8Array(pixels.length);
    let left=width,top=height,right=-1,bottom=-1;
    for(let i=0;i<pixels.length;i++){
      const c=at(i);
      if(!c)continue;
      occupied[i]=1;used.add(c);
      const x=i%width,y=Math.floor(i/width);
      left=Math.min(x,left);top=Math.min(y,top);
      right=Math.max(x,right);bottom=Math.max(y,bottom);
    }
    let leftRight=0,topBottom=0;
    for(let y=0;y<height;y++)if(at(y*width)!==at(y*width+width-1))leftRight++;
    for(let x=0;x<width;x++)if(at(x)!==at((height-1)*width+x))topBottom++;
    if(!index)preview?.(width,height,at);
    const {specks,pinholes,edgeSpurs,shape}=inspectAlpha(width,height,occupied,index===0);
    const candidates={};
    if(edgeSpurs.count)candidates.edgeSpurs=edgeSpurs;
    if(specks.count)candidates.specks=specks;
    if(pinholes.count)candidates.pinholes=pinholes;
    return {frame:start+index+1,colors:used.size,...candidates,...(shape?{shape}:{}),
      outsidePalette:registered?[...used].filter(c=>!registered.has(c)).length:null,
      margins:used.size?[left,top,width-right-1,height-bottom-1]:null,leftRight,topBottom};
  });
  return {width,height,items,structure:inspectStructure(getAnimationCelDocument(animation,active.frameId,active.layerId))};
}

export function formatAssetAudit(audit){
  const lines=['素材チェック（選択レイヤー・端末内）','余白は左・上・右・下の順。左右差と上下差は端の色が異なる画素数です。継ぎ目の確認目安としてご利用ください。'];
  for(const a of audit.items){
    const palette=a.outsidePalette===null?'':'（作風の登録外 '+a.outsidePalette+'色）';
    const hints=(a.edgeSpurs?'　輪郭の突起候補 '+a.edgeSpurs.count:'')+(a.specks?'　孤立点候補 '+a.specks.count:'')+(a.pinholes?'　穴候補 '+a.pinholes.count:'');
    lines.push(a.frame+'コマ目　'+(a.margins?a.colors+'色'+palette+'　余白 '+a.margins.join('/')+' px　左右差 '+a.leftRight+'・上下差 '+a.topBottom+hints:'空白'));
  }
  return lines.join('\n');
}
