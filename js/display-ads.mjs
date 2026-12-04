import { displayAdConfig } from '../data/site-config.js?rev=20261008-map-detail-1';
import { drawMobileAnchorConfig } from '../data/draw-display-ad-config.mjs';

// Explicit page ownership prevents accidental ads in editors, private pages or embedded tools.
const placements = new Map([
  ['home', ['/', '/welcome/']], ['tools', ['/tools/']], ['info', ['/about/', '/guide/', '/events/', '/glossary/']],
  ['learn', ['/learn/pixel-circle/', '/learn/pixel-art-blurry/', '/learn/mug-thickness/']],
  ['stores', ['/stores/']], ['store-detail', ['/stores/ecowashcafe-nakanoshima.html']],
  ['map-detail', ['/globe/']],
  ['camera-result', ['/pixel-camera.html']], ['draw-result', ['/draw/']],
  ['audio-result', ['/audio/']], ['jigsaw-result', ['/jigsaw/']],
  ['spot-result', ['/play/spot-difference/']], ['find-result', ['/play/hidden-object/']]
]);
const mounted = new WeakSet();
const loaders = new WeakMap();
const flowPlacements = new Set(['home', 'tools', 'info', 'learn', 'stores', 'store-detail']);

// The chooser may own the first SDK request before Draw is mounted. Configure
// its permitted mobile overlay at insertion time; never patch an executed SDK.
function allowsDrawMobileAnchor(doc, win, client) {
  try {
    const loc = win.location;
    const width = Number(win.innerWidth), height = Number(win.innerHeight);
    if (!drawMobileAnchorConfig.enabled || client !== drawMobileAnchorConfig.unit.client
        || !drawMobileAnchorConfig.productionOrigins.includes(loc?.origin) || loc.protocol !== 'https:'
        || !['/tools/start/draw/', '/draw/', '/draw/editor.html'].includes(loc.pathname)
        || loc.hash || win.top !== win.self || doc.visibilityState !== 'visible' || doc.fullscreenElement
        || !Number.isFinite(width) || !Number.isFinite(height) || width < 320 || width > 1000 || height < 620) return false;
    const viewport = win.visualViewport;
    if (viewport && (viewport.scale !== 1 || viewport.offsetTop !== 0 || viewport.offsetLeft !== 0
        || viewport.width < 320 || viewport.height < 620)) return false;
    const params = new URLSearchParams(loc.search);
    const allowed = { workspace: '1', runtime: 'direct', mode: 'draw' };
    if (loc.search && !params.size) return false;
    if ([...params].some(([key, value]) => !(key in allowed) || value !== allowed[key] || params.getAll(key).length !== 1)
        || params.has('mode') && params.size !== 3 || params.has('runtime') && !params.has('workspace')) return false;
    if (doc.querySelector?.('[data-private-view], [data-project-workspace], [data-project-editor], .tool-embed--expanded')) return false;
    const state = win.history?.state;
    return !state || !['projectWorkspaceSelection', 'privateView', 'pxd', 'pxdRevision', 'pxdImage',
      'modePxd', 'modePxdRevision', 'modePxdImage', 'modeProjectTool', 'mcpEndpoint', 'connectionId',
      'pairingCode', 'sessionId', 'accessToken', 'browserToken', 'auth', 'code', 'token']
      .some(key => Boolean(state[key]));
  } catch { return false; }
}

export function getAdsenseLoader(doc, win, client) {
  let state = loaders.get(doc);
  if (state) return state;
  const source = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  const script = doc.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]') || doc.createElement('script');
  state = { script, failed: false, errors: new Set() };
  loaders.set(doc, state);
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.addEventListener('error', () => {
    state.failed = true;
    for (const onError of [...state.errors]) onError();
    state.errors.clear();
  }, { once: true });
  if (!script.isConnected) {
    if (allowsDrawMobileAnchor(doc, win, client)) {
      script.setAttribute('data-overlays', 'collapsed-bottom');
      script.setAttribute('data-draw-mobile-anchor', 'true');
    }
    script.src = source;
    doc.head.append(script);
  }
  return state;
}

