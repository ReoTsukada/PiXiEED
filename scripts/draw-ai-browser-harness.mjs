import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';

const revisions=JSON.parse(await readFile(new URL('../tests/runtime-cache-revisions.json',import.meta.url),'utf8'));

const base=process.env.PIXIEED_BROWSER_BASE_URL||'http://127.0.0.1:4189';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const runtime=process.env.PIXIEED_PLAYWRIGHT_MODULE;
if(!runtime)throw new Error('Set PIXIEED_PLAYWRIGHT_MODULE to the Playwright entry point.');
const {chromium}=await import(pathToFileURL(runtime).href);
const browser=await chromium.launch({headless:true,...(process.env.PIXIEED_CHROMIUM_EXECUTABLE?{executablePath:process.env.PIXIEED_CHROMIUM_EXECUTABLE}:{})});
try{
  for(const viewport of [{width:1280,height:720},{width:390,height:844}]){
    const context=await browser.newContext({viewport,serviceWorkers:'block'});
    const page=await context.newPage();let calls=0,correction=null,visibleBeforeReview=false,streamScenario=0;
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
        const request=JSON.parse(route.request().postData()||'{}');
        let body;
        if(streamScenario===1){
          streamScenario=2;
          const grid={kind:'grid',at:{x:5,y:5},colors:['#ff0000'],rows:['00','00']};
          const event=(name,data)=>'event: '+name+'\ndata: '+JSON.stringify(data)+'\n\n';
          const events=event('edit_rows',{index:0,offset:0,edit:{...grid,rows:['00']}})+
            event('edit_rows',{index:0,offset:1,edit:{...grid,at:{x:5,y:6},rows:['00']}})+
            event('edit',{index:0,edit:grid,rowsStreamed:true})+
            event('result',{status:200,body:{tool:'apply_edits',args:{edits:[grid]},continuation:'mock'}});
          return route.fulfill({contentType:'text/event-stream',headers,body:events});
        }else if(streamScenario===2){
          if(request.review){streamScenario=3;body={tool:'review_result',args:{accepted:true,issues:[]}};}
          else body={tool:'finish',args:{message:'逐次描画完了'},continuation:'mock'};
        }else if(correction){
          if(request.review)visibleBeforeReview=await page.evaluate(()=>window.testPixel()>=0);
          body=correction.shift();
        }else body=request.review?{tool:'review_result',args:{accepted:true,issues:[]}}:calls===1?{tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:2,y:3}],color:'#ff0000',size:1}]},continuation:'mock'}:
          {tool:'finish',args:{message:'赤い点を描きました。',memory:{}},continuation:'mock'};
        return route.fulfill({contentType:'text/event-stream',headers,body:'event: result\ndata: '+JSON.stringify({status:200,body})+'\n\n'});
      }
      if(url.origin!==new URL(base).origin)return route.abort();
      if(url.pathname==='/draw/editor.html'){
        const response=await route.fetch();
        const html=(await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('</body>',`<script type="module">
          import {mountCreationRuntime} from '/js/creation/creation-runtime.mjs?rev=${revisions['js/creation/creation-runtime.mjs']}';
          import {openAssistant} from '/js/creation/draw-assistant.mjs?rev=${revisions['js/creation/draw-assistant.mjs']}';
          import {getAnimationCelDocument} from '/js/creation/animation-core.mjs?rev=20261116-normal-release-2';
          try{
            const rt=await mountCreationRuntime({requestedMode:'draw',restoreLast:false});
            window.testDraw=rt.draw;
            window.testPixel=()=>{const s=rt.draw.getAgentState({includePixels:false});return getAnimationCelDocument(rt.draw.getTimeline(),s.active.frameId,s.active.layerId).pixels[3*s.width+2];};
            window.testPixelAt=(x,y)=>{const s=rt.draw.getAgentState({includePixels:false});return getAnimationCelDocument(rt.draw.getTimeline(),s.active.frameId,s.active.layerId).pixels[y*s.width+x];};
            window.testCount=()=>{const s=rt.draw.getAgentState({includePixels:false});return getAnimationCelDocument(rt.draw.getTimeline(),s.active.frameId,s.active.layerId).pixels.filter(p=>p>=0).length;};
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
    const originalCount=await page.evaluate(()=>window.testCount());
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
    assert.equal(await page.evaluate(()=>window.testCount()),originalCount,'Undo restores all pixels');
    await page.locator('.px-assist-panel:visible textarea').fill('では、赤い薔薇を書いてください');
    await page.locator('.px-assist-panel:visible .px-assist-send').click();
    try{await page.getByText('赤い薔薇を描画しました。',{exact:false}).waitFor({timeout:10000});}
    catch(error){console.error('Rose diagnostics',{calls,panel:await page.locator('.px-assist-panel:visible').innerText()});throw error;}
    assert.equal(calls,3,'The local rose renderer must not call the API');
    await page.evaluate(()=>window.testDraw.undo());
    assert.equal(await page.evaluate(()=>window.testPixel()),original);
    correction=[
      {tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:2,y:3},{x:3,y:3}],color:'#ff0000',size:1}]},continuation:'mock'},
      {tool:'finish',args:{message:'初稿'},continuation:'mock'},
      {tool:'review_result',args:{accepted:false,issues:['右の点を白く']},continuation:'mock'},
      {tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:3,y:3}],color:'#ffffff',size:1}]},continuation:'mock'},
      {tool:'finish',args:{message:'部分修正完了'},continuation:'mock'},
      {tool:'review_result',args:{accepted:true,issues:[]}}
    ];
    await page.locator('.px-assist-panel:visible textarea').fill('赤い点を二つ描いて');
    await page.locator('.px-assist-panel:visible .px-assist-send').click();
    await page.getByText('部分修正完了',{exact:false}).waitFor({timeout:20000});
    assert.equal(correction.length,0);assert.equal(visibleBeforeReview,true);
    assert.notEqual(await page.evaluate(()=>window.testPixelAt(2,3)),await page.evaluate(()=>window.testPixelAt(3,3)));
    correction=null;streamScenario=1;
    await page.locator('.px-assist-panel:visible textarea').fill('グリッドを描いて');
    await page.locator('.px-assist-panel:visible .px-assist-send').click();
    await page.getByText('逐次描画完了',{exact:false}).waitFor({timeout:20000});
    assert.equal(streamScenario,3);
    assert.equal(await page.evaluate(()=>window.testPixelAt(5,5)),await page.evaluate(()=>window.testPixelAt(5,6)));
    assert.ok(await page.evaluate(()=>window.testPixelAt(5,5)>=0));
    console.log('Passed AI chat and undo',viewport);
    await context.close();
  }
}finally{await browser.close();}
