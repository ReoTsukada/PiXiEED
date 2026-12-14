import { createToolProjectStore } from './tool-project-store.mjs?rev=20261116-normal-release-2';
import { mountProjectGallery, createProjectPanelAd } from './project-gallery.mjs?rev=20261212-grid-1';
import { mountProjectManagerAd } from '../ads/project-manager-ad.mjs?rev=20261128-gallery-three-rows-1';
import { projectGalleryAdConfig } from '../../data/project-gallery-ad-config.mjs?rev=20261206-chooser-empty-ad-1';

/** Return whether every saved item has a display-ready RGB preview. */
export function hasCompleteProjectArtwork(projects) {
  if (!Array.isArray(projects) || projects.length === 0) return false;
  return projects.every(project => {
    const sample = project?.summary?.thumbnail;
    const width = sample?.width, height = sample?.height, rgb = sample?.rgb;
    return Number.isFinite(width) && Number.isInteger(width) && width > 0
      && Number.isFinite(height) && Number.isInteger(height) && height > 0
      && ArrayBuffer.isView(rgb) && !(rgb instanceof DataView)
      && Number.isFinite(rgb.length) && rgb.length >= width * height * 3;
  });
}

export function mountProjectStartPicker({ onChoose = () => {}, onCancel = () => {}, signal, includeShared = false, standalone = false } = {}) {
  const dialog = document.createElement('dialog');
  dialog.id = 'project-start-picker';
  dialog.className = 'project-start-picker project-sheet';
  dialog.setAttribute('aria-labelledby', 'project-start-title');

  const header = document.createElement('header');
  header.className = 'project-sheet__heading';
  const title = document.createElement('h2');
  title.id = 'project-start-title';
  title.textContent = '作品を選ぶ';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = '説明へ戻る';
  header.append(title, cancel);
  if(includeShared){
    const account=document.createElement('button');account.type='button';account.title='マイページ';
    account.setAttribute('aria-label','マイページを開く');account.setAttribute('aria-haspopup','dialog');
    account.style.cssText='margin-left:auto;display:grid;place-items:center;min-width:42px;min-height:42px;padding:6px';
    account.innerHTML="<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"9.5\"/><circle cx=\"12\" cy=\"9\" r=\"3\"/><path d=\"M5.5 18.6c1.9-6.1 11.1-6.1 13 0\"/></svg>";
    header.insertBefore(account,cancel);
    account.onclick=async()=>{
      account.disabled=true;
      try{
        const url='/js/creation/draw-account.mjs?rev=20261213-my-page-ux-3';
        const {openDrawAccount}=await import(url);
        if(active()&&await openDrawAccount({signal})&&active()&&dialog.open)void loadRooms();
      }catch{status.textContent='マイページを開けませんでした。';}
      finally{account.disabled=false;}
    };
  }

  const intro = document.createElement('p');
  intro.textContent = '保存済みの作品から選ぶか、新しい作品を始められます。';
  const search = document.createElement('input');
  search.id = 'project-start-search';
  search.type = 'search';
  search.placeholder = '作品を検索';
  search.setAttribute('aria-label', '作品を検索');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const count = document.createElement('p');
  count.className = 'project-start-picker__count';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.id = 'project-start-retry';
  retry.textContent = '再読み込み';
  retry.hidden = true;
  const scroller = document.createElement('div');
  scroller.className = 'project-start-picker__scroller';
  const list = document.createElement('div');
  list.className = 'project-start-picker__list project-list';
  // Keep the first-create action in the gallery without replacing its virtualized list.
  const empty = document.createElement('section');
  empty.className = 'project-start-picker__empty';
  empty.hidden = true;
  empty.setAttribute('aria-labelledby', 'project-start-empty-title');
  const emptyTitle = document.createElement('h3');
  emptyTitle.id = 'project-start-empty-title';
  emptyTitle.className = 'project-start-picker__empty-title';
  emptyTitle.textContent = '最初の作品を作ってみましょう';
  const emptyCopy = document.createElement('p');
  emptyCopy.className = 'project-start-picker__empty-copy';
  emptyCopy.textContent = 'このブラウザーに保存した作品が、ここに並びます。';
  const emptyCreate = document.createElement('button');
  emptyCreate.type = 'button';
  emptyCreate.id = 'project-start-empty-create';
  emptyCreate.className = 'project-start-picker__empty-create';
  emptyCreate.textContent = '最初の作品を作る';
  empty.append(emptyTitle, emptyCopy, emptyCreate);
  const strip=document.createElement('section');
  strip.setAttribute('aria-label','共有キャンバス');
  strip.style.marginBottom='8px';strip.hidden=true;
  scroller.append(strip,empty,list);
  let sharedRequest,rooms=[],localEmpty=false;
  function renderRooms(){
    
    strip.replaceChildren();strip.hidden=true;
    if(localEmpty&&rooms.length){
      empty.hidden=true;
      if(!busy)status.textContent='共有作品を選ぶか、新しく始めてください。';
    }
  }
  async function loadRooms(){
    sharedRequest?.abort();
    const request=sharedRequest=new AbortController();
    const timer=setTimeout(()=>request.abort(),15000);
    try{
      const cards=await import('./shared-project-cards.mjs?rev=20261214-lazy-social-auth-1');
      const result=await cards.listShared(request.signal);
      if(!active()||!dialog.open||request!==sharedRequest)return;
      rooms=result;gallery.setShared(cards.sharedItems(rooms,room=>choose({sharedRoom:room})));renderRooms();
    }catch{
      if(!active()||!dialog.open||request!==sharedRequest)return;
      const again=document.createElement('button');again.type='button';
      again.textContent='共有作品を再読み込み';again.onclick=loadRooms;
      strip.replaceChildren(again);strip.hidden=false;
    }finally{clearTimeout(timer);}
  }
  const actions = document.createElement('div');
  actions.className = 'project-sheet__actions';
  const fresh = document.createElement('button');
  fresh.type = 'button';
  fresh.id = 'project-start-new';
  fresh.textContent = '＋ 新規作成';
  actions.append(fresh);
  const fixedAd = createProjectPanelAd();
  dialog.append(header, fixedAd.frame, intro, search, status, count, retry, scroller, actions);
  document.body.append(dialog);

  let disposed = false, busy = false, epoch = 0, gallery;
  let chooserAd;
  const adState = { settled: false, enoughArtwork: false, emptyState: false, libraryVisible: true };
  const cssHref = '/css/project-workspace.css?rev=20261128-gallery-three-rows-1';
  let css = [...document.querySelectorAll('link[rel="stylesheet"]')].find(link => link.getAttribute('href') === cssHref);
  const ownsCss = !css;
  let cssPromise = null, cssFailed = false, cancelCss = null;
  const active = () => !disposed && !signal?.aborted;
  function hide() { sharedRequest?.abort(); epoch++; chooserAd?.dispose(); chooserAd = undefined; if (dialog.open) dialog.close(); }
  function setBusy(value) { busy = value; fresh.disabled = emptyCreate.disabled = search.disabled = value; gallery.refresh(); }
  async function choose(value) {
    if (!active() || !dialog.open || busy) return;
    chooserAd?.retire('selection');
    setBusy(true);
    status.textContent = '作品を準備しています…';
    try { await onChoose(value); if (active()) hide(); }
    catch (error) { if (active()) status.textContent = error?.message || '作品を開けませんでした。もう一度お試しください。'; }
    finally { if (active()) setBusy(false); }
  }
  gallery = mountProjectGallery({ list, scroller, readOnly: true,
    onOpen: item => void choose({ projectId: item.projectId, revisionId: item.revisionId }),
    isLocked: () => busy,
    onSelection: ({ total, visible }) => { count.textContent = search.value ? `${visible} / ${total}作品` : `${total}作品`; }
  });
  search.addEventListener('focus', () => chooserAd?.retire('search'));
  search.addEventListener('input', () => { chooserAd?.retire('search'); gallery.filter(search.value); scroller.scrollTop = 0; });
  fresh.addEventListener('click', () => void choose(null));
  emptyCreate.addEventListener('click', () => void choose(null));
  function cancelPicker() { if (!active()) return; hide(); onCancel(); }
  cancel.addEventListener('click', cancelPicker);
  dialog.addEventListener('cancel', event => { event.preventDefault(); cancelPicker(); });

  function loadCss() {
    if (!active()) return Promise.reject(new DOMException('作品一覧を閉じました。', 'AbortError'));
    if (css?.sheet) return Promise.resolve();
    if (cssPromise) return cssPromise;
    if (!css || cssFailed && ownsCss) {
      css?.remove();
      css = document.createElement('link'); css.rel = 'stylesheet'; css.href = cssHref;
      cssFailed = false;
    }
    cssPromise = new Promise((resolve, reject) => {
      const finish = error => {
        css.removeEventListener('load', onLoad); css.removeEventListener('error', onError);
        cancelCss = null; cssFailed = Boolean(error); error ? reject(error) : resolve();
      };
      const onLoad = () => finish();
      const onError = () => finish(new Error('作品一覧の表示を読み込めませんでした。再試行してください。'));
      cancelCss = () => finish(new DOMException('作品一覧を閉じました。', 'AbortError'));
      css.addEventListener('load', onLoad, { once: true }); css.addEventListener('error', onError, { once: true });
      if (!css.isConnected) document.head.append(css);
      if (css.sheet) finish();
      else if (cssFailed) onError();
    }).finally(() => { cssPromise = null; });
    return cssPromise;
  }
  async function refresh() {
    if (!active() || !dialog.open) return;
    const version = ++epoch;
    chooserAd?.retire('reload');
    retry.hidden = true;
    empty.hidden = true;
    list.setAttribute('aria-busy', 'true');
    status.textContent = '保存済みの作品を読み込んでいます…';
    try {
      const { projects, errors } = await createToolProjectStore('draw').listProjects();
      if (!active() || !dialog.open || version !== epoch) return;
      gallery.setItems(projects);
      empty.hidden = projects.length > 0 || Boolean(errors?.length);
      status.textContent = errors?.length ? '一部の作品を確認できませんでした。ほかの作品は開けます。' : projects.length ? '続ける作品を選んでください。' : '保存済みの作品はまだありません。新しい作品を始められます。';
      retry.hidden = !errors?.length;
      adState.settled = true;
      adState.enoughArtwork = true;
      adState.emptyState = projects.length === 0 && !errors?.length;
      localEmpty=!projects.length&&!errors?.length;
      if(rooms.length)renderRooms();
      if (!chooserAd && !busy && !search.value && !errors?.length) {
        chooserAd = mountProjectManagerAd({
          dialog, pane: scroller, list, host: fixedAd.host, slot: fixedAd.slot,
          galleryState: adState, config: projectGalleryAdConfig,
          surface: 'chooser', placementKey: 'chooser:fixed'
        });
      }
    } catch (error) {
      if (!active() || !dialog.open || version !== epoch) return;
      status.textContent = '作品一覧を読み込めませんでした。保存内容は変更していません。もう一度お試しください。';
      retry.hidden = false;
    } finally { if (active() && version === epoch) list.setAttribute('aria-busy', 'false'); }
  }
  retry.addEventListener('click', () => void refresh());
  async function show() {
    if (!active()) return;
    const version = ++epoch;
    await loadCss();
    if (!active() || version !== epoch) return;
    search.value = ''; gallery.filter('');
    if (!dialog.open) {
      if (standalone) {
        // Keep the chooser out of the browser top layer so the provider can
        // display its own dialog above it.
        Object.assign(dialog.style, { position: 'fixed', inset: '0', margin: 'auto', zIndex: '90' });
        dialog.show();
      } else dialog.showModal();
    }
    // Do not open the phone keyboard before the user chooses to search.
    fresh.focus({ preventScroll: true });
    rooms=[];gallery.setShared([]);localEmpty=false;strip.hidden=true;strip.replaceChildren();
    if(includeShared)void loadRooms();
    void refresh();
  }
  function dispose() {
    if (disposed) return;
    disposed = true; epoch++; sharedRequest?.abort();
    chooserAd?.dispose(); chooserAd = undefined;
    signal?.removeEventListener('abort', dispose);
    cancelCss?.();
    gallery.dispose();
    dialog.close(); dialog.remove();
    if (ownsCss) css?.remove();
  }
  signal?.addEventListener('abort', dispose, { once: true });
  return { show, hide, dispose };
}
