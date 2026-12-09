import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { isExplicitNewDraw } from '../../js/tool-direct.mjs';

const policy = readFileSync(new URL('../../js/adsense-offerwall-policy.js', import.meta.url), 'utf8');
function openEntry(path, historyState = null) {
  const events = new Map();
  const window = {
    location: new URL(path, 'https://pixieed.jp'),
    history: { state: historyState },
    googlefc: { MessageTypeEnum: { OFFERWALL: 1, AD_BLOCKING: 2 } },
    addEventListener: (name, fn) => events.set(name, fn),
  };
  window.self = window.top = window;
  vm.runInNewContext(policy, { window, document: {}, URL, URLSearchParams });
  return { events, policy: window.__PIXIEED_OFFERWALL_ENTRY__, suppressed() {
    let result;
    window.googlefc.controlledMessagingFunction({ proceed: (allow, types) => { result = allow ? [] : Array.from(types); } });
    return result;
  } };
}
const intro = '/draw/intro/';
for (const event of ['pagehide', 'popstate', 'hashchange']) {
  test('one introduction, retired on ' + event, () => {
    const entry = openEntry(intro);
    assert.deepEqual(entry.suppressed(), [1, 2]);
    assert.equal(entry.policy.allowIsolatedDrawIntro(), true);
    assert.deepEqual(entry.suppressed(), [2]);
    entry.events.get(event)();
    assert.deepEqual(entry.suppressed(), [1, 2]);
    assert.equal(entry.policy.allowIsolatedDrawIntro(), false);
  });
}
for (const path of ['/tools/start/draw/?workspace=0', intro + '?workspace=0', '/tools/start/draw/', '/tools/start/draw/?workspace=1',
  '/tools/start/draw/?workspace=0&pxd=secret', intro + '#resume', '/draw/editor.html',
  '/tools/start/camera/', '/tools/start/audio/']) {
  test('protected route ' + path, () => {
    const entry = openEntry(path);
    assert.equal(entry.policy.allowIsolatedDrawIntro(), false);
    assert.equal(entry.policy.ready({fresh: true, output: true}), false);
    assert.deepEqual(entry.suppressed(), [1, 2]);
  });
}
test('existing history state remains protected', () => {
  assert.equal(openEntry(intro, {projectWorkspaceSelection: true}).policy.allowIsolatedDrawIntro(), false);
});

test('Google’s official preview is confined to the independent introduction', () => {
  const preview = '?fc=alwaysshow&fctype=monetization';
  assert.equal(openEntry(intro + preview).policy.allowIsolatedDrawIntro(), true);
  assert.equal(openEntry('/tools/start/draw/' + preview).policy.allowIsolatedDrawIntro(), false);
  assert.equal(openEntry(intro + preview + '&pxd=private').policy.allowIsolatedDrawIntro(), false);
});

test('only the dedicated new-work destination skips the saved-work chooser', () => {
  const fresh = new URL('https://pixieed.jp/tools/start/draw/?workspace=1&new=1');
  assert.equal(isExplicitNewDraw(fresh, null, 'draw', true), true);
  assert.deepEqual(openEntry(fresh.pathname + fresh.search).suppressed(), [1, 2]);
  assert.equal(isExplicitNewDraw(fresh, { projectWorkspaceSelection: true }, 'draw', true), false);
  assert.equal(isExplicitNewDraw(fresh, null, 'camera', true), false);
  assert.equal(isExplicitNewDraw(fresh, null, 'draw', false), false);
  for (const suffix of ['&pxd=saved', '&new=1', '#restore']) {
    assert.equal(isExplicitNewDraw(new URL(fresh.href + suffix), null, 'draw', true), false);
  }
});

test('Offerwall can open on the library document but stays off on editor and saved-work destinations', () => {
  const library = '/tools/start/draw/';
  const entry = openEntry(library);
  assert.equal(entry.policy.allowIsolatedDrawChooser(), true);
  assert.deepEqual(entry.suppressed(), [2]);
  entry.events.get('pagehide')();
  assert.deepEqual(entry.suppressed(), [1, 2]);
  for (const search of ['?workspace=1&new=1', '?workspace=1&pxd=saved&pxdRevision=r1', '?runtime=direct', '#restore']) {
    const destination = openEntry(library + search);
    assert.equal(destination.policy.allowIsolatedDrawChooser(), false);
    assert.deepEqual(destination.suppressed(), [1, 2]);
  }
});

test('output Offerwall still requires explicit output readiness', () => {
  const entry = openEntry('/output/work/');
  assert.deepEqual(entry.suppressed(), [1, 2]);
  assert.equal(entry.policy.ready({fresh: true, output: true}), true);
  assert.deepEqual(entry.suppressed(), [2]);
});
