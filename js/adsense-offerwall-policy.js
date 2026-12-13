/** Site-owned entry gate for Google's provider-controlled Offerwall. */
(() => {
  const OFFERWALL_ENABLED = !globalThis.document?.documentElement?.hasAttribute?.('data-pixieed-pro');
  const OFFERWALL_COOLDOWN_KEY = 'pixieed:offerwall:last-opportunity:v1';
  const OFFERWALL_COOLDOWN_MS = 12 * 60 * 60 * 1000;
  const OUTPUT_PATHS = ['/tools/start/convert/', '/output/work/', '/output/work/index.html'];
  const DRAW_INTRO_PATH = '/draw/intro/';
  const DRAW_CHOOSER_PATH = '/tools/start/draw/';
  if (window.top !== window.self) return;

  const startPath = window.location?.pathname;
  const isConverterStart = OUTPUT_PATHS.includes(startPath);
  const isDrawIntro = startPath === DRAW_INTRO_PATH;
  const isDrawChooser = startPath === DRAW_CHOOSER_PATH;
  const isDrawEntry = isDrawIntro || isDrawChooser;
  const mode = isConverterStart ? 'convert' : null;
  const safeReferrer = () => {
    const referrer = String(document.referrer || '');
    if (!referrer) return true;
    try {
      const url = new URL(referrer);
      return ['http:', 'https:'].includes(url.protocol)
        && !url.search && !url.hash && !/[?#]/.test(referrer);
    } catch { return false; }
  };
  const isGoogleOfferwallPreviewSearch = (params) => {
    const keys = [...params.keys()];
    return keys.length === 2
      && params.getAll('fc').length === 1 && params.get('fc') === 'alwaysshow'
      && params.getAll('fctype').length === 1 && params.get('fctype') === 'monetization';
  };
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
    if (isGoogleOfferwallPreviewSearch(params)) return isConverterStart || isDrawIntro;
    if (isConverterStart) {
      const allowed = { workspace: ['1'], social: ['1'], entry: ['1'], mode: ['convert'], text: ['input', 'output'] };
      return [...params.keys()].every(key => params.getAll(key).length === 1 && Array.isArray(allowed[key]) && allowed[key].includes(params.get(key)));
    }
    if (isDrawIntro || isDrawChooser) return [...params.keys()].length === 0;
    for (const key of params.keys()) {
      if (!['workspace', 'social'].includes(key) || params.getAll(key).length !== 1 || params.get(key) !== '1') return false;
    }
    return true;
  };
  const hasConverterRecoveryHistory = () => isConverterStart && [
    'pixieedConversionRecovery', 'pixieedConversionRecoveryPrevious', 'pixieedConversionRecoveryPaused'
  ].some(key => Object.prototype.hasOwnProperty.call(window.history?.state || {}, key));
  const initialHistoryFresh = isConverterStart || (window.history?.state?.pixieedWorkspace !== true
    && window.history?.state?.projectWorkspaceSelection !== true
    && window.history?.state?.toolStartActive !== true
    && !hasConverterRecoveryHistory());
  const initialEntryFresh = OFFERWALL_ENABLED
    && window.location?.protocol === 'https:'
    && window.location?.origin === 'https://pixieed.jp'
    && (isConverterStart || isDrawEntry)
    && !window.location.hash
    && freshInitialSearch(window.location.search)
    && safeReferrer()
    && initialHistoryFresh;

  let retired = false;
  let setupReady = false;
  let state = initialEntryFresh ? 'pending' : 'denied';
  let readySearch = null;
  let isolatedDrawKind = null;
  const listeners = new Set();

  const knownInternalSearch = (search) => {
    if (!isConverterStart) return false;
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
    && (isConverterStart || isDrawEntry)
    && !window.location.hash
    && safeReferrer()
    && initialHistoryFresh;
  const isEligible = () => {
    if (!OFFERWALL_ENABLED || retired || !setupReady || offerwallCoolingDownAtEntry) return false;
    if (isConverterStart) {
      if (!currentRouteSafe() || (!freshInitialSearch(window.location.search)
          && window.location.search !== readySearch && !knownInternalSearch(window.location.search))) {
        retire();
        return false;
      }
      return true;
    }
    if (isDrawEntry) {
      if (!isolatedDrawKind || !currentRouteSafe() || window.location.search !== readySearch) {
        retire();
        return false;
      }
      return true;
    }
    return false;
  };
  let cooldownRecorded = false;
  const notify = () => {
    const eligible = isEligible();
    if (!eligible && state === 'eligible') state = 'denied';
    for (const listener of [...listeners]) {
      try { listener({ eligible, state }); } catch { /* Isolate optional subscribers. */ }
    }
  };
  const retire = () => {
    if (retired) return;
    retired = true;
    setupReady = false;
    isolatedDrawKind = null;
    state = 'denied';
    notify();
  };
  const allowIsolatedDrawEntry = (kind) => {
    const expectedPath = kind === 'intro' ? DRAW_INTRO_PATH : DRAW_CHOOSER_PATH;
    if (!OFFERWALL_ENABLED || !isDrawEntry || startPath !== expectedPath || retired
        || state !== 'pending' || !initialEntryFresh || offerwallCoolingDownAtEntry
        || !currentRouteSafe() || !freshInitialSearch(window.location.search)) return false;
    isolatedDrawKind = kind;
    setupReady = true;
    readySearch = window.location.search;
    state = 'eligible';
    notify();
    return isEligible();
  };
  const allowIsolatedDrawIntro = () => allowIsolatedDrawEntry('intro');
  const allowIsolatedDrawChooser = () => allowIsolatedDrawEntry('chooser');
  const ready = (options = {}) => {
    if (!OFFERWALL_ENABLED || !isConverterStart || retired || state !== 'pending') return false;
    if (options?.fresh !== true || options?.output !== true || !initialEntryFresh || offerwallCoolingDownAtEntry
        || !currentRouteSafe() || !(freshInitialSearch(window.location.search) || knownInternalSearch(window.location.search))) {
      retire();
      return false;
    }
    setupReady = true;
    readySearch = window.location.search;
    state = 'eligible';
    notify();
    return isEligible();
  };

  window.__PIXIEED_OFFERWALL_ENTRY__ = Object.freeze({
    ready,
    retire,
    isEligible,
    allowIsolatedDrawIntro,
    allowIsolatedDrawChooser,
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
      // The standalone chooser is allowed only after its library is visible.
      if (isDrawChooser && !setupReady) return;
      if (!setupReady && !['click', 'pointerdown', 'keydown', 'beforeinput', 'input', 'change', 'paste', 'drop'].includes(event.type)) return;
      const roots = 'main, .project-bar, header.site-header, #pxd-panel, .app-tabs, [data-direct-chrome], [data-tool-operation], #project-start-picker, #output-file-input, #output-audio-replacement-input';
      if (!event.target?.closest?.(roots)) return;
      const action = event.target?.closest?.('[data-tool-operation], [data-embed-start], button, input, select, textarea, canvas, a[href], [contenteditable="true"], [role="button"]');
      if (!action) return;
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
      retire();
    };
    for (const type of ['pointerdown', 'click', 'keydown', 'beforeinput', 'input', 'change', 'paste', 'drop']) document.addEventListener?.(type, retireOnWork, true);
    for (const type of ['pagehide', 'popstate', 'hashchange']) window.addEventListener?.(type, retire, { once: type === 'pagehide' });
  }

  const googlefc = window.googlefc = window.googlefc || {};
  googlefc.controlledMessagingFunction = (message) => {
    const types = window.googlefc?.MessageTypeEnum || {};
    const suppressed = [];
    const allowOfferwall = types.OFFERWALL != null && isEligible();
    if (types.OFFERWALL != null && !allowOfferwall) suppressed.push(types.OFFERWALL);
    if (types.AD_BLOCKING != null && window.__PIXIEED_AD_RECOVERY_ENTRY__?.allowMessage?.() !== true) suppressed.push(types.AD_BLOCKING);
    if (suppressed.length) message.proceed(false, suppressed);
    else message.proceed(true);
    // This only records that Google requested a permitted decision, not a confirmed impression.
    // Do not start the 12-hour site cooldown merely because an entry page became eligible.
    if (allowOfferwall && !cooldownRecorded) {
      cooldownRecorded = true;
      try { window.localStorage?.setItem(OFFERWALL_COOLDOWN_KEY, String(Date.now())); }
      catch { /* Storage restrictions must not block the Offerwall. */ }
    }
  };
})();
