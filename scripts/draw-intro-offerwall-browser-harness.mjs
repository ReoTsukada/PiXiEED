import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const origin = 'https://pixieed.jp';
const intro = new URL('/draw/intro/', origin);
const assets = new Map();
for (const path of ['draw/intro/index.html', 'js/adsense-offerwall-policy.js',
  'js/tool-offerwall-entry.mjs', 'data/site-config.js']) {
  assets.set('/' + path, await readFile(path, 'utf8'));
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
          return route.fulfill({ contentType:url.pathname.endsWith('/') ? 'text/html' : 'text/javascript', body });
        });
        await page.goto(intro.href);
        assert.equal(requests, 1);
        assert.equal(await page.evaluate(() => window.__PIXIEED_OFFERWALL_ENTRY__.isEligible()), true);
        await page.getByRole('link', {name:'作業を始める'}).click();
        await page.waitForURL(origin + '/tools/start/draw/');
        await page.waitForTimeout(550);
        assert.equal(await page.locator('[data-mock-offerwall]').count(), 0);
        assert.equal(requests, 1);
        await page.close();
      }
    }
    console.log(browserType.name() + ': 27 isolated introduction cases passed');
  } finally { await browser.close(); }
}
