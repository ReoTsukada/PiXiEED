import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(new URL('../..', import.meta.url).pathname);
const pages = [
  ['index.html', '/', 'site'], ['explore/index.html', '/explore/', 'site'], ['welcome/index.html', '/welcome/', 'site'],
  ['globe/index.html', '/globe/', 'globe'], ['tools/index.html', '/tools/', 'tools'], ['output/index.html', '/output/', 'output'],
  ['draw/index.html', '/draw/', 'draw'],
  ['draw/about/index.html', '/draw/about/', 'draw'], ['camera/index.html', '/camera/', 'camera'], ['audio/index.html', '/audio/', 'audio'], ['jigsaw/index.html', '/jigsaw/', 'jigsaw'],
  ['spot-difference/index.html', '/spot-difference/', 'spot-difference'], ['hidden-object/index.html', '/hidden-object/', 'hidden-object'],
  ['play/spot-difference/index.html', '/play/spot-difference/', 'spot-game'], ['play/hidden-object/index.html', '/play/hidden-object/', 'find-game'], ['game/index.html', '/game/', 'game'], ['pixel-camera.html', '/pixel-camera.html', 'camera'],
  ['telescope/index.html', '/telescope/', 'telescope'], ['about/index.html', '/about/', 'site'], ['guide/index.html', '/guide/', 'site'],
  ['privacy/index.html', '/privacy/', 'site'], ['books/index.html', '/books/', 'site'], ['stores/index.html', '/stores/', 'stores'],
  ['stores/ecowashcafe-nakanoshima.html', '/stores/ecowashcafe-nakanoshima.html', 'site'], ['collection/index.html', '/collection/', 'site'],
];
const sitemapExcludedPaths = new Set(['/draw/about/', '/pixel-camera.html', '/game/', '/telescope/', '/collection/']);
const nonIndexableLegacyRoutes = new Set(['/draw/about/', '/pixel-camera.html']);
const canonicalPathOverrides = new Map([
  ['/draw/about/', '/draw/'],
  ['/pixel-camera.html', '/camera/'],
]);
const sitemapPages = pages
  .filter(([, path]) => !sitemapExcludedPaths.has(path));
const eventIds = JSON.parse(readFileSync(resolve(root, 'events/catalog.json'), 'utf8')).ids;
sitemapPages.splice(sitemapPages.findIndex(([, path]) => path === '/jigsaw/') + 1, 0, ['core-descent/index.html', '/core-descent/']);
sitemapPages.splice(sitemapPages.findIndex(([, path]) => path === '/privacy/') + 1, 0, ['terms/index.html', '/terms/']);
sitemapPages.push(
  ['help/index.html', '/help/'], ['glossary/index.html', '/glossary/'],
  ['learn/index.html', '/learn/'],
  ['learn/pixel-grid/index.html', '/learn/pixel-grid/'],
  ['learn/silhouette/index.html', '/learn/silhouette/'],
  ['learn/outline/index.html', '/learn/outline/'],
  ['learn/outline-and-antialiasing/index.html', '/learn/outline-and-antialiasing/'],
  ['learn/color-lighting/index.html', '/learn/color-lighting/'],
  ['learn/pixel-clusters/index.html', '/learn/pixel-clusters/'],
  ['learn/dithering/index.html', '/learn/dithering/'],
  ['learn/pixel-art-blurry/index.html', '/learn/pixel-art-blurry/'],
  ['learn/pixel-circle/index.html', '/learn/pixel-circle/'],
  ['learn/animation-effects/index.html', '/learn/animation-effects/'],
  ['projects/pixfind/index.html', '/projects/pixfind/']
);
sitemapPages.push(['events/index.html', '/events/'], ...eventIds.map(id => [`events/${id}/index.html`, `/events/${id}/`]));
const artworkLabels = {
  site: 'つくる・あそぶ・つながる', tools: '制作ツール', draw: 'ドット絵を描く', audio: '音をつくる',
  jigsaw: 'ジグソーパズル', 'spot-difference': 'まちがい探し', 'hidden-object': 'もの探し',
  'spot-game': 'ドット絵間違い探し', 'find-game': 'ドット絵もの探し', game: 'ゲームをつくる', camera: 'ドットカメラ', telescope: '天体を見つける',
};
const toolArtworkAlts = {
  draw: 'PiXiEEDのロゴと「ドット絵を描く」のアイコン', camera: 'PiXiEEDのロゴと「写真をドット絵に変換」のアイコン',
  audio: 'PiXiEEDのロゴと「音をつくる」のアイコン', output: 'PiXiEEDのロゴと「画像・動画と音楽を合成」のアイコン',
  jigsaw: 'PiXiEEDのロゴと「ジグソーパズル」のアイコン',
  'spot-game': 'PiXiEEDのロゴと「ドット絵間違い探し」のアイコン',
  'find-game': 'PiXiEEDのロゴと「ドット絵もの探し」のアイコン',
  globe: 'PiXiEEDのロゴと「世界地図で作品を探す」のアイコン',
  stores: 'PiXiEEDのロゴと「作品に会えるお店」のアイコン',
};

