import { getAdsenseLoader } from '../display-ads.mjs?rev=20261205-display-ad-boundary-1';
import { toolTopDisplayAdConfig } from '../../data/draw-display-ad-config.mjs';

const CLIENT = /^ca-pub-\d{16}$/;
const SLOT = /^\d{6,20}$/;
// The Draw route owns the shared workspace, so it may open directly into any
// of its three modes. Dedicated legacy routes remain restricted to themselves.
const PATH_MODES = Object.freeze({
  '/tools/start/draw/': new Set(['draw', 'audio', 'camera']),
  '/tools/start/audio/': new Set(['audio']),
  '/tools/start/camera/': new Set(['camera']),
});
const ATTEMPT = Symbol.for('pixieed.tool-top-display-ad.attempt.v1');
const CSS_HREF = '/css/tool-top-display-ad.css?rev=20261207-tool-top-ad-2';
const listen = (node, type, fn, options) => {
  node?.addEventListener?.(type, fn, options);
  return () => node?.removeEventListener?.(type, fn, options);
};
const topLevel = win => { try { return win.top === win.self; } catch { return false; } };
const mobileViewport = win => Number(win?.innerWidth) < 768
  || win?.matchMedia?.('(pointer: coarse)')?.matches === true;

function safeDirectSearch(search, allowedModes) {
  try {
    const params = new URLSearchParams(search || '');
    if (!params.has('workspace') || params.getAll('workspace').length !== 1 || params.get('workspace') !== '1'
        || !params.has('runtime') || params.getAll('runtime').length !== 1 || params.get('runtime') !== 'direct') return false;
    const allowed = new Set(['workspace', 'runtime', 'mode', 'social', 'pxd', 'pxdRevision', 'new']);
    for (const key of params.keys()) {
      if (params.getAll(key).length !== 1 || !allowed.has(key)) return false;
      const value = params.get(key);
      if (key === 'social' && value !== '1') return false;
      if (key === 'mode' && !allowedModes.has(value)) return false;
      if (key === 'new' && value !== '1') return false;
      if (key === 'pxd' && !/^project-[0-9a-f-]+$/i.test(value)) return false;
      if (key === 'pxdRevision' && !/^revision-[0-9a-f-]+$/i.test(value)) return false;
    }
    return params.has('pxd') === params.has('pxdRevision');
  } catch { return false; }
}

export function isToolTopDisplayAdEligible({ doc = globalThis.document, win = globalThis.window,
  config = toolTopDisplayAdConfig } = {}) {
  const loc = win?.location;
  const allowedModes = PATH_MODES[loc?.pathname];
  const unit = config?.unit;
  if (!allowedModes || !config?.enabled || unit?.verifiedActive !== true || unit?.format !== 'display'
      || unit?.placement !== 'in-flow-top' || !CLIENT.test(unit?.client || '') || !SLOT.test(String(unit?.slot || ''))
      || !config.productionOrigins?.includes(loc?.origin) || loc?.protocol !== 'https:' || !topLevel(win)
      || !safeDirectSearch(loc?.search, allowedModes) || loc?.hash || doc?.visibilityState === 'hidden'
      || doc?.fullscreenElement || mobileViewport(win) || Number(win?.innerWidth) < 320
      || doc?.documentElement?.dataset?.toolDirect !== 'work'
      || !doc?.body?.classList?.contains?.('creation-editor')
      || !['draw', 'audio', 'camera'].includes(doc.body.dataset.creationMode)
      || doc.querySelector?.('[data-private-view], .tool-embed--expanded')) return false;
  const history = win.history?.state;
  if (history && ['privateView', 'mcpEndpoint', 'connectionId', 'pairingCode', 'sessionId', 'accessToken', 'browserToken', 'auth', 'code', 'token']
      .some(key => Boolean(history[key]))) return false;
  return true;
}

function ensureStylesheet(doc) {
  let link = doc.querySelector(`link[rel="stylesheet"][href="${CSS_HREF}"]`);
  if (link?.sheet) return Promise.resolve(link);
  if (!link) {
    link = doc.createElement('link'); link.rel = 'stylesheet'; link.href = CSS_HREF;
    link.dataset.toolTopAdStyle = 'true';
  }
  return new Promise((resolve, reject) => {
    link.addEventListener('load', () => resolve(link), { once: true });
    link.addEventListener('error', () => reject(new Error('広告枠の表示スタイルを読み込めません。')), { once: true });
    if (!link.isConnected) doc.head.append(link);
    if (link.sheet) resolve(link);
  });
}