export function resolveDisplayAd(config, key, pathname) {
  const path = String(pathname || '').replace(/\/index\.html$/, '/');
  if (!placements.get(key)?.includes(path)) return null;
  const slot = config?.slots?.[key];
  if (typeof slot !== 'string' || !/^\d{6,20}$/.test(slot.trim())) return null;
  if (!/^ca-pub-\d{16}$/.test(config?.client || '')) return null;
  return { client: config.client, slot: slot.trim() };
}

/** Prepare the explicitly declared flow-layout units; blank configuration stays untouched. */
export function mountDisplayAds({ root = document, win = window, config = displayAdConfig, canMount = () => true } = {}) {
  if (win.top !== win.self || !['http:', 'https:'].includes(win.location.protocol)) return () => {};
  const doc = root.ownerDocument || root;
  const pathname = win.location.pathname;
  const cleanups = [];
  for (const node of root.querySelectorAll('[data-display-ad]')) {
    if (mounted.has(node)) continue;
    if (node.dataset.displayAd === 'learn'
        && !['https://pixieed.jp', 'https://www.pixieed.jp'].includes(win.location.origin)) continue;
    const resolved = resolveDisplayAd(config, node.dataset.displayAd, pathname);
    if (!resolved) { node.hidden = true; continue; }
    const inner = node.querySelector('.px-display-ad__inner');
    if (!inner) continue;
    // A full-screen result may omit this unit before any request when it cannot fit safely.
    if (!canMount(node)) continue;
    let reportArticleStage;
    if (node.dataset.displayAd === 'learn') {
      const section = node.closest('main')?.querySelector('[data-learn-ad-break]');
      const position = section && Math.random() < 0.5 ? 'section' : 'end';
      if (position === 'section') section.before(node);
      node.dataset.adPosition = position;
      const analytics = import('./site-analytics.mjs?rev=20261007-safe-analytics-1').catch(() => null);
      const reported = new Set();
      reportArticleStage = stage => {
        if (reported.has(stage)) return;
        reported.add(stage);
        void analytics.then(module => module?.trackSiteEvent('learn_ad_layout', { ad_position: position, ad_stage: stage }));
      };
      reportArticleStage('assigned');
    }
    mounted.add(node);
    const unit = doc.createElement('ins');
    unit.className = 'adsbygoogle px-display-ad__unit';
    unit.style.display = 'block';
    unit.dataset.adClient = resolved.client;
    unit.dataset.adSlot = resolved.slot;
    unit.dataset.fullWidthResponsive = 'false';
    inner.append(unit);
    node.dataset.adState = 'ready';
    node.hidden = false;

    let queued = false;
    let requestObserver;
    let sizeObserver;
    let visibilityObserver;
    let emptyObserver;
    let statusObserver;
    let loader;
    let disposed = false;
    let requestTimeout;
    function dispose() {
      disposed = true;
      if (requestTimeout) win.clearTimeout(requestTimeout);
      requestObserver?.disconnect();
      sizeObserver?.disconnect();
      visibilityObserver?.disconnect();
      emptyObserver?.disconnect();
      statusObserver?.disconnect();
      loader?.errors.delete(markEmpty);
      doc.removeEventListener('visibilitychange', onVisible);
    }
    function collapseEmpty() {
      // Filled creatives, including Google's optimized unfilled units, must remain untouched.
      if (['filled', 'unfill-optimized'].includes(unit.dataset.adStatus)) { dispose(); return; }
      if (node.hasAttribute('data-ad-reserve')) {
        node.dataset.adState = 'empty';
        requestObserver?.disconnect();
        sizeObserver?.disconnect();
        visibilityObserver?.disconnect();
        emptyObserver?.disconnect();
        loader?.errors.delete(markEmpty);
        doc.removeEventListener('visibilitychange', onVisible);
        return;
      }
      node.hidden = true;
      node.dataset.adState = 'empty';
      requestObserver?.disconnect();
      sizeObserver?.disconnect();
      visibilityObserver?.disconnect();
      emptyObserver?.disconnect();
      loader?.errors.delete(markEmpty);
      doc.removeEventListener('visibilitychange', onVisible);
      // Keep the status observer so a later Google-optimized fill is never hidden.
    }
    function markEmpty() {
      if (['filled', 'unfill-optimized'].includes(unit.dataset.adStatus)) return;
      if (requestTimeout) win.clearTimeout(requestTimeout);
      node.dataset.adState = 'unfilled';
      const bounds = node.getBoundingClientRect();
      if (bounds.bottom <= 0 || bounds.top >= win.innerHeight) { collapseEmpty(); return; }
      // Do not move buttons beneath the user's finger: collapse after this area leaves view.
      if (!emptyObserver && win.IntersectionObserver) {
        emptyObserver = new win.IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.target === node && !entry.isIntersecting)) collapseEmpty();
        });
        emptyObserver.observe(node);
      }
    }
    function request() {
      if (disposed || queued || node.hidden || doc.visibilityState === 'hidden' || unit.getBoundingClientRect().width <= 0) return;
      if (flowPlacements.has(node.dataset.displayAd)) {
        const style = win.getComputedStyle?.(node);
        const rects = node.getClientRects?.();
        if ((rects && !rects.length) || ['hidden', 'collapse'].includes(style?.visibility)) return;
      }
      queued = true;
      sizeObserver?.disconnect();
      visibilityObserver?.disconnect();
      node.dataset.adState = 'requested';
      reportArticleStage?.('requested');
      requestObserver?.disconnect();
      try {
        loader = getAdsenseLoader(doc, win, resolved.client);
        if (loader.failed) { markEmpty(); return; }
        loader.errors.add(markEmpty);
        if (node.dataset.displayAd === 'learn') requestTimeout = win.setTimeout(markEmpty, 15000);
        (win.adsbygoogle = win.adsbygoogle || []).push({});
      }
      catch { markEmpty(); }
    }
    function onVisible() {
      if (!disposed && doc.visibilityState !== 'hidden' && !queued) {
        const bounds = node.getBoundingClientRect();
        if (bounds.top < win.innerHeight + 240 && bounds.bottom > -240) request();
      }
    }
    function requestIfNear() {
      if (disposed || queued || doc.visibilityState === 'hidden') return;
      const bounds = node.getBoundingClientRect();
      if (bounds.top < win.innerHeight + 240 && bounds.bottom > -240) request();
    }
    statusObserver = new win.MutationObserver(() => {
      if (unit.dataset.adStatus === 'unfilled') { reportArticleStage?.('unfilled'); markEmpty(); }
      else if (['filled', 'unfill-optimized'].includes(unit.dataset.adStatus)) {
        if (unit.dataset.adStatus === 'filled') reportArticleStage?.('filled');
        node.hidden = false;
        node.dataset.adState = 'filled'; dispose();
      }
    });
    statusObserver.observe(unit, { attributes: true, attributeFilter: ['data-ad-status'] });
    doc.addEventListener('visibilitychange', onVisible);
    if (flowPlacements.has(node.dataset.displayAd)) {
      if (win.ResizeObserver) {
        sizeObserver = new win.ResizeObserver(requestIfNear);
        sizeObserver.observe(node);
      }
      if (win.MutationObserver && node.parentElement) {
        visibilityObserver = new win.MutationObserver(requestIfNear);
        for (let ancestor = node; ancestor; ancestor = ancestor.parentElement) {
          visibilityObserver.observe(ancestor, { attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
        }
      }
    }
    if (win.IntersectionObserver) {
      requestObserver = new win.IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.target === node && entry.isIntersecting)) request();
      }, { rootMargin: '240px 0px' });
      requestObserver.observe(node);
    } else request();
    cleanups.push(dispose);
  }
  return () => { for (const dispose of cleanups) dispose(); };
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') mountDisplayAds();
