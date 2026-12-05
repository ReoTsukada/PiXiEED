import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { displayAdConfig } from '../../data/site-config.js';
import { getAdsenseLoader, mountDisplayAds, resolveDisplayAd } from '../../js/display-ads.mjs';

const pages = [
  ['welcome/index.html', 'home', '/welcome/'],
  ['about/index.html', 'info', '/about/'], ['guide/index.html', 'info', '/guide/'],
  ['stores/index.html', 'stores', '/stores/'],
  ['stores/ecowashcafe-nakanoshima.html', 'store-detail', '/stores/ecowashcafe-nakanoshima.html']
];
const config = { client: 'ca-pub-9801602250480253', slots: Object.fromEntries(pages.map(([, key]) => [key, '1234567890'])) };
const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

test('public placements use the owner-provided pages unit; blank configuration remains inactive', () => {
  const blank = { ...displayAdConfig, slots: {} };
  for (const [, key, path] of pages) {
    assert.deepEqual(resolveDisplayAd(displayAdConfig, key, path), { client: 'ca-pub-9801602250480253', slot: '8825932060' });
    assert.equal(resolveDisplayAd(blank, key, path), null);
  }
  assert.deepEqual(resolveDisplayAd(displayAdConfig, 'home', '/'), { client: 'ca-pub-9801602250480253', slot: '8825932060' }, 'legacy root home route remains allowed');
});
test('each configured placement belongs only to its explicit public page', () => {
  for (const [, key, path] of pages) {
    assert.deepEqual(resolveDisplayAd(config, key, path), { client: config.client, slot: '1234567890' });
    if (path.endsWith('/')) assert.ok(resolveDisplayAd(config, key, path + 'index.html'));
    if (key === 'home') assert.deepEqual(resolveDisplayAd(config, key, '/'), { client: config.client, slot: '1234567890' });
  }
});
test('the event archive reuses its existing information unit and owns no event detail route', () => {
  assert.deepEqual(resolveDisplayAd(displayAdConfig, 'info', '/events/'), {
    client: displayAdConfig.client, slot: '8825932060'
  });
  assert.equal(resolveDisplayAd(displayAdConfig, 'info', '/events/pixel-art-event/'), null);
});
test('the long glossary has one separated information unit that hides during filtering', async () => {
  const source = await readFile(new URL('../../glossary/index.html', import.meta.url), 'utf8');
  const rendering = source.indexOf('id="rendering"');
  const ad = source.indexOf('class="px-display-ad glossary-inline-ad"');
  const animation = source.indexOf('id="animation"');
  assert.ok(rendering >= 0 && rendering < ad && ad < animation, 'place the unit between reference sections');
  assert.equal((source.match(/data-display-ad="info"/g) || []).length, 1);
  assert.match(source, /body\.glossary-filter-active \.glossary-inline-ad\{display:none!important\}/);
  assert.match(source, /classList\.toggle\('glossary-filter-active', Boolean\(q\)\)/);
  assert.doesNotMatch(source, /<main\b/);
  assert.deepEqual(resolveDisplayAd(displayAdConfig, 'info', '/glossary/'), {
    client: displayAdConfig.client, slot: '8825932060'
  });
});
test('blank, malformed and mistyped unit IDs never request advertising', () => {
  for (const slot of ['', ' ', '12345', 'abc', 'ca-pub-9801602250480253', '/23379831154/pixieed_rewarded', 1234567890, null]) {
    assert.equal(resolveDisplayAd({ ...config, slots: { home: slot } }, 'home', '/'), null);
  }
  assert.deepEqual(resolveDisplayAd({ ...config, slots: { home: ' 1234567890 ' } }, 'home', '/'), { client: config.client, slot: '1234567890' });
  assert.deepEqual(resolveDisplayAd({ ...config, slots: { home: '1234567890' } }, 'home', '/welcome/'), { client: config.client, slot: '1234567890' });
});
test('private and working screens stay excluded even with a valid unit ID', () => {
  for (const path of ['/privacy/', '/profile/', '/collection/', '/admin/', '/draw/', '/audio/', '/jigsaw/', '/globe/', '/pixel-camera.html', '/play/spot-difference/']) {
    for (const key of Object.keys(config.slots)) assert.equal(resolveDisplayAd(config, key, path), null);
  }
  assert.equal(resolveDisplayAd(config, 'info', '/stores/cafe-hoshi.html'), null);
});
test('map detail has one explicit top-level public route owner and cannot run on embedded or private pages', () => {
  const mapConfig = { ...config, slots: { 'map-detail': '1234567890' } };
  assert.deepEqual(resolveDisplayAd(displayAdConfig, 'map-detail', '/globe/'), { client: displayAdConfig.client, slot: '8825932060' });
  assert.ok(resolveDisplayAd(mapConfig, 'map-detail', '/globe/index.html'));
  for (const path of ['/globe-prototype.html', '/profile/', '/privacy/', '/stores/']) {
    assert.equal(resolveDisplayAd(mapConfig, 'map-detail', path), null);
  }
});
test('incorrect publisher and unknown placement are rejected', () => {
  assert.equal(resolveDisplayAd({ ...config, client: '/23379831154/' }, 'home', '/'), null);
  assert.equal(resolveDisplayAd(config, 'draw', '/draw/'), null);
});
test('a result that lacks safe space is skipped before creating or requesting an ad', () => {
  const inner = {};
  const node = { dataset: { displayAd: 'draw-result' }, hidden: true, querySelector: () => inner };
  const root = {
    querySelectorAll: () => [node],
    createElement() { assert.fail('no ad unit may be created'); }
  };
  const win = { location: { protocol: 'http:', pathname: '/draw/' } };
  win.top = win.self = win;
  let checked = 0;
  const cleanup = mountDisplayAds({ root, win, config: { client: config.client, slots: { 'draw-result': '1234567890' } },
    canMount(candidate) { assert.equal(candidate, node); checked++; return false; } });
  assert.equal(checked, 1);
  assert.equal(node.hidden, true);
  assert.equal(node.dataset.adState, undefined);
  assert.equal(win.adsbygoogle, undefined);
  assert.equal(typeof cleanup, 'function');
});
for (const [path, key] of pages) test(`${path}: configured hidden flow-layout ads stay outside interactive content`, async () => {
  const source = await read(path);
  const expectedCount = 1;
  const ads = [...source.matchAll(/<aside\b[^>]*data-display-ad="[^"]+"[^>]*>/g)];
  assert.equal(ads.length, expectedCount);
  const mainStart = source.indexOf('<main');
  const mainEnd = source.indexOf('</main>');
  for (const ad of ads) {
    assert.ok(ad[0].includes(`data-display-ad="${key}"`) && ad[0].includes('data-ad-reserve'));
    assert.ok(ad.index > mainEnd, 'the optional tail unit cannot push any main operation down');
    const footerEnd = source.lastIndexOf('</footer>');
    if (footerEnd >= 0) assert.ok(ad.index > footerEnd, 'footer navigation stays above late or missing ads');
    assert.ok(ad[0].includes('data-ad-tail') && ad[0].includes('container'), 'tail keeps the shared content width');
  }
  assert.ok(!source.includes('<ins'), 'AdSense units are created only after a valid ID is configured');
  assert.equal((source.match(/src="\/js\/display-ads\.mjs/g) || []).length, 1);
  assert.equal((source.match(/href="\/css\/display-ads\.css/g) || []).length, 1);
  if (key === 'home') {
    const creationEnd = source.indexOf('</nav>', source.indexOf('aria-label="制作ツール"'));
    const puzzlesStart = source.indexOf('aria-labelledby="hpPlayTitle"');
    assert.ok(puzzlesStart > creationEnd && ads[0].index > puzzlesStart, 'no ad separates the creation destinations from the games');
    assert.ok(ads[0].index > source.indexOf('href="/stores/"') && ads[0].index > mainEnd, 'the only home unit follows the complete content');
  }
  if (key === 'tools') {
    assert.ok(ads[0].index > source.indexOf('tool-shell__head--games'), 'no ad interrupts the tools-to-games flow');
    assert.ok(ads[0].index > source.indexOf('href="/play/hidden-object/"') && ads[0].index > source.indexOf('class="tool-note"'));
  }
});
test('working and private HTML has no manual slot or renderer', async () => {
  for (const path of ['pixel-camera.html', 'globe-prototype.html', 'draw/index.html', 'audio/index.html', 'jigsaw/index.html', 'spot-difference/index.html', 'hidden-object/index.html', 'play/spot-difference/index.html', 'play/hidden-object/index.html', 'profile/index.html', 'privacy/index.html']) {
    assert.doesNotMatch(await read(path), /data-display-ad=|src="\/js\/display-ads\.mjs/);
  }
});
test('unit CSS reserves size without cropping, floating or animating a creative', async () => {
  const css = await read('css/display-ads.css');
  assert.match(css, /\.px-display-ad\[hidden\]\s*\{\s*display: none !important/);
  assert.match(css, /\.px-display-ad\[data-ad-reserve\][\s\S]*?min-height: var\(--px-display-ad-reserved-height\)/);
  assert.match(css, /px-display-ad--interactive-clearance[\s\S]*?margin-block-start: 150px/);
  assert.match(css, /height: 100px/);
  assert.match(css, /height: 90px/);
  assert.doesNotMatch(css, /overflow\s*:\s*hidden|position\s*:\s*(fixed|absolute)|transform\s*:|animation\s*:/);
  const source = await read('js/display-ads.mjs');
  assert.match(source, /getAdsenseLoader\(doc, win, resolved\.client\)/);
  assert.match(source, /node\.hasAttribute\('data-ad-reserve'\)/);
  assert.match(source, /unit\.dataset\.adFormat = node\.dataset\.adFormat \|\| 'auto'/);
  assert.match(source, /unit\.dataset\.fullWidthResponsive = 'true'/);
  assert.match(source, /&& document\.querySelector\('script\[data-display-ads-autostart\]'\)\) mountDisplayAds\(\);/);
});
test('multiple placements mount once each and later calls still mount a newly eligible unit', () => {
  const units = []; let disconnected = 0;
  const nodes = [0, 1, 2].map(() => ({
    dataset: { displayAd: 'home' }, hidden: true,
    querySelector() { return { append(unit) { units.push(unit); } }; }
  }));
  const scripts = [];
  const doc = { visibilityState: 'visible', querySelector: () => null,
    head: { append(script) { script.isConnected = true; scripts.push(script); } },
    createElement(tag) { return tag === 'script'
      ? { addEventListener() {}, isConnected: false }
      : { dataset: {}, style: {}, getBoundingClientRect: () => ({ width: 320 }) }; },
    addEventListener() {}, removeEventListener() {} };
  const root = { ownerDocument: doc, querySelectorAll: () => nodes };
  const win = { location: { protocol: 'https:', pathname: '/' },
    MutationObserver: class { observe() {} disconnect() { disconnected++; } } };
  win.top = win.self = win;
  const cleanup = mountDisplayAds({ root, win, config, canMount: (node) => node !== nodes[2] });
  assert.equal(units.length, 2); assert.equal(win.adsbygoogle.length, 2); assert.equal(scripts.length, 1);
  const laterCleanup = mountDisplayAds({ root, win, config });
  assert.equal(units.length, 3); assert.equal(win.adsbygoogle.length, 3);
  mountDisplayAds({ root, win, config });
  assert.equal(units.length, 3); assert.equal(win.adsbygoogle.length, 3);
  cleanup(); laterCleanup(); assert.equal(disconnected, 3);
});

test('ordinary flow ads recover once when a hidden zero-width parent becomes measurable', () => {
  let width = 0; let requests = 0;
  const observers = { mutation: [], resize: [], intersection: [] };
  const node = {
    dataset: { displayAd: 'home' }, hidden: true, parentElement: {},
    hasAttribute: () => true, getClientRects: () => width ? [{}] : [],
    getBoundingClientRect: () => ({ width, top: 100, bottom: 245 }),
    querySelector: () => ({ append() {} })
  };
  const doc = { visibilityState: 'visible', querySelector: () => null,
    head: { append(script) { script.isConnected = true; } },
    createElement: (tag) => tag === 'script'
      ? { addEventListener() {}, isConnected: false }
      : { dataset: {}, style: {}, getBoundingClientRect: () => ({ width }) },
    addEventListener() {}, removeEventListener() {} };
  const root = { ownerDocument: doc, querySelectorAll: () => [node] };
  class Observer {
    constructor(callback) { this.callback = callback; this.targets = []; this.disconnected = false; }
    observe(target) { this.targets.push(target); }
    disconnect() { this.disconnected = true; }
  }
  const win = { location: { protocol: 'https:', pathname: '/' }, innerHeight: 800,
    getComputedStyle: () => ({ visibility: 'visible' }),
    MutationObserver: class extends Observer { constructor(cb) { super(cb); observers.mutation.push(this); } },
    ResizeObserver: class extends Observer { constructor(cb) { super(cb); observers.resize.push(this); } },
    IntersectionObserver: class extends Observer { constructor(cb) { super(cb); observers.intersection.push(this); } } };
  win.top = win.self = win;
  win.adsbygoogle = { push() { requests++; } };
  const cleanup = mountDisplayAds({ root, win, config });
  observers.intersection[0].callback([{ target: node, isIntersecting: true }]);
  assert.equal(requests, 0, 'zero-width hidden parent cannot start an ad request');
  width = 320;
  observers.resize[0].callback([{ target: node }]);
  assert.equal(requests, 1, 'the newly measurable in-range placement starts one request');
  observers.resize[0].callback([{ target: node }]);
  observers.mutation[1].callback([{ target: node }]);
  assert.equal(requests, 1, 'later resize and visibility changes cannot request again');
  assert.equal(observers.resize[0].disconnected, true, 'size watching stops when the request starts');
  assert.equal(observers.mutation[1].disconnected, true, 'visibility watching stops when the request starts');
  cleanup();
  assert.equal(observers.resize[0].disconnected, true);
  assert.equal(observers.mutation[0].disconnected, true);
});

test('ordinary flow ads wait while an ancestor is visibility-hidden and recover when shown', () => {
  let visibility = 'hidden'; let requests = 0;
  const observers = [];
  const parent = {};
  const node = {
    dataset: { displayAd: 'info' }, hidden: true, parentElement: parent,
    hasAttribute: () => true, getClientRects: () => [{}],
    getBoundingClientRect: () => ({ width: 320, top: 100, bottom: 245 }),
    querySelector: () => ({ append() {} })
  };
  const doc = { visibilityState: 'visible', querySelector: () => null,
    head: { append(script) { script.isConnected = true; } },
    createElement: (tag) => tag === 'script'
      ? { addEventListener() {}, isConnected: false }
      : { dataset: {}, style: {}, getBoundingClientRect: () => ({ width: 320 }) },
    addEventListener() {}, removeEventListener() {} };
  const root = { ownerDocument: doc, querySelectorAll: () => [node] };
  class Observer {
    constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this); }
    observe() {} disconnect() { this.disconnected = true; }
  }
  const win = { location: { protocol: 'https:', pathname: '/about/' }, innerHeight: 800,
    getComputedStyle: () => ({ visibility }),
    MutationObserver: Observer, ResizeObserver: Observer, IntersectionObserver: Observer };
  win.top = win.self = win; win.adsbygoogle = { push() { requests++; } };
  const cleanup = mountDisplayAds({ root, win, config });
  observers[3].callback([{ target: node, isIntersecting: true }]);
  assert.equal(requests, 0, 'visibility:hidden cannot start a request');
  visibility = 'visible';
  const visibilityObserver = observers[2];
  const resizeObserver = observers[1];
  visibilityObserver.callback([{ target: parent }]);
  assert.equal(requests, 1, 'an ancestor visibility change retries a nearby placement');
  assert.equal(resizeObserver.disconnected, true, 'size watching stops when the request starts');
  assert.equal(visibilityObserver.disconnected, true, 'visibility watching stops when the request starts');
  cleanup();
});

test('cleanup before a placement becomes visible prevents a later resize request', () => {
  let width = 0; let requests = 0; const observers = [];
  const node = { dataset: { displayAd: 'home' }, hidden: true, parentElement: {},
    hasAttribute: () => true, getClientRects: () => width ? [{}] : [],
    getBoundingClientRect: () => ({ width, top: 100, bottom: 245 }),
    querySelector: () => ({ append() {} }) };
  const doc = { visibilityState: 'visible', querySelector: () => null,
    head: { append(script) { script.isConnected = true; } },
    createElement: (tag) => tag === 'script'
      ? { addEventListener() {}, isConnected: false }
      : { dataset: {}, style: {}, getBoundingClientRect: () => ({ width }) },
    addEventListener() {}, removeEventListener() {} };
  class Observer {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe() {} disconnect() {}
  }
  const win = { location: { protocol: 'https:', pathname: '/' }, innerHeight: 800,
    getComputedStyle: () => ({ visibility: 'visible' }),
    MutationObserver: Observer, ResizeObserver: Observer, IntersectionObserver: Observer };
  win.top = win.self = win; win.adsbygoogle = { push() { requests++; } };
  const cleanup = mountDisplayAds({ root: { ownerDocument: doc, querySelectorAll: () => [node] }, win, config });
  cleanup();
  width = 320;
  for (const observer of observers) observer.callback([{ target: node, isIntersecting: true }]);
  assert.equal(requests, 0, 'cleanup closes the one-shot placement before delayed browser callbacks');
});

test('resize and visibility recovery waits until a hidden document is visible and placement is near', () => {
  let top = 3000; let requests = 0; const observers = []; const listeners = {};
  const node = { dataset: { displayAd: 'home' }, hidden: true, parentElement: {},
    hasAttribute: () => true, getClientRects: () => [{}],
    getBoundingClientRect: () => ({ width: 320, top, bottom: top + 145 }),
    querySelector: () => ({ append() {} }) };
  const doc = { visibilityState: 'hidden', querySelector: () => null,
    head: { append(script) { script.isConnected = true; } },
    createElement: (tag) => tag === 'script'
      ? { addEventListener() {}, isConnected: false }
      : { dataset: {}, style: {}, getBoundingClientRect: () => ({ width: 320 }) },
    addEventListener: (name, callback) => { listeners[name] = callback; },
    removeEventListener: (name) => { delete listeners[name]; } };
  class Observer {
    constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this); }
    observe() {} disconnect() { this.disconnected = true; }
  }
  const win = { location: { protocol: 'https:', pathname: '/' }, innerHeight: 800,
    getComputedStyle: () => ({ visibility: 'visible' }),
    MutationObserver: Observer, ResizeObserver: Observer, IntersectionObserver: Observer };
  win.top = win.self = win; win.adsbygoogle = { push() { requests++; } };
  const cleanup = mountDisplayAds({ root: { ownerDocument: doc, querySelectorAll: () => [node] }, win, config });
  observers[3].callback([{ target: node, isIntersecting: true }]);
  observers[1].callback([{ target: node }]);
  observers[2].callback([{ target: node }]);
  assert.equal(requests, 0, 'hidden documents never request from observer callbacks');
  doc.visibilityState = 'visible';
  observers[1].callback([{ target: node }]);
  observers[2].callback([{ target: node }]);
  assert.equal(requests, 0, 'visible but distant placements still wait');
  top = 100;
  listeners.visibilitychange();
  assert.equal(requests, 1, 'returning to a visible document retries a nearby placement once');
  cleanup();
});

// The saved-work chooser can own the first SDK load before Draw starts.
function mobileChooserFixture({ path = '/tools/start/draw/', search = '', width = 390,
  height = 844, privateState = null, existing = false } = {}) {
  const attributes = new Map(), script = new EventTarget(), inserted = [];
  script.isConnected = existing;
  script.setAttribute = (key, value) => attributes.set(key, value);
  script.getAttribute = key => attributes.get(key) ?? null;
  const doc = { visibilityState: 'visible', fullscreenElement: null,
    querySelector: selector => selector.startsWith('script[') && existing ? script : null,
    createElement: () => script,
    head: { append(node) { inserted.push({ node, attributes: new Map(attributes) }); node.isConnected = true; } } };
  const win = { location: { protocol: 'https:', origin: 'https://pixieed.jp', pathname: path, search, hash: '' },
    innerWidth: width, innerHeight: height, history: { state: privateState } };
  win.top = win.self = win;
  return { doc, win, script, inserted, attributes };
}
test('shared SDK loads once without mobile overlays on fresh Draw routes', () => {
  for (const search of ['', '?workspace=1', '?workspace=1&runtime=direct', '?workspace=1&runtime=direct&mode=draw']) {
    const f = mobileChooserFixture({ search });
    const loader = getAdsenseLoader(f.doc, f.win, config.client);
    assert.equal(f.inserted.length, 1);
    assert.equal(f.inserted[0].attributes.has('data-overlays'), false);
    assert.equal(f.inserted[0].attributes.has('data-draw-mobile-anchor'), false);
    assert.equal(getAdsenseLoader(f.doc, f.win, config.client), loader);
    assert.equal(f.inserted.length, 1);
    assert.equal(f.win.adsbygoogle, undefined, 'the loader never requests another manual unit');
  }
});
test('shared loader never enables Draw anchors for another route, private context or unsupported viewport', () => {
  for (const options of [{ path: '/' }, { path: '/tools/start/camera/' }, { width: 1440 }, { width: 0 },
    { height: 568 }, { search: '?pxd=secret' }, { search: '?workspace=1&workspace=1' },
    { search: '?mode=draw' }, { search: '?workspace=1&runtime=direct&mode=camera' },
    { privateState: { projectWorkspaceSelection: true } }, { privateState: { accessToken: 'private' } }]) {
    const f = mobileChooserFixture(options);
    getAdsenseLoader(f.doc, f.win, config.client);
    assert.equal(f.attributes.size, 0, JSON.stringify(options));
  }
});
test('shared loader does not retrofit anchor options on an already inserted SDK', () => {
  const f = mobileChooserFixture({ existing: true });
  const loader = getAdsenseLoader(f.doc, f.win, config.client);
  assert.equal(loader.script, f.script);
  assert.equal(f.attributes.size, 0);
  assert.equal(f.inserted.length, 0);
});