/** One ordinary display unit in the direct editor's exact-height top row; never auto-refreshes. */
export function mountToolTopDisplayAd({ doc = globalThis.document, win = globalThis.window,
  config = toolTopDisplayAdConfig, loadAdsense = getAdsenseLoader } = {}) {
  if (!doc?.body || !win || !isToolTopDisplayAdEligible({ doc, win, config }) || doc[ATTEMPT]) return () => {};
  Object.defineProperty(doc, ATTEMPT, { value: true });
  const width = Number(win.innerWidth) >= 300 ? 300 : 234;
  const height = width === 300 ? 50 : 60;
  const rowHeight = height + 12;
  const state = { disposed: false, settled: false, timer: 0, observer: null, loader: null, errors: null, onError: null, host: null, ins: null };
  const cleanups = [];
  const clear = () => { if (state.timer) { win.clearTimeout(state.timer); state.timer = 0; } };
  const removeHost = () => {
    state.host?.remove(); state.host = null;
    delete doc.documentElement.dataset.toolTopAdSpace;
    doc.documentElement.style.removeProperty('--tool-top-ad-row-height');
  };
  const cleanup = () => {
    if (state.disposed) return;
    state.disposed = true; clear(); state.observer?.disconnect();
    state.loader?.errors?.delete?.(state.onError);
    for (const release of cleanups.splice(0)) { try { release(); } catch {} }
    removeHost();
  };
  cleanups.push(listen(win, 'resize', () => { if (mobileViewport(win)) cleanup(); }, { passive: true }));
  const fail = () => { if (!state.settled) { state.settled = true; cleanup(); } };
  const mark = () => {
    if (state.disposed || !state.ins) return;
    const status = state.ins.dataset.adStatus;
    if (status === 'filled' || status === 'unfill-optimized') {
      state.settled = true; clear(); state.host.dataset.adState = 'filled';
    } else if (status === 'unfilled') fail();
  };
  const request = () => {
    if (state.disposed || !isToolTopDisplayAdEligible({ doc, win, config })) { fail(); return; }
    if (doc.querySelector('dialog[open]')) { state.timer = win.setTimeout(request, 500); return; }
    try {
      state.loader = loadAdsense(doc, win, config.unit.client);
      if (!state.loader || state.loader.failed || !state.loader.script?.addEventListener) { fail(); return; }
      state.onError = fail; state.loader.errors?.add?.(fail);
      const onLoad = () => {
        if (state.disposed || state.ins) return;
        clear();
        if (!isToolTopDisplayAdEligible({ doc, win, config }) || doc.querySelector('dialog[open]')) { fail(); return; }
        state.ins = doc.createElement('ins'); state.ins.className = 'adsbygoogle tool-top-display-ad__unit';
        state.ins.style.setProperty('display', 'block', 'important');
        state.ins.style.width = `${width}px`; state.ins.style.height = `${height}px`;
        state.ins.dataset.adClient = config.unit.client; state.ins.dataset.adSlot = String(config.unit.slot);
        state.ins.dataset.fullWidthResponsive = 'false'; state.host.querySelector('.tool-top-display-ad__slot').append(state.ins);
        state.observer = typeof win.MutationObserver === 'function'
          ? new win.MutationObserver(mark) : null;
        state.observer?.observe(state.ins, { attributes: true, attributeFilter: ['data-ad-status'] });
        state.host.dataset.adState = 'requested';
        try { win.adsbygoogle ||= []; win.adsbygoogle.push({}); }
        catch { fail(); return; }
        state.timer = win.setTimeout(() => { mark(); if (!state.settled) fail(); }, 15000);
      };
      state.loader.script.addEventListener('load', onLoad, { once: true });
      state.loader.script.addEventListener('error', fail, { once: true });
      state.timer = win.setTimeout(() => { if (!state.ins) fail(); }, 15000);
      if (['loaded', 'complete'].includes(state.loader.script.readyState)
          || win.adsbygoogle && win.adsbygoogle.push !== Array.prototype.push) onLoad();
    } catch { fail(); }
  };
  const start = async () => {
    try {
      await ensureStylesheet(doc);
      if (state.disposed || !isToolTopDisplayAdEligible({ doc, win, config })) { cleanup(); return; }
      state.host = doc.createElement('aside'); state.host.className = 'tool-top-display-ad';
      state.host.dataset.adState = 'loading'; state.host.setAttribute('aria-label', '広告');
      state.host.style.setProperty('--tool-top-ad-height', `${height}px`);
      state.host.style.setProperty('--tool-top-ad-width', `${width}px`);
      state.host.style.setProperty('--tool-top-ad-row-height', `${rowHeight}px`);
      doc.documentElement.style.setProperty('--tool-top-ad-row-height', `${rowHeight}px`);
      const label = doc.createElement('span'); label.className = 'tool-top-display-ad__label'; label.textContent = '広告';
      const slot = doc.createElement('div'); slot.className = 'tool-top-display-ad__slot';
      state.host.append(label, slot); doc.body.insertBefore(state.host, doc.body.firstChild);
      doc.documentElement.dataset.toolTopAdSpace = 'true';
      state.timer = win.setTimeout(request, 300);
    } catch { cleanup(); }
  };
  cleanups.push(listen(win, 'pagehide', event => { if (!event.persisted) cleanup(); }, { once: true }));
  void start();
  return cleanup;
}

/** Mount after the direct editor has settled; one ad request per document. */
export function mountToolTopDisplayAdWhenReady(options = {}) {
  const doc = options.doc ?? globalThis.document, win = options.win ?? globalThis.window;
  if (!doc || !win) return () => {};
  let stopped = false, timer = 0, mountedCleanup = null;
  const attempt = () => {
    timer = 0;
    if (stopped) return;
    if (!isToolTopDisplayAdEligible({ doc, win, config: options.config ?? toolTopDisplayAdConfig })) return;
    if (doc.querySelector('dialog[open]')) { timer = win.setTimeout(attempt, 500); return; }
    mountedCleanup = mountToolTopDisplayAd({ ...options, doc, win });
  };
  timer = win.setTimeout(attempt, 300);
  return () => { stopped = true; if (timer) win.clearTimeout(timer); mountedCleanup?.(); };
}

function bootDirectToolAd() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const doc = document, win = window;
  if (doc[ATTEMPT]) return;
  let observer;
  const attempt = () => {
    if (doc[ATTEMPT] || !isToolTopDisplayAdEligible({ doc, win })) return;
    if (doc.querySelector('dialog[open]')) return;
    observer?.disconnect();
    mountToolTopDisplayAd({ doc, win });
  };
  if (typeof win.MutationObserver === 'function') {
    observer = new win.MutationObserver(attempt);
    observer.observe(doc.documentElement, { subtree: true, attributes: true,
      attributeFilter: ['class', 'data-creation-mode', 'data-tool-direct', 'open'] });
  }
  attempt();
  win.addEventListener('pagehide', () => observer?.disconnect(), { once: true });
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') bootDirectToolAd();
