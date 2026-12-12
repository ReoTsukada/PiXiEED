import {supabaseConfig as config} from '../../data/site-config.js?rev=20261004-puzzle-share-1';
import {createGuestAuthAdapter} from '../social/guest-auth-adapter.mjs';

export async function listShared(signal){
  const session=await createGuestAuthAdapter().getSession();
  if(!session||session.user.is_anonymous)return [];
  const res=await fetch(config.url+'/rest/v1/rpc/draw_project_v2',{
    method:'POST',signal,headers:{apikey:config.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({action:'list',payload:{},expected:0})
  });
  if(!res.ok)throw Error('共有作品を取得できませんでした');
  return (await res.json()).projects;
}

export function renderShared(strip,rooms,search,onOpen){
    strip.replaceChildren();
    const term=search?.hidden?'':search?.value.trim().toLowerCase();
    const visible=rooms.filter(p=>!term||p.title?.toLowerCase().includes(term));
    if(!visible.length)return;
    const label=document.createElement('strong');
    label.style.cssText='font:600 12px sans-serif;color:#86e5d6';
    label.textContent='共有キャンバス · '+visible.length;
    const row=document.createElement('div');
    row.style.cssText='display:flex;gap:8px;overflow-x:auto;padding:6px 0;scroll-snap-type:x proximity';
    for(const p of visible){
      const card=document.createElement('button');
      card.type='button';
      card.style.cssText='display:grid;grid-template-columns:20px minmax(0,1fr);gap:4px 8px;align-items:center;flex:0 0 min(180px,78%);padding:9px 10px;background:#103f3d;color:white;border:1px solid #499e92;border-radius:12px;text-align:left;scroll-snap-align:start';
      const holder=document.createElement('span');holder.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="7" r="3"/><circle cx="17" cy="8" r="2.5"/><path d="M2 20v-2a6 6 0 0 1 12 0v2m1-7q7 0 7 7"/></svg>';
      const icon=holder.firstElementChild;icon.setAttribute('width','18');icon.setAttribute('height','18');
      icon.style.cssText='grid-row:1/3;color:#86e5d6';icon.setAttribute('aria-hidden','true');
      const title=document.createElement('strong'),role=document.createElement('small');
      title.textContent=p.title||'共有作品';title.style.cssText='font:bold 13px sans-serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      role.textContent=(p.owner?'自分の作品':'参加中')+(p.active?' · 接続中':'');
      role.style.cssText='color:#a7f2e6;font:11px sans-serif';
      card.title=title.textContent+'（共有キャンバス）';
      card.onclick=()=>onOpen(p);
      card.append(icon,title,role);row.append(card);
    }
    strip.append(label,row);
  }
