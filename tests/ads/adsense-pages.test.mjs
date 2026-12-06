import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
export const MANUAL_PAGES = [
  'welcome/index.html', 'about/index.html', 'guide/index.html',
  'stores/index.html', 'stores/ecowashcafe-nakanoshima.html', 'glossary/index.html'
];
// The SNS home, feed, and explore screens are interactive; root-owned build logic no longer adds Auto Ads there.
export const SOURCE_AUTO_AD_PAGES = ['tools/index.html'];
const SOCIAL_NO_AD_PAGES = ['index.html', 'feed/index.html', 'explore/index.html'];
export const RESULT_PAGES = [
  'pixel-camera.html', 'draw/index.html', 'audio/index.html', 'draw/editor.html', 'audio/editor.html', 'jigsaw/index.html',
  'play/spot-difference/index.html', 'play/hidden-object/index.html'
];
export const WORKSPACE_PAGES = ['pixel-camera.html', 'globe-prototype.html', 'pixiee-lens/index.html', 'globe/index.html'];
const DRAW_INTRO_OFFERWALL_PAGE = 'draw/intro/index.html';
const OFFERWALL_PAGE = 'output/work/index.html';
const COMPATIBILITY_PAGES = ['PiXiEEDraw/index.html', 'pixiedraw/index.html', 'pixiedraw2/index.html', 'studio/index.html'];
// Reference guides never load an ad provider; the conversion landing keeps its existing placement.
const REFERENCE_NO_AD_PAGES = [
  'help/index.html', 'projects/pixiedraw/index.html', 'projects/pixfind/index.html', 'output/gif-speed/index.html',
  'learn/index.html',
  'learn/pixel-grid/index.html',
  'learn/silhouette/index.html',
  'learn/outline/index.html',
  'learn/outline-and-antialiasing/index.html',
  'learn/color-lighting/index.html',
  'learn/pixel-clusters/index.html',
  'learn/dithering/index.html',
  'learn/pixel-art-blurry/index.html',
  'learn/pixel-circle/index.html',
  'learn/animation-effects/index.html',
  'ai/guide/index.html', 'ai/examples/index.html', 'ai/settings/index.html', 'ai/privacy/index.html', 'ai/support/index.html'
];
const ISOLATED_TEST_PAGES = ['admanager-rewarded-test/index.html'];
// These are source templates. The Pages build injects the informational loader
// only after checking its explicit route allowlist and generated-event set.
const eventCatalog = JSON.parse(await readFile(new URL('events/catalog.json', root), 'utf8'));
const BUILD_AD_PAGES = ['events/index.html'];
const EVENT_NO_AD_PAGES = eventCatalog.ids.map(id => `events/${id}/index.html`);
const EXCLUDED_PAGES = [
  ...SOCIAL_NO_AD_PAGES,
  'privacy/index.html', 'terms/index.html', 'profile/index.html', 'collection/index.html', 'admin/index.html',
  '404.html', 'shops/index.html', 'game/index.html', 'camera-media-test.html', 'pixel-camera-studio.html',
  'home/index.html', 'works/index.html', 'pixfind/index.html', 'telescope/index.html', 'play/index.html',
  // The published game and its non-published authoring template both stay ad-free.
  'core-descent/index.html', 'core-descent/src/shell.html',
  'output/index.html', 'output/text/index.html', 'camera/index.html', 'draw/about/index.html',
  'ai/index.html',
  'works/sea-cat.html', 'works/rainy-window.html', 'works/night-lantern.html', 'pass/index.html',
  'stores/cafe-hoshi.html', 'stores/kaze-machi.html', 'stores/yoru-akari.html',
  'spot-difference/index.html', 'hidden-object/index.html', 'globe-prototype.html', 'pixiee-lens/index.html'
];
const html = (path) => readFile(new URL(path, root), 'utf8');

for (const path of MANUAL_PAGES) test(`${path}: manual units own their lazy ad requests`, async () => {
  const source = await html(path);
  assert.match(source, /data-display-ad=/);
  const moduleRevision = '20261205-display-ad-boundary-1';
  assert.ok(source.includes(`/js/display-ads.mjs?rev=${moduleRevision}`));
  assert.match(source, /data-display-ads-autostart/);
  assert.match(source, /href="\/css\/display-ads\.css\?rev=20261007-lazy-ads-1"/);
  assert.doesNotMatch(source, /adsbygoogle\.js|adsense-auto\.js/);
});

for (const path of RESULT_PAGES) test(`${path}: editor pages defer provider loading until a result slot requests it`, async () => {
  const source = await html(path);
  assert.doesNotMatch(source, /adsbygoogle\.js|adsense-auto\.js/);
});

for (const path of WORKSPACE_PAGES) test(`${path}: workspace and map entrypoints never load ads eagerly`, async () => {
  const source = await html(path);
  assert.doesNotMatch(source, /adsbygoogle\.js|adsense-auto\.js/);
});

for (const path of EXCLUDED_PAGES) test(`${path}: no eager provider entrypoint`, async () => {
  const source = await html(path);
  assert.doesNotMatch(source, /adsbygoogle\.js|adsense-auto\.js/);
});

