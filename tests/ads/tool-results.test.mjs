import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolveDisplayAd } from '../../js/display-ads.mjs';
import { displayAdConfig } from '../../data/site-config.js';
import { resultAdUrlIsSafe } from '../../js/tool-result-view.mjs';
const results = [
  ['camera-result', '/pixel-camera.html'], ['draw-result', '/draw/'], ['audio-result', '/audio/'],
  ['jigsaw-result', '/jigsaw/'], ['spot-result', '/play/spot-difference/'], ['find-result', '/play/hidden-object/']
];
test('result units use the owner-provided results unit and stay restricted to their own tool', () => {
  const config = { client: displayAdConfig.client, slots: Object.fromEntries(results.map(([key]) => [key, '1234567890'])) };
  for (const [key, path] of results) {
    assert.deepEqual(resolveDisplayAd(displayAdConfig, key, path), { client: 'ca-pub-9801602250480253', slot: '2995020884' });
    assert.equal(resolveDisplayAd({ ...displayAdConfig, slots: {} }, key, path), null);
    assert.ok(resolveDisplayAd(config, key, path));
    for (const [, other] of results) if (other !== path) assert.equal(resolveDisplayAd(config, key, other), null);
    for (const other of ['/globe/', '/profile/', '/privacy/']) assert.equal(resolveDisplayAd(config, key, other), null);
  }
});
test('section-root ad mounting uses its document for DOM creation and visibility', async () => {
  const source = await readFile(new URL('../../js/display-ads.mjs', import.meta.url), 'utf8');
  assert.match(source, /root.ownerDocument \|\| root/);
  assert.match(source, /doc.createElement\('ins'\)/);
  assert.match(source, /doc.visibilityState === 'hidden'/);
});
test('result ads avoid private or opaque URL parameters', () => {
  const url = (search = '', hash = '') => ({ search, hash });
  assert.equal(resultAdUrlIsSafe('camera-result', url()), true);
  assert.equal(resultAdUrlIsSafe('camera-result', url('?from=globe')), true);
  assert.equal(resultAdUrlIsSafe('camera-result', url('?pxdImage=private-image-id')), false);
  assert.equal(resultAdUrlIsSafe('camera-result', url('?from=globe&from=globe')), false);
  assert.equal(resultAdUrlIsSafe('draw-result', url('?workspace=1&runtime=direct&mode=draw')), true);
  assert.equal(resultAdUrlIsSafe('audio-result', url('?workspace=1&runtime=direct&mode=audio')), true);
  assert.equal(resultAdUrlIsSafe('draw-result', url('?draft=private-draft-id')), false);
  assert.equal(resultAdUrlIsSafe('spot-result', url('?localSpot=private-game-id')), false);
  assert.equal(resultAdUrlIsSafe('find-result', url('', '#private=1')), false);
});
test('results are flow content, not a modal, and keep public puzzles display-only', async () => {
  const source = await readFile(new URL('../../js/tool-result-view.mjs', import.meta.url), 'utf8');
  assert.match(source, /mountDisplayAds\(\{ root: section, win, canMount:/);
  assert.match(source, /doc\.body\.dataset\.toolResultOpen === key/);
  assert.match(source, /resultAdUrlIsSafe\(key, win\.location\)/);
  assert.match(source, /new URLSearchParams\(location\.search\)/);
  assert.match(source, /Number\(win\.innerWidth\) >= 360/);
  assert.match(source, /Number\(win\.innerHeight\) >= 700/);
  assert.doesNotMatch(source, /resultAdPlacement|resultAdBudget|__ad-row/);
  assert.match(source, /win.addEventListener\('resize', updateNavClearance\)/);
  const showStart = source.indexOf('function show(');
  assert.ok(source.indexOf('if (disposed) return false;', showStart) < source.indexOf('beforeShow?.();', showStart));
  assert.doesNotMatch(source, /showModal|\.download\s*=|toDataURL|toBlob/);
  assert.match(source, /context.drawImage\(preview/);
  assert.match(source, /marker.replaceWith\(node\)/);
  assert.match(source, /removeEventListener\('click', interceptNav, true\)/);
  assert.match(source, /removeProperty\('--px-tool-result-nav-clearance'\)/);
  const css = await readFile(new URL('../../css/tool-result-view.css', import.meta.url), 'utf8');
  assert.match(css, /\.px-tool-result__ad \{[^}]*margin: 150px auto 12px/s);
  assert.match(css, /overflow-y: auto/);
  assert.match(css, /min-height: 48px/);
  assert.match(css, /min-height: 64px/);
  assert.match(css, /overflow: hidden !important/);
  assert.match(css, /grid-template-columns: minmax\(0,1fr\) 64px minmax\(0,1fr\)/);
});

test('camera result prioritizes using the image and keeps secondary actions distinct on mobile', async () => {
  const camera = await readFile(new URL('../../js/creation/creation-camera.mjs', import.meta.url), 'utf8');
  const lens = await readFile(new URL('../../js/pixel-lens/app.mjs', import.meta.url), 'utf8');
  const css = await readFile(new URL('../../css/tool-result-view.css', import.meta.url), 'utf8');
  assert.match(camera, /applyButton\.textContent = '作品に使う'/);
  assert.match(camera, /applyButton\.dataset\.resultPriority = 'primary'/);
  assert.match(camera, /postButton\.dataset\.resultPriority = 'secondary'/);
  assert.match(lens, /\$\('#useCameraImage'\)\.textContent = '作品に使う'/);
  assert.match(css, /#resultControls #useCameraImage \{[^}]*grid-column: 1 \/ -1/);
  assert.match(css, /grid-template-columns: repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /@media \(max-width:359px\) \{\s*\[data-tool-result-view="camera-result"\] #resultControls\.lc-result \{ grid-template-columns:minmax\(0,1fr\);/);
});
