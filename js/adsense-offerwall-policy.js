/** Site-owned entry gate for Google's provider-controlled Offerwall. */
(() => {
  // Offerwall runs at eligible, fresh tool entries. Display ads and consent remain independent.
  const OFFERWALL_ENABLED = true;
  const OFFERWALL_COOLDOWN_KEY = 'pixieed:offerwall:last-opportunity:v1';
  const OFFERWALL_COOLDOWN_MS = 12 * 60 * 60 * 1000;
  const START_PATHS = [
    '/tools/start/draw/', '/tools/start/audio/',
    '/tools/start/spot-difference/', '/tools/start/hidden-object/',
    '/tools/start/jigsaw/', '/tools/start/convert/',
  ];
  const OUTPUT_PATHS = ['/tools/start/convert/', '/output/work/', '/output/work/index.html'];
  const MODE_BY_PATH = Object.freeze({
    '/tools/start/draw/': 'draw',
    '/tools/start/audio/': 'audio',
  });
  if (window.top !== window.self) return;

  const startPath = window.location?.pathname;
  const isConverterStart = OUTPUT_PATHS.includes(startPath);
  const converterReferrerSafe = () => {
    if (!isConverterStart) return true;
    const referrer = String(document.referrer || '');
    if (!referrer) return true;
    try {
      const url = new URL(referrer);
      return ['http:', 'https:'].includes(url.protocol)
        && !url.search && !url.hash && !/[?#]/.test(referrer);
    } catch { return false; }
  };
  const isGoogleOfferwallPreviewSearch = (params) => {
    if (!isConverterStart) return false;
    const keys = [...params.keys()];
    return keys.length === 2
      && params.getAll('fc').length === 1 && params.get('fc') === 'alwaysshow'
      && params.getAll('fctype').length === 1 && params.get('fctype') === 'monetization';
  };
  // Start a 12-hour quiet period when an eligible Offerwall opportunity is released.
  // Keep this decision fixed for the document and allow Google's explicit preview URL.
  const offerwallCoolingDownAtEntry = (() => {
    if (isGoogleOfferwallPreviewSearch(new URLSearchParams(window.location?.search || ''))) return false;
    try {
      const last = Number(window.localStorage?.getItem(OFFERWALL_COOLDOWN_KEY));
      const elapsed = Date.now() - last;
      return Number.isFinite(last) && last > 0 && elapsed >= 0 && elapsed < OFFERWALL_COOLDOWN_MS;
    } catch { return false; }
  })();
  const freshInitialSearch = (search) => {
    const params = new URLSearchParams(search || '');
    if (isGoogleOfferwallPreviewSearch(params)) return true;
    if (isConverterStart) {
      const allowed = { workspace: ['1'], social: ['1'], entry: ['1'], mode: ['convert'], text: ['input', 'output'] };
      return [...params.keys()].every(key => params.getAll(key).length === 1 && Array.isArray(allowed[key]) && allowed[key].includes(params.get(key)));
    }
    for (const key of params.keys()) {
      if (!['workspace', 'social'].includes(key) || params.getAll(key).length !== 1 || params.get(key) !== '1') return false;
    }
    return true;
  };
  const mode = MODE_BY_PATH[startPath] || null;
  const hasConverterRecoveryHistory = () => isConverterStart && [
    'pixieedConversionRecovery', 'pixieedConversionRecoveryPrevious', 'pixieedConversionRecoveryPaused'
  ].some(key => Object.prototype.hasOwnProperty.call(window.history?.state || {}, key));
  const initialHistoryFresh = isConverterStart || (window.history?.state?.pixieedWorkspace !== true
    && window.history?.state?.projectWorkspaceSelection !== true
    && window.history?.state?.toolStartActive !== true
    && !hasConverterRecoveryHistory());
  const initialEntryFresh = OFFERWALL_ENABLED && !offerwallCoolingDownAtEntry && window.location?.protocol === 'https:'
    && window.location?.origin === 'https://pixieed.jp'
    && (START_PATHS.includes(startPath) || isConverterStart)
    && !window.location.hash
    && freshInitialSearch(window.location.search)
    && converterReferrerSafe()
    && initialHistoryFresh;

  let retired = false;
  let setupReady = false;
  let state = initialEntryFresh ? 'pending' : 'denied';
  let readySearch = null;
  const listeners = new Set();

  // A direct host may append only these runtime-owned keys after it captured a
  // fresh initial URL. Pointers, ids, unknown keys, and hashes remain denied.
  const knownInternalSearch = (search) => {
    const params = new URLSearchParams(search || '');
    const allowed = new Set(['workspace', 'social', 'runtime', 'mode', 'modeProjectTool']);
    let hasInternal = false;
    for (const key of params.keys()) {
      if (!allowed.has(key) || params.getAll(key).length !== 1) return false;
      const value = params.get(key);
      if (key === 'workspace' || key === 'social') {
        if (value !== '1') return false;
      } else if (key === 'runtime') {
        if (value !== 'direct') return false;
        hasInternal = true;
      } else if (key === 'mode' || key === 'modeProjectTool') {
        if (!mode || value !== mode) return false;
        hasInternal = true;
      }
    }
    return hasInternal;
  };
  const currentRouteSafe = () => window.location?.protocol === 'https:'
    && window.location?.origin === 'https://pixieed.jp'
    && window.location.pathname === startPath
    && (START_PATHS.includes(startPath) || isConverterStart)
    && !window.location.hash
    && converterReferrerSafe()
    && initialHistoryFresh;
  // Eligible Draw entry documents always navigate before editing or restoring.
  let isolatedDrawPath = null;
  const safeDrawEntry = path => window.location.origin === 'https://pixieed.jp'
    && window.location.pathname === path
    && (!window.location.search || window.location.search === '?fc=alwaysshow&fctype=monetization')
    && !window.location.hash
    && !window.history?.state;
  const isEligible = () => {
    if (isolatedDrawPath) return OFFERWALL_ENABLED && !offerwallCoolingDownAtEntry && !retired && safeDrawEntry(isolatedDrawPath);
    if (!OFFERWALL_ENABLED || retired || !setupReady) return false;
    if (!currentRouteSafe() || (isConverterStart ? !freshInitialSearch(window.location.search)
        : window.location.search !== readySearch && !knownInternalSearch(window.location.search))) {
      retire();
      return false;
    }
    return true;
  };
  const notify = () => {
    const eligible = isEligible();
    if (!eligible && state === 'eligible') state = 'denied';
    if (eligible && !cooldownRecorded) {
      try { window.localStorage?.setItem(OFFERWALL_COOLDOWN_KEY, String(Date.now())); cooldownRecorded = true; }
      catch { /* Storage restrictions must not block the Offerwall. */ }
    }
    for (const listener of [...listeners]) {
      try { listener({ eligible, state }); } catch { /* Isolate optional subscribers. */ }
    }
  };
  let cooldownRecorded = false;
  const retire = () => {
    if (retired) return;
    retired = true;
    setupReady = false;
    state = 'denied';
    notify();
  };
  const ready = (options = {}) => {
    if (!OFFERWALL_ENABLED || retired || state !== 'pending') return false;
    if ((options?.fresh !== true || (isConverterStart && options?.output !== true)) || !initialEntryFresh || !currentRouteSafe()
        || !(freshInitialSearch(window.location.search) || knownInternalSearch(window.location.search))) {
      retire();
      return false;
    }
    setupReady = true;
    readySearch = window.location.search;
    state = 'eligible';
    notify();
    return isEligible();
  };

  function allowIsolatedDrawEntry(path) {
    if (!OFFERWALL_ENABLED || offerwallCoolingDownAtEntry || isolatedDrawPath || retired || !safeDrawEntry(path)) return false;
    isolatedDrawPath = path;
    window.addEventListener('pagehide', retire, { once: true });
    window.addEventListener('popstate', retire, { once: true });
    window.addEventListener('hashchange', retire, { once: true });
    notify();
    return true;
  }

  window.__PIXIEED_OFFERWALL_ENTRY__ = Object.freeze({
    ready,
    retire,
    isEligible,
    allowIsolatedDrawIntro: () => allowIsolatedDrawEntry('/draw/intro/'),
    allowIsolatedDrawChooser: () => allowIsolatedDrawEntry('/tools/start/draw/'),
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      listeners.add(listener);
      try { listener({ eligible: isEligible(), state }); } catch { /* Isolate optional subscribers. */ }
      return () => listeners.delete(listener);
    },
  });

  if (initialEntryFresh) {
    const retireOnWork = (event) => {
      if (isConverterStart) return; // One page-entry opportunity; settings/downloads do not rearm it.
      if (!setupReady && !['click', 'pointerdown', 'keydown', 'beforeinput', 'input', 'change', 'paste', 'drop'].includes(event.type)) return;
      const roots = 'main, .project-bar, header.site-header, #pxd-panel, .app-tabs, [data-direct-chrome], [data-tool-operation], #output-file-input, #output-audio-replacement-input';
      if (!event.target?.closest?.(roots)) return;
      const action = event.target?.closest?.('[data-tool-operation], [data-embed-start], button, input, select, textarea, canvas, [contenteditable="true"], [role="button"]');
      if (!action) return;
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
      retire();
    };
    for (const type of ['pointerdown', 'click', 'keydown', 'beforeinput', 'input', 'change', 'paste', 'drop']) document.addEventListener(type, retireOnWork, true);
    window.addEventListener?.('pagehide', retire, { once: true });
    window.addEventListener?.('popstate', retire);
  }

  const googlefc = window.googlefc = window.googlefc || {};
  googlefc.controlledMessagingFunction = (message) => {
    const types = window.googlefc?.MessageTypeEnum || {};
    const suppressed = [];
    if (types.OFFERWALL != null && !isEligible()) suppressed.push(types.OFFERWALL);
    // Optional recovery prompts must never delay required consent messages.
    if (types.AD_BLOCKING != null && window.__PIXIEED_AD_RECOVERY_ENTRY__?.allowMessage?.() !== true) suppressed.push(types.AD_BLOCKING);
    if (suppressed.length) message.proceed(false, suppressed);
    else message.proceed(true);
  };
})();