function read(relativePath) { return readFileSync(resolve(root, relativePath), 'utf8'); }
function values(html, attribute, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...html.matchAll(new RegExp(`<meta\\b(?=[^>]*\\b${attribute}=["']${escaped}["'])[^>]*\\bcontent=["']([^"']*)["'][^>]*>`, 'gi'))].map((match) => match[1]);
}
function pngDimensions(relativePath) {
  const png = readFileSync(resolve(root, relativePath));
  assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', `${relativePath} is PNG`);
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

test('pages carry one canonical, branded OGP and Twitter preview with the assigned artwork', () => {
  for (const [file, path, imageName] of pages) {
    const source = read(file);
    const head = source.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
    assert.ok(head, `${file} has head`);
    assert.equal((head.match(/<title\b/gi) || []).length, 1, `${file} has one title`);
    const title = head.match(/<title>([^<]+)<\/title>/i)?.[1];
    const description = values(head, 'name', 'description');
    assert.ok(title && title.length > 3, `${file} has a useful title`);
    assert.equal(description.length, 1, `${file} has exactly one description`);
    assert.ok(description[0].length >= 20, `${file} has a specific description`);
    const canonicalPath = canonicalPathOverrides.get(path) || path;
    const canonicalTags = [...head.matchAll(/<link\b(?=[^>]*rel=["']canonical["'])[^>]*href=["']([^"']+)["'][^>]*>/gi)];
    assert.equal(canonicalTags.length, 1, `${file} has one canonical`);
    assert.equal(canonicalTags[0][1], `https://pixieed.jp${canonicalPath}`);
    assert.equal(values(head, 'property', 'og:type')[0], 'website');
    for (const name of ['og:type', 'og:site_name', 'og:locale', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:type', 'og:image:width', 'og:image:height', 'og:image:alt']) {
      assert.equal(values(head, 'property', name).length, 1, `${file} has one ${name}`);
    }
    assert.equal(values(head, 'property', 'og:site_name')[0], 'PiXiEED');
    assert.equal(values(head, 'property', 'og:locale')[0], 'ja_JP');
    assert.equal(values(head, 'property', 'og:title')[0], title);
    assert.equal(values(head, 'property', 'og:description')[0], description[0]);
    assert.equal(values(head, 'property', 'og:url')[0], `https://pixieed.jp${canonicalPath}`);
    const imageUrl = `https://pixieed.jp/assets/og/${imageName}.png`;
    assert.equal(values(head, 'property', 'og:image')[0], imageUrl);
    assert.equal(values(head, 'property', 'og:image:type')[0], 'image/png');
    assert.equal(values(head, 'property', 'og:image:width')[0], '1200');
    assert.equal(values(head, 'property', 'og:image:height')[0], '630');
    const introArtworkAlts = {
      'draw/about/index.html': 'PiXiEEDrawのドット絵アイコン',
      'camera/index.html': 'PiXiEEDrawのカメラモードのアイコン',
      'pixel-camera.html': 'PiXiEEDrawのカメラモードのアイコン',
    };
    const expectedAlt = introArtworkAlts[file] || toolArtworkAlts[imageName] || `PiXiEEDのロゴと「${artworkLabels[imageName]}」${imageName === 'site' ? '' : 'のアイコン'}`;
    assert.equal(values(head, 'property', 'og:image:alt')[0], expectedAlt);
    assert.deepEqual(values(head, 'name', 'twitter:card'), ['summary_large_image']);
    for (const name of ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt']) {
      assert.equal(values(head, 'name', name).length, 1, `${file} has one ${name}`);
    }
    assert.equal(values(head, 'name', 'twitter:title')[0], title);
    assert.equal(values(head, 'name', 'twitter:description')[0], description[0]);
    assert.equal(values(head, 'name', 'twitter:image')[0], imageUrl);
    assert.equal(values(head, 'name', 'twitter:image:alt')[0], expectedAlt);
    assert.deepEqual(pngDimensions(`assets/og/${imageName}.png`), [1200, 630]);
    assert.equal((head.match(/rel=["']canonical["']/gi) || []).length, 1);
    assert.doesNotMatch(head, /assets\/brand\/pixieed-logo.*(?:og:image|twitter:image)/i);
    if (nonIndexableLegacyRoutes.has(path)) {
      assert.match(head, /<meta\s+name=["']robots["']\s+content=["']noindex,follow["']/i, `${file}: legacy route must not be indexed`);
    }
  }
});

test('generated event pages share the event preview image and a visual description', () => {
  const generator = read('scripts/generate-event-pages.mjs');
  assert.equal((generator.match(/assets\/og\/events\.png/g) || []).length, 4, 'hub and event pages set both OGP and Twitter images');
  assert.equal((generator.match(/PiXiEEDのロゴと「ドット絵イベント」のアイコン/g) || []).length, 4, 'both image descriptions are included for hub and event pages');
  assert.equal((generator.match(/twitter:image:alt/g) || []).length, 2, 'both templates include Twitter image descriptions');
  assert.doesNotMatch(generator, /assets\/og\/site\.png/);
});

test('output landing describes supported capabilities and legacy work links to the private route', () => {
  const source = read('output/index.html');
  assert.match(source, /id="page-title"/);
  assert.match(source, /href="\/output\/work\/"/);
  assert.match(source, /<table class="capability-table">/);
  assert.match(source, /GIF・動画\＋音楽/);
  assert.match(source, /GIFの映像を音楽に合わせた長さで繰り返し/);
  assert.match(source, /PNG・JPEG・WebP・GIF・SVG/);
  assert.match(source, /WebP出力はブラウザー対応時/);
  assert.match(source, /アニメWebPの出力には対応していません/);
  assert.match(source, /JPEG・WebPは非可逆圧縮/);
  assert.match(source, /location\.replace\(`\/output\/work\/\?id=\$\{encodeURIComponent\(ids\[0\]\)\}`\)/);
  assert.doesNotMatch(source, /\$\{current\.search\}|current\.hash/);
  assert.doesNotMatch(source, /name=['"]robots['"][^>]+noindex/);
  assert.doesNotMatch(source, /ratingValue|aggregateRating|priceCurrency/);
});

test('pages use the unified brand icons and app manifest', () => {
  assert.deepEqual(pngDimensions('favicon-96.png'), [96, 96]);
  assert.deepEqual(pngDimensions('apple-touch-icon.png'), [180, 180]);
  assert.equal(readFileSync(resolve(root, 'favicon.ico')).readUInt16LE(0), 0);
  assert.ok(read('manifest.webmanifest').includes('PiXiEED'));
  for (const [file] of pages) {
    const head = read(file).match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)[1];
    assert.match(head, /<link rel="icon" href="\/favicon-96\.png" sizes="96x96" type="image\/png">/);
    assert.match(head, /<link rel="icon" href="\/favicon\.ico" sizes="any">/);
    assert.match(head, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png" sizes="180x180">/);
    assert.match(head, /<link rel="manifest" href="\/manifest\.webmanifest">/);
  }
});

test('sitemap lists the clean public page URLs without retired and private routes', () => {
  const sitemap = read('sitemap.xml');
  const actual = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const expected = sitemapPages.map(([, path]) => `https://pixieed.jp${path}`);
  assert.deepEqual(actual, expected);
  assert.equal(new Set(actual).size, actual.length, 'no duplicate URLs');
  assert.doesNotMatch(sitemap, /https:\/\/pixieed\.jp\/pixiee-lens\//);
  for (const path of nonIndexableLegacyRoutes) {
    assert.ok(!actual.includes(`https://pixieed.jp${path}`), `${path}: legacy route is excluded from sitemap`);
  }
  assert.doesNotMatch(sitemap, /\/(?:profile|admin|sale|localdrafts|works|gallery|game|collection|telescope)\//i);
  const feed = read('feed/index.html');
  const feedHead = feed.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
  assert.ok(feedHead, 'feed compatibility route has a head');
  assert.match(feedHead, /<meta\s+name=["']robots["']\s+content=["']noindex,nofollow["']/i, 'feed compatibility route remains noindex');
  assert.equal([...feedHead.matchAll(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*\bhref=["']([^"']+)["'][^>]*>/gi)][0]?.[1], 'https://pixieed.jp/feed/');
  assert.ok(!actual.includes('https://pixieed.jp/feed/'), 'noindex feed compatibility route is excluded from the sitemap');
});

test('sitemap URLs point to indexable canonical pages without redirects or temporary parameters', () => {
  const sitemap = read('sitemap.xml');
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(sitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  for (const [file, path] of sitemapPages) {
    const url = new URL(`https://pixieed.jp${path}`);
    assert.equal(url.origin, 'https://pixieed.jp');
    assert.equal(url.search, '');
    assert.equal(url.hash, '');
    const head = read(file).match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
    assert.ok(head, `${file}: exists and has a head`);
    const canonical = [...head.matchAll(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*\bhref=["']([^"']+)["'][^>]*>/gi)];
    assert.equal(canonical.length, 1, `${file}: one canonical URL`);
    assert.equal(canonical[0][1], url.href, `${file}: self canonical`);
    assert.doesNotMatch(head, /<meta\b(?=[^>]*\bname=["'](?:robots|googlebot)["'])[^>]*\b(?:noindex|none)\b/i, `${file}: allows indexing`);
    assert.doesNotMatch(head, /<meta\b[^>]*\bhttp-equiv=["']refresh["']/i, `${file}: not a forwarding page`);
  }
});


test('private output workspace is excluded from indexing and keeps only generic metadata', () => {
  const source = read('output/work/index.html');
  const head = source.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
  assert.ok(head);
  assert.match(head, /<meta name="robots" content="noindex, nofollow">/);
  assert.doesNotMatch(head, /<link\b(?=[^>]*\brel=["']canonical["'])/i);
  assert.doesNotMatch(head, /property=["']og:url["']|twitter:url/i);
  assert.doesNotMatch(head, /<meta[^>]+(?:personal|private|作品名|ファイル名)/i);
  assert.match(source, /id="output-music-total-plays"/);
  assert.match(source, /id="output-music-source"/);
  assert.match(source, /<option value="1" selected>1回（初期設定）<\/option>/);
  assert.match(source, /<option value="8">8回<\/option>/);
  assert.match(source, /video\/mp4,video\/webm,\.mp4,\.webm/);
  assert.match(source, /音声の再生回数/);
  assert.match(source, /音楽の速さや高さは変わりません/);
  assert.doesNotMatch(read('sitemap.xml'), /https:\/\/pixieed\.jp\/output\/work/);
});

test('robots.txt announces the root and conversion sitemaps without blocking their public routes', () => {
  const robots = read('robots.txt');
  assert.deepEqual([...robots.matchAll(/^Sitemap:\s*(\S+)\s*$/gmi)].map(([, url]) => url), ['https://pixieed.jp/sitemap.xml', 'https://pixieed.jp/output/sitemap.xml']);
  const blockedPaths = [...robots.matchAll(/^Disallow:\s*(\S+)\s*$/gmi)].map(([, path]) => path);
  const conversionUrls = [...read('output/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
  assert.deepEqual(conversionUrls, ['https://pixieed.jp/output/', 'https://pixieed.jp/output/gif-speed/', 'https://pixieed.jp/output/text/']);
  for (const [, path] of [...sitemapPages, ...conversionUrls.map(url => [null, new URL(url).pathname])]) {
    assert.ok(!blockedPaths.some((blocked) => path.startsWith(blocked)), `${path}: crawlable`);
  }
});