test('source HTML inventory has explicit loader decisions before route-scoped build injection', async () => {
  const ignored = new Set(['.git', 'node_modules', 'tests', 'assets', 'books', 'docs']);
  async function entries(directory = '') {
    const found = [];
    for (const entry of await readdir(new URL(directory || './', root), { withFileTypes: true })) {
      if (entry.name.startsWith('.') || ignored.has(entry.name)) continue;
      const path = `${directory}${entry.name}`;
      // Local game build/viewport captures are not source pages or public routes.
      if (path === 'core-descent/dist' || path === 'core-descent/qa') continue;
      if (entry.isDirectory()) found.push(...await entries(`${path}/`));
      else if (entry.name.endsWith('.html') && !path.startsWith('play/hidden-object/puzzles/') && !path.startsWith('play/spot-difference/puzzles/')) found.push(path);
    }
    return found;
  }
  const established = [...new Set([...MANUAL_PAGES, ...BUILD_AD_PAGES, ...RESULT_PAGES, ...WORKSPACE_PAGES, ...EXCLUDED_PAGES, DRAW_INTRO_OFFERWALL_PAGE, OFFERWALL_PAGE])];
  const categorized = [...new Set([...established, ...SOURCE_AUTO_AD_PAGES])];
  const expected = [...new Set([...categorized, ...COMPATIBILITY_PAGES, ...EVENT_NO_AD_PAGES, ...REFERENCE_NO_AD_PAGES, ...ISOLATED_TEST_PAGES])].sort();
  assert.deepEqual((await entries()).sort(), expected, 'new pages must opt into manual/result loading or explicit no-loader coverage');
  assert.equal(established.length, 54);
  assert.equal(categorized.length, 55);
  assert.equal(expected.length, 55 + COMPATIBILITY_PAGES.length + EVENT_NO_AD_PAGES.length + REFERENCE_NO_AD_PAGES.length + ISOLATED_TEST_PAGES.length);
  for (const path of SOURCE_AUTO_AD_PAGES) {
    const source = await html(path);
    assert.doesNotMatch(source, /adsbygoogle|adsense-auto|display-ads|data-display-ad/, `${path}: source has no manual provider or slot`);
  }
  for (const path of BUILD_AD_PAGES) {
    assert.doesNotMatch(await html(path), /adsbygoogle\.js|adsense-auto\.js/, `${path}: build-time manual markers do not request ads in source`);
  }
  for (const path of [...COMPATIBILITY_PAGES, ...EVENT_NO_AD_PAGES, ...REFERENCE_NO_AD_PAGES, ...ISOLATED_TEST_PAGES]) {
    assert.doesNotMatch(await html(path), /adsbygoogle|adsense-auto|display-ads|data-display-ad|adsense-offerwall/, `${path}: compatibility and factual event pages have no ad loader`);
  }
  for (const path of expected.filter(path => path !== OFFERWALL_PAGE)) assert.doesNotMatch(await html(path), /adsbygoogle\.js|adsense-auto\.js/, path);
  const output = await html(OFFERWALL_PAGE);
  assert.doesNotMatch(output, /adsense-auto\.js|adsbygoogle\.js/, 'output work no longer loads an unconditional provider');
  assert.match(output, /<script src="\/js\/adsense-offerwall-policy\.js\?rev=20261118-draw-display-ad-1"><\/script>\s*<script type="module" src="\/js\/tool-offerwall-entry\.mjs\?rev=20261111-output-offerwall-1"><\/script>/);
  assert.doesNotMatch(await html('output/index.html'), /adsbygoogle\.js|adsense-auto\.js/);
});

test('ads.txt seller and privacy disclosure agree with the installed publisher', async () => {
  assert.equal((await html('ads.txt')).trim(), 'google.com, pub-9801602250480253, DIRECT, f08c47fec0942fa0');
  const privacy = await html('privacy/index.html');
  assert.match(privacy, /Google AdSense/);
  assert.match(privacy, /無料/);
  assert.match(privacy, /すべての制作機能を無料で利用できます。リワードによる個別の機能解放や期限付き特典は設けません/);
  assert.match(privacy, /ツールの利用開始前の入口では、GoogleのOfferwallを表示する場合があります/);
  assert.match(privacy, /広告視聴とアクセス条件は、Offerwallの画面で案内します/);
  assert.match(privacy, /出力ツールでは、新規利用、保存済み作業の再開、Draw・カメラ・音楽からの新しい端末内受け渡しについて、実際に使う出力画面の準備ができた後に表示を許可する場合があります/);
  assert.match(privacy, /出力ツールでは、設定の変更やダウンロード操作をきっかけに、Offerwallの新たな表示許可や再要求を行いません/);
  assert.match(privacy, /その他のツールでは、作業の再開、制作・プレイの途中や保存時に、新たな表示を許可しない制御を行います/);
  assert.match(privacy, /広告用スクリプトがページ内の作品情報や同じサイトのブラウザー内保存領域へ技術上アクセスできない構成ではありません/);
  assert.match(privacy, /配信元がすでに受け付けた案内の表示時点まではサイト側で保証できず/);
  assert.doesNotMatch(privacy, /期間限定で特典対象の全機能|開放期間中は、報酬型広告/);
  assert.doesNotMatch(privacy, /広告視聴で60分間のリワード記録を受け取れます/);
  assert.doesNotMatch(privacy, /広告を.*1時間追加|残り時間の上限は2時間/);
});
