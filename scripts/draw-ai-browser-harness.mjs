import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const base=process.env.PIXIEED_BROWSER_BASE_URL||'http://127.0.0.1:4189';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const runtime=process.env.PIXIEED_PLAYWRIGHT_MODULE;
if(!runtime)throw new Error('Set PIXIEED_PLAYWRIGHT_MODULE to the Playwright entry point.');
const {chromium}=await import(pathToFileURL(runtime).href);
const browser=await chromium.launch({headless:true,...(process.env.PIXIEED_CHROMIUM_EXECUTABLE?{executablePath:process.env.PIXIEED_CHROMIUM_EXECUTABLE}:{})});
try{
  for(const viewport of [{width:1280,height:720},{width:390,height:844}]){
    const context=await browser.newContext({viewport,serviceWorkers:'block'});
    const page=await context.newPage();let calls=0;
    await page.addInitScript(()=>localStorage.setItem('PiXiEED:legacy-owner-session:v1',JSON.stringify({
      access_token:'test',refresh_token:'test',user_id:'00000000-0000-4000-8000-000000000001'
    })));
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==new URL(base).origin&&route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{
        'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'
      }});
      if(url.pathname.endsWith('/auth/v1/user'))return route.fulfill({json:{
        id:'00000000-0000-4000-8000-000000000001',email:'test@example.com',is_anonymous:false,email_confirmed_at:'2026-01-01T00:00:00Z'
      },headers:{'access-control-allow-origin':'*'}});
      if(url.pathname.endsWith('/functions/v1/draw-ai-agent')){
        const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'};
        if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
        calls++;
        const body=JSON.parse(route.request().postData()||'{}').review?{tool:'review_result',args:{accepted:true,issues:[]}}:calls===1?{tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:2,y:3}],color:'#ff0000',size:1}]},continuation:'mock'}:
          {tool:'finish',args:{message:'赤い点を描きました。',memory:{}},continuation:'mock'};
        return route.fulfill({contentType:'text/event-stream',headers,body:'event: result\ndata: '+JSON.stringify({status:200,body})+'\n\n'});
      }
      if(url.origin!==new URL(base).origin)return route.abort();
      if(url.pathname==='/draw/editor.html'){
        const response=await route.fetch();
        const html=(await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('</body>',`<script type="module">
          import {mountCreationRuntime} from '/js/creation/creation-runtime.mjs?rev=20261215-agent-2';
          import {openAssistant} from '/js/creation/draw-assistant.mjs?rev=20261215-agent-2';
          import {getAnimationCelDocument} from '/js/creation/animation-core.mjs?rev=20261116-normal-release-2';
          try{
            const rt=await mountCreationRuntime({requestedMode:'draw',restoreLast:false});
            window.testDraw=rt.draw;
            window.testPixel=()=>{const s=rt.draw.getAgentState({includePixels:false});return getAnimationCelDocument(rt.draw.getTimeline(),s.active.frameId,s.active.layerId).pixels[3*s.width+2];};
            openAssistant(rt.draw,null,()=>true,null,'ai');window.testReady=true;
          }catch(e){window.testError=e.stack;}
        </script></body>`);
        return route.fulfill({response,body:html});
      }
      return route.continue();
    });
    await page.goto(base+'/draw/editor.html');
    await page.waitForFunction(()=>window.testReady||window.testError,{},{timeout:30000});
    assert.equal(await page.evaluate(()=>window.testError),undefined);
    const board=page.locator('.draw-board'),before=await board.boundingBox();
    assert.ok(before&&before.width>0&&before.height>0);
    const original=await page.evaluate(()=>window.testPixel());
    await page.locator('.px-assist-panel:visible textarea').fill('赤い点を描いて');
    await page.locator('.px-assist-panel:visible .px-assist-send').click();
    try {
      await page.getByText('赤い点を描きました。',{exact:false}).waitFor({timeout:20000});
    } catch(error) {
      console.error('AI browser diagnostics', {calls, panel:await page.locator('.px-assist-panel:visible').innerText(),
        state:await page.evaluate(()=>({busy:window.testDraw.getAgentState({includePixels:false}).busy,shared:window.testDraw.isSharedCanvas()}))});
      throw error;
    }
    assert.equal(calls,3);
    assert.notEqual(await page.evaluate(()=>window.testPixel()),original);
    const after=await board.boundingBox();
    assert.deepEqual(after,before,'AI chat must retain the canvas position');
    await page.evaluate(()=>window.testDraw.undo());
    assert.equal(await page.evaluate(()=>window.testPixel()),original);
    await page.locator('.px-assist-panel:visible textarea').fill('では、赤い薔薇を書いてください');
    await page.locator('.px-assist-panel:visible .px-assist-send').click();
    await page.getByText('赤い薔薇を描画しました。',{exact:false}).waitFor({timeout:20000});
    assert.equal(calls,3,'The local rose renderer must not call the API');
    await page.evaluate(()=>window.testDraw.undo());
    assert.equal(await page.evaluate(()=>window.testPixel()),original);
    console.log('Passed AI chat and undo',viewport);
    await context.close();
  }
}finally{await browser.close();}
