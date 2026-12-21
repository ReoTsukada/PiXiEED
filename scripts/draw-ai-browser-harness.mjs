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
    const referenceCalls=[];const page=await context.newPage();let checkedViews=false,cyclePreview=false,calls=0,correction=null,visibleBeforeReview=false,streamScenario=0;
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
        const reference=request.editor?.referenceImage;
        if(reference)referenceCalls.push([reference.attached,reference.structure.holes,request.images.length]);
        if(request.review&&request.observations?.quality?.views?.parts&&request.images.length===1)checkedViews=true;
        if(request.editor?.preview?.cycle?.count===4&&request.images.length===2)cyclePreview=true;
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
    await page.locator('.px-assist-panel:visible .px-assist-send[aria-label="送信"]').click();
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
    const ref=page.locator('.px-assist-panel:visible [data-reference]');
    const pick=async()=>{
      const buffer=Buffer.from(await page.evaluate(()=>{
        const c=document.createElement('canvas');c.width=c.height=16;
        const g=c.getContext('2d');g.fillRect(2,2,12,12);g.clearRect(5,5,6,6);
        return c.toDataURL().split(',')[1];
      }),'base64');
      await page.locator('.px-assist-panel:visible input[type=file]').setInputFiles({name:'ring.png',mimeType:'image/png',buffer});
      await ref.locator('img').waitFor({timeout:5000});
    };
    await pick();await ref.click();
    assert.equal(await ref.getAttribute('aria-pressed'),'false');
    await pick();assert.equal(calls,3);
    correction=[
      {tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:2,y:3}],color:'#ff0000',size:1}]},continuation:'mock'},
      {tool:'finish',args:{message:'参考画像を確認しました'},continuation:'mock'},
      {tool:'review_result',args:{accepted:true,issues:[]}}
    ];
    await page.locator('.px-assist-panel:visible textarea').fill('参考画像の左上に赤い点を描いて');
    await page.locator('.px-assist-panel:visible .px-assist-send[aria-label="送信"]').click();
    await page.getByText('参考画像を確認しました',{exact:false}).waitFor({timeout:15000});
    assert.deepEqual(referenceCalls,[[true,1,2],[false,1,1],[true,1,2]]);
    assert.equal(await ref.getAttribute('aria-pressed'),'false');
    await page.evaluate(()=>window.testDraw.undo());
    correction=[
      {tool:'apply_edits',args:{edits:[{kind:'scene',key:'#ffebcd',ambient:'#282345',light:'nw',parts:[
        {name:'facet',role:'mass',material:'glass',color:'#45b3cb',points:[{x:1,y:3},{x:4,y:1},{x:8,y:3},{x:5,y:9}]}
      ]}]},continuation:'mock'},
      {tool:'finish',args:{message:'パーツを確認しました'},continuation:'mock'},
      {tool:'review_result',args:{accepted:true,issues:[]}}
    ];
    await page.locator('.px-assist-panel:visible textarea').fill('宝石を描いて');
    await page.locator('.px-assist-panel:visible .px-assist-send[aria-label="送信"]').click();
    await page.getByText('パーツを確認しました',{exact:false}).waitFor({timeout:10000});
    assert.ok(checkedViews);
    assert.ok(await page.evaluate(()=>window.testCount()>10));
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
    await page.locator('.px-assist-panel:visible .px-assist-send[aria-label="送信"]').click();
    await page.getByText('部分修正完了',{exact:false}).waitFor({timeout:20000});
    assert.equal(correction.length,0);assert.equal(visibleBeforeReview,true);
    assert.notEqual(await page.evaluate(()=>window.testPixelAt(2,3)),await page.evaluate(()=>window.testPixelAt(3,3)));
    correction=null;streamScenario=1;
    await page.locator('.px-assist-panel:visible textarea').fill('グリッドを描いて');
    await page.locator('.px-assist-panel:visible .px-assist-send[aria-label="送信"]').click();
    await page.getByText('逐次描画完了',{exact:false}).waitFor({timeout:20000});
    assert.equal(streamScenario,3);
    assert.equal(await page.evaluate(()=>window.testPixelAt(5,5)),await page.evaluate(()=>window.testPixelAt(5,6)));
    assert.ok(await page.evaluate(()=>window.testPixelAt(5,5)>=0));
    const finish={mode:'shade',from:'#ff0000',to:'#661122',light:'nw',strength:1,bounds:{x:5,y:5,width:2,height:2}};
    const colors=()=>page.evaluate(()=>[window.testPixelAt(5,5),window.testPixelAt(6,5),window.testPixelAt(5,6),window.testPixelAt(6,6)]);
    const plain=await colors();
    correction=[
      {tool:'apply_edits',args:{edits:[{kind:'finish',...finish}]},continuation:'mock'},
      {tool:'finish',args:{message:'陰影を確認しました'},continuation:'mock'},
      {tool:'review_result',args:{accepted:true,issues:[]}}
    ];
    await page.locator('.px-assist-panel:visible textarea').fill('赤い四角に左上からの光で影を付けて');
    await page.locator('.px-assist-panel:visible .px-assist-send[aria-label="送信"]').click();
    await page.getByText('陰影を確認しました',{exact:false}).waitFor({timeout:8000});
    const lit=await colors();
    assert.equal(lit[0],plain[0]);assert.notEqual(lit[3],plain[3]);
    assert.deepEqual(lit.slice(1),Array(3).fill(lit[3]));
    await page.evaluate(()=>window.testDraw.undo());
    assert.deepEqual(await colors(),plain);
    await page.evaluate(async fields=>{
      const draw=window.testDraw,s=draw.getAgentState({includePixels:false});
      await draw.executeAgentOperation({expectedRevision:s.revision,projectBinding:s.projectBinding,
        operation:{type:'pixel.finish',...fields},responseMode:'summary'},{isAuthorized:()=>true});
    },finish);
    assert.deepEqual(await colors(),lit);
    await page.evaluate(()=>window.testDraw.undo());
    assert.deepEqual(await colors(),plain);
    const layerCount=()=>page.evaluate(()=>window.testDraw.getTimeline().layers.length);
    const beforeSplit=await layerCount();
    const region={action:'split',mode:'island',name:'赤い四角',bounds:{x:5,y:5,width:2,height:2},seed:{x:5,y:5}};
    correction=[
      {tool:'apply_edits',args:{edits:[{kind:'region',...region,color:''}]},continuation:'mock'},
      {tool:'finish',args:{message:'レイヤー分割完了'},continuation:'mock'}
    ];
    await page.locator('.px-assist-panel:visible textarea').fill('赤い四角を別レイヤーに分けて');
    await page.locator('.px-assist-panel:visible .px-assist-send[aria-label="送信"]').click();
    await page.getByText('レイヤー分割完了',{exact:false}).waitFor({timeout:10000});
    assert.equal(await layerCount(),beforeSplit+2);
    assert.equal(await page.evaluate(()=>window.testCount()),4);
    await page.evaluate(()=>window.testDraw.undo());
    assert.equal(await layerCount(),beforeSplit);
    const result=await page.evaluate(async region=>{
      const draw=window.testDraw,state=draw.getAgentState({includePixels:false});
      await draw.executeAgentOperation({expectedRevision:state.revision,projectBinding:state.projectBinding,
        operation:{type:'region.edit',...region,...state.active,colorIndex:null},responseMode:'summary'},{isAuthorized:()=>true});
      return window.testCount();
    },region);
    assert.equal(result,4);
    assert.equal(await layerCount(),beforeSplit+2);
    await page.evaluate(()=>window.testDraw.undo());
    assert.equal(await layerCount(),beforeSplit);
    const resume=page.getByRole('button',{name:'未完了部分を再開（AI枠を使用）'});
    const interrupt=async()=>{
      correction=[
        {tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:1,y:1}],color:'#ff0000',size:1}]},continuation:'mock'},
        {retry:true}
      ];
      await page.locator('.px-assist-panel:visible textarea').fill('素材に点を描いて');
      await page.locator('.px-assist-panel:visible .px-assist-send[aria-label="送信"]').click();
      await resume.waitFor({timeout:6000});
    };
    await interrupt();
    correction=[{tool:'finish',args:{message:'既存の点を確認しました'}}];
    await resume.click();
    await page.getByText('既存の点を確認しました',{exact:true}).waitFor({timeout:6000});
    await page.evaluate(()=>window.testDraw.undo());
    await interrupt();
    const beforeResume=calls;
    await page.evaluate(()=>window.testDraw.undo());
    await resume.click();
    await page.getByText('作品またはアカウントが変わりました。',{exact:false}).waitFor({timeout:6000});
    assert.equal(calls,beforeResume);
    const workerCheck=await page.evaluate(async rev=>{
      const {buildScene,designScene}=await import('/js/creation/draw-native-design.mjs?rev='+rev);
      const scene={light:'nw',key:'#fff1b8',ambient:'#221133',parts:[{name:'edge',material:'metal',role:'mass',color:'#987766',points:[{x:2,y:0},{x:126,y:9},{x:4,y:124}]}]};
      const a=await buildScene(scene,128,128),b=designScene(scene,128,128);
      const cancel=new AbortController(),pending=buildScene(scene,256,256,{signal:cancel.signal});
      cancel.abort();
      const stopped=await pending.then(()=>false,e=>e.name==='AbortError');
      return stopped&&JSON.stringify(a.runs)===JSON.stringify(b.runs);
    },revisions['js/creation/draw-native-design.mjs']);
    assert.ok(workerCheck);
    const profile={name:'Forest',style:'limited',character:'red',world:'forest'};
    correction=[{tool:'style_profile',args:{action:'remember',...profile}}];
    await page.locator('.px-assist-panel:visible textarea').fill('この作風を覚えて');
    await page.locator('.px-assist-panel:visible .px-assist-send[aria-label="送信"]').click();
    await page.getByText('作風と現在のレイヤーをこの端末に記憶しました。').waitFor({timeout:6000});
    const beforeAudit=calls;
    await page.locator('.px-assist-panel:visible textarea').fill('素材チェック');
    await page.locator('.px-assist-panel:visible .px-assist-send[aria-label="送信"]').click();
    await page.getByText('素材チェック（選択レイヤー・端末内）',{exact:false}).first().waitFor({timeout:5000});
    assert.equal(calls,beforeAudit);
    await page.locator('.px-assist-panel:visible [data-style-library]').click();
    await page.getByRole('button',{name:'素材チェック'}).click();
    assert.ok(await page.locator('dialog[open] section canvas').isVisible());
    await page.locator('dialog[open]').getByText('閉じる',{exact:true}).click();
    const variantCount=await page.evaluate(async profile=>{
      const draw=window.testDraw;
      const send=operation=>{
        const s=draw.getAgentState({includePixels:false});
        return draw.executeAgentOperation({expectedRevision:s.revision,projectBinding:s.projectBinding,operation,responseMode:'summary'},{isAuthorized:()=>true});
      };
      const stored=await send({type:'style.profile',action:'read',...profile});
      if(stored.profile.name!=='Forest'||stored.assetAudit.items[0].outsidePalette!==0)throw Error('style handoff');
      const variants=[{name:'normal',flipX:false,swaps:[]},{name:'mirror',flipX:true,swaps:[]}];
      const result=await send({type:'asset.variants',variants});
      draw.undo();
      return result.count;
    },profile);
    assert.equal(variantCount,2);
    const track={layer:-1,role:'body',offsets:[]};
    const cycle={kind:'cycle',mode:'idle',count:4,durationMs:100,amplitude:1,tracks:[track]};
    const sheet={start:1,count:4,columns:2,padding:1,rows:['idle','idle'],pivotX:-1,pivotY:-1};
    correction=[
      {tool:'apply_edits',args:{edits:[cycle]},continuation:'mock'},
      {tool:'sprite_sheet',args:sheet,continuation:'mock'}
    ];
    await page.locator('.px-assist-panel:visible textarea').fill('待機アニメを作ってスプライトシートを出力して');
    await page.locator('.px-assist-panel:visible .px-assist-send[aria-label="送信"]').click();
    const handoff=page.locator('#draw-output-request');
    await handoff.waitFor({timeout:10000});
    assert.equal(await page.locator('a[download="sprites.png"]').count(),0);
    const panel=page.locator('dialog.output-sprite-sheet[open]');
    const verifySheet=async()=>{
      const evidence=await panel.evaluate(async dialog=>{
        const links=dialog.querySelectorAll('a');
        const png=await (await fetch(links[0].href)).blob();
        const meta=await (await fetch(links[1].href)).json();
        const map=await (await fetch(links[2].href)).json();
        if(map.sprites.idle_000.rect.x!==1||map.sprites.idle_003.sourceIndex!==4)throw Error('Invalid map');
        const bitmap=await createImageBitmap(png);
        const canvas=document.createElement('canvas');
        canvas.width=bitmap.width;canvas.height=bitmap.height;
        const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);
        const f=meta.frames[0],up=meta.frames[2];
        return [png.type,meta.image,links[0].download,meta.frames.length,meta.width===bitmap.width,
          meta.height===bitmap.height,f.durationMs,ctx.getImageData(f.x+5,f.y+5,1,1).data[3],
          ctx.getImageData(up.x+5,up.y+4,1,1).data[3],ctx.getImageData(0,0,1,1).data[3]];
      });
      assert.deepEqual(evidence,['image/png','sprites.png','sprites.png',4,true,true,100,255,255,0]);
      await panel.getByText('再生',{exact:true}).click();
      await panel.getByText('停止',{exact:true}).click();
      await panel.getByText('閉じる',{exact:true}).click();
      await panel.waitFor({state:'detached'});
    };
    assert.equal(cyclePreview,true);
    assert.equal(await page.evaluate(()=>window.testDraw.getTimeline().frames.length),5);
    await page.evaluate(()=>window.testDraw.undo());
    assert.equal(await page.evaluate(()=>window.testDraw.getTimeline().frames.length),1);
    await handoff.getByText('出力ツールへ',{exact:false}).click();
    assert.ok(await handoff.getByText('作品が変わりました。設定し直してください').isDisabled());
    await handoff.getByText('取消').click();
    await page.evaluate(async({cycle,sheet})=>{
      const draw=window.testDraw;
      async function send(operation){
        const state=draw.getAgentState({includePixels:false});
        return draw.executeAgentOperation({expectedRevision:state.revision,projectBinding:state.projectBinding,operation,responseMode:'summary'},{isAuthorized:()=>true});
      }
      await send({type:'animation.cycle',sourceFrameId:'$active',mode:cycle.mode,count:4,durationMs:100,amplitude:1,
        tracks:[{layerId:'$active',role:'body',offsets:[]}]});
      await send({type:'sprite.sheet',...sheet});
    },{cycle,sheet});
    await handoff.waitFor();
    assert.equal(await page.locator('dialog.output-sprite-sheet').count(),0);
    page.on('pageerror',e=>console.error('pageerror',e.message));
    await handoff.getByText('出力ツールへ',{exact:false}).click();
    try {
      await page.waitForURL(/\/output\/work/, {timeout:12000});
      await page.locator('#output-sprite-settings').waitFor({timeout:12000});
    }catch(e){console.error('output diagnostics',page.url(),(await page.locator('body').innerText()).slice(-400));throw e;}
    assert.equal(await page.locator('#output-sprite-settings [name=columns]').inputValue(),'2');
    assert.equal(await panel.count(),0);
    await page.getByText('シートとマップを生成',{exact:true}).click();
    await panel.waitFor({timeout:5000});
    await verifySheet();
    await page.goto(base+'/output/work/?mode=convert');
    await page.locator('[data-demo]').waitFor({state:'attached',timeout:10000});
    const tab=page.locator('[data-output-rail="settings"]');
    await tab.waitFor({state:'attached',timeout:8000});
    await page.locator('[data-demo]').evaluate(button=>button.click());
    if(viewport.width<600)await tab.click({timeout:5000});
    const manual=page.locator('#output-sprite-settings');
    await manual.waitFor({timeout:6000});
    if(!await manual.evaluate(el=>el.open))await manual.locator('summary').click();
    await manual.getByText('シートとマップを生成',{exact:true}).click({timeout:6000});
    await panel.waitFor({timeout:5000});
    assert.equal(await panel.locator('a[download]').count(),3);
    console.log('Passed style, variants, handoff and manual Output sheet/map',viewport);
    await context.close();
  }
}finally{await browser.close();}
