import {supabaseConfig as config} from '../../data/site-config.js?rev=20261004-puzzle-share-1';

export async function listShared(signal){
  const {createGuestAuthAdapter}=await import('../social/guest-auth-adapter.mjs?rev=20261213-my-page-ux-3');
  const session=await createGuestAuthAdapter().getSession();
  if(!session||session.user.is_anonymous)return [];
  const res=await fetch(config.url+'/rest/v1/rpc/draw_project_v2',{
    method:'POST',signal,headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({action:'list',payload:{},expected:0})
  });
  if(!res.ok)throw Error('共有作品を取得できませんでした');
  return (await res.json()).projects;
}

const cache=new Map();
let queue=Promise.resolve();
async function preview(id){
  const {createGuestAuthAdapter}=await import('../social/guest-auth-adapter.mjs?rev=20261213-my-page-ux-3');
  const auth=await createGuestAuthAdapter().getSession();
  if(!auth||auth.user.is_anonymous)throw Error();
  const key=auth.user.id+':'+id,old=cache.get(key);
  const worker=new Worker('/js/creation/shared-preview-worker.mjs?rev=20261212-grid-1',{type:'module'});
  try{
    const result=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error()),18000);
      worker.onerror=()=>{clearTimeout(timeout);reject(Error());};
      worker.onmessage=e=>{clearTimeout(timeout);e.data?resolve(e.data):reject(Error());};
      worker.postMessage({url:config.url,apikey:config.publishableKey,token:auth.access_token,id,expected:old?.revision||0});
    });
    const sample=result.sample||old?.sample;
    if(!sample)throw Error();
    cache.delete(key);cache.set(key,{sample,revision:result.revision});
    if(cache.size>60)cache.delete(cache.keys().next().value);
    return sample;
  }finally{worker.terminate();}
}
export function sharedItems(rooms,onOpen){
  return rooms.map(room=>{
    const summary={name:room.title||'共有作品'};
    let work;
    return {projectId:'shared:'+room.id,summary,sharedRoom:room,
      openShared:()=>onOpen(room),
      thumbnailFor(card){
        if(!work){
          work=queue.then(async()=>{
            if(!card.isConnected||!card.closest('dialog[open]'))return;
            summary.thumbnail=await preview(room.id);
            return summary.thumbnail;
          }).finally(()=>{work=null;});
          queue=work.catch(()=>{});
        }
        return work;
      }
    };
  });
}
