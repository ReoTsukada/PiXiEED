import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium, webkit } from 'playwright';

const origin = 'https://pixieed.jp';
const intro = new URL('/draw/intro/', origin);
const assets = new Map();
for (const path of ['draw/intro/index.html', 'js/adsense-offerwall-policy.js',
  'js/tool-offerwall-entry.mjs', 'data/site-config.js', 'css/site.css', 'css/tool-intro.css',
  'assets/screenshots/previews/draw-pc-maou-480.webp', 'assets/screenshots/previews/draw-pc-maou-960.webp']) {
  assets.set('/' + path, await readFile(path));
}
for (const browserType of [chromium, webkit]) {
  const browser = await browserType.launch();
  try {
    for (const [width, height] of [[320,568],[360,800],[390,844],[412,915],[844,390],[768,1024],[1280,720],[1920,1080],[2560,1440]]) {
      for (const response of ['late', 'empty', 'blocked']) {
        const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: 'block' });
        let requests = 0;
        await page.route('**/*', async route => {
          const url = new URL(route.request().url());
          if (url.hostname === 'pagead2.googlesyndication.com') {
            requests++;
            if (response === 'blocked') return route.abort();
            const body = response === 'late' ? "setTimeout(() => { document.body.dataset.mockOfferwall = '1' }, 500)" : '';
            return route.fulfill({contentType:'text/javascript', body});
          }
          if (url.origin !== origin) return route.abort();
          if (url.pathname === '/tools/start/draw/') {
            return route.fulfill({ contentType:'text/html', body:'<title>Mock workspace</title><body></body>' });
          }
          const body = assets.get(url.pathname === intro.pathname ? '/draw/intro/index.html' : url.pathname);
          if (!body) return route.abort();
          const types = { css: 'text/css', webp: 'image/webp', js: 'text/javascript', mjs: 'text/javascript' };
          const contentType = url.pathname === intro.pathname ? 'text/html' : types[url.pathname.split('.').at(-1)];
          return route.fulfill({ contentType, body });
        });
        await page.goto(intro.href);
        assert.equal(requests, 1);
        assert.equal(await page.evaluate(() => window.__PIXIEED_OFFERWALL_ENTRY__.isEligible()), true);
        const start = page.getByRole('link', {name:'作業を始める'});
        assert(await start.isVisible());
        const layout = await page.evaluate(() => {
          const heading = document.querySelector('h1');
          const startLink = document.querySelector('.tool-intro__start');
          const example = document.querySelector('.draw-guide__example img');
          const action = startLink.getBoundingClientRect();
          return {
            overflow: document.documentElement.scrollWidth > innerWidth,
            headingSize: parseFloat(getComputedStyle(heading).fontSize),
            actionHeight: action.height,
            actionBottom: action.bottom,
            exampleLoaded: example.complete && example.naturalWidth > 0,
          };
        });
        assert.equal(layout.overflow, false);
        assert(layout.headingSize <= (width <= 412 ? 32 : 48));
        assert(layout.actionHeight >= 44 && layout.actionBottom <= height);
        assert.equal(layout.exampleLoaded, true);
        await start.click();
        await page.waitForURL(origin + '/tools/start/draw/?workspace=1&new=1');
        await page.waitForTimeout(550);
        assert.equal(await page.locator('[data-mock-offerwall]').count(), 0);
        assert.equal(requests, 1);
        await page.close();
      }
    }
    const build = process.argv[2];
    if (build) {
      const root = resolve(build);
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      const media = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
        '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
      await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        const file = resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
        if (!file.startsWith(root + sep)) return route.abort();
        try {
          return await route.fulfill({ contentType: media[extname(file)] || 'application/octet-stream', body: await readFile(file) });
        } catch {
          return route.fulfill({ status: 404, body: 'Missing build file' });
        }
      });
      await page.goto(origin + '/tools/start/draw/');
      await page.locator('#project-start-picker').waitFor({ state: 'visible' });
      await page.waitForFunction(() => window.__PIXIEED_OFFERWALL_ENTRY__.isEligible());
      assert.equal(await page.locator('#project-start-picker').evaluate(node => node.matches(':modal')), false);
      await page.locator('#project-start-new').click();
      await page.waitForURL(url => url.pathname === '/tools/start/draw/' && url.searchParams.has('workspace'));
      await page.waitForFunction(() => window.__PIXIEED_CREATION_HOST__?.runtime);
      assert.equal(await page.locator('#project-start-picker').isVisible(), false);
      assert.equal(await page.evaluate(() => window.__PIXIEED_OFFERWALL_ENTRY__.isEligible()), false);
      await page.close();
    }
    console.log(browserType.name() + ': 27 isolated introduction cases passed');
  } finally { await browser.close(); }
}
