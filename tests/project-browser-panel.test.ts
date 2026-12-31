/** @module tests/project-browser-panel — standalone React panel checks. */
import {beforeAll,afterAll,test,expect} from 'bun:test';
import {chromium,type Browser} from 'playwright-core';
import {existsSync} from 'node:fs';
const executablePath=process.env.MENTALOK_BROWSER_EXECUTABLE || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium',chromium.executablePath()].find(p=>existsSync(p));
const smoke=test.skipIf(!executablePath);
let browser:Browser;
let script:string;
beforeAll(async()=>{
  if(!executablePath)return;
  const bundle=await Bun.build({entrypoints:['tests/panel-fixture.tsx'],target:'browser',format:'iife'});
  if(!bundle.success)throw bundle.logs[0];
  script=await bundle.outputs.find(o=>o.path.endsWith('.js'))!.text();
  browser=await chromium.launch({executablePath});
}, 35000); // Cold CI launches need Playwright's full 30-second startup budget.
afterAll(async()=>{await browser?.close()}, 35000);

smoke('isolated chrome accepts only port themes, updates live and clears omitted colors',async()=>{
  const page=await browser.newPage({colorScheme:'light'});
  try {
    const bundle=await Bun.build({entrypoints:['src/main.tsx'],target:'browser',format:'iife'});
    await page.setContent('<iframe srcdoc="<div id=root></div>"></iframe>');
    const frame=page.frames()[1]!;
    await frame.addStyleTag({path:'src/standalone.css'});
    await frame.addScriptTag({content:await bundle.outputs.find(o=>o.path.endsWith('.js'))!.text()});
    await page.evaluate(`const channel=new MessageChannel();window.port=channel.port1;
      window.send=data=>port.postMessage(data);
      // SDK 0.7 treats a null snapshot as a permanent disconnect.
      port.onmessage=e=>{if(e.data.method==='ready')send({method:'state',snapshot:{generation:1,state:{panel:'agent'}},labels:{},visible:true})};
      frames[0].postMessage('browser:init',location.origin==='null'?'*':location.origin,[channel.port2]);`);
    await frame.locator('[data-hosted]').waitFor({timeout:2000});
    const surface=()=>frame.locator('main').evaluate(el=>getComputedStyle(el).backgroundColor);
    expect(await surface()).toBe('rgb(255, 255, 255)');
    await page.evaluate(`send({method:'browser:theme',theme:'dark',appearance:'system',tokens:{surface:'#123456',text:'#ffffff',private:'secret'}})`);
    await frame.locator('html[data-mentalok-theme=dark]').waitFor({timeout:1000});
    await frame.evaluate(()=>window.dispatchEvent(new MessageEvent('message',{source:parent,data:{method:'browser:theme',theme:'light',tokens:{surface:'red'}}})));
    expect(await frame.evaluate(()=>getComputedStyle(document.documentElement).colorScheme)).toBe('dark');
    expect(await surface()).toBe('rgb(18, 52, 86)');
    expect(await frame.locator('html').getAttribute('data-mentalok-appearance')).toBe('system');
    expect(await frame.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--mentalok-private'))).toBe('');
    await page.evaluate(`send({method:'browser:theme',theme:'light',tokens:{}})`);
    await frame.locator('html[data-mentalok-theme=light]').waitFor({timeout:1000});
    expect(await surface()).toBe('rgb(255, 255, 255)');
  } finally {await page.close();}
});

smoke('file guest renders only static HTML and reopens through a fresh picker grant', async()=>{
  const page=await browser.newPage();
  try {
    const bundle=await Bun.build({entrypoints:['src/main.tsx'],target:'browser',format:'iife'});
    const requests:string[]=[];
    await page.route('**/*',route=>{requests.push(route.request().url());return route.abort()});
    await page.setContent('<div id="root"></div>');
    await page.evaluate(`window.closedHandles=[];window.mentalokWeb={onOpen(fn){window.openPreview=fn},async invoke(op,{handle}){
      if(op==='files.pickOpen')return {handle:'picked',name:'next.htm'};
      if(op==='files.close')return closedHandles.push(handle);
      if(op==='files.readChunk')return {done:true,data:btoa(handle==='picked'?(window.pickedSource ?? '<p>Updated</p>'):window.source)};
      throw Error(op);
    }}`);
    await page.addScriptTag({content:await bundle.outputs.find(o=>o.path.endsWith('.js'))!.text()});
    await page.addStyleTag({path:'src/standalone.css'});
    await page.evaluate(`window.source='<style>@import "https://example.test/s";</style><h1 onclick="window.bad=1" style="color:red;background:url(https://example.test/bg)">Example</h1><img src="https://example.test/image"><script>window.bad=1</script><iframe src="https://example.test/frame"></iframe><a href="https://example.test/link">Link</a><svg onload="window.bad=1"></svg>';window.openPreview({name:'PAGE.XHTML',handle:'initial'})`);
    const title=page.getByRole('heading',{name:'Example'});
    await title.click({timeout:1500});
    expect(await title.evaluate(el=>getComputedStyle(el).color)).toBe('rgb(255, 0, 0)');
    expect(await page.locator('img,iframe,a[href],svg[onload],[onclick]').count()).toBe(0);
    expect(await page.evaluate('window.bad')).toBeUndefined();
    await page.getByRole('button',{name:'390 px'}).click();
    expect(await page.locator('.html-page').evaluate(el=>el.clientWidth)).toBe(390);
    await page.getByRole('button',{name:'Reopen file'}).click();
    await page.getByText('Updated',{exact:true}).waitFor({timeout:1500});
    await page.evaluate(`window.pickedSource='<p>Reloaded</p>'`);
    await page.getByRole('button',{name:'Reload',exact:true}).click({timeout:1500});
    await page.getByText('Reloaded',{exact:true}).waitFor({timeout:1500});
    expect(await page.evaluate('window.closedHandles')).toEqual([]);
    await page.evaluate(`window.pickedSource='x'.repeat(2097153)`);
    await page.getByRole('button',{name:'Reload',exact:true}).click();
    await page.getByRole('alert').waitFor({timeout:1500});
    expect(await page.getByText('Reloaded',{exact:true}).count()).toBe(1);
    await page.evaluate(`window.openPreview({name:'again.html',handle:'next'})`);
    expect(await page.evaluate('window.closedHandles')).toEqual(['picked']);
    expect(requests).toEqual([]);
  } finally {await page.close()}
});

smoke('retry reconnects a missing browser subscription',async()=>{
  const page=await browser.newPage();
  try {
    await page.addScriptTag({content:script});
    await page.evaluate('window.disconnect();window.reconnect=true');
    await page.getByRole('button',{name:'Retry'}).click();
    await page.locator('.browser-chrome').waitFor({timeout:1000});
  } finally {await page.close();}
});

smoke('native fullscreen keeps the browser docked unless explicitly enlarged', async()=>{
  const page=await browser.newPage();
  try {
    await page.addScriptTag({content:script});
    for(const large of [false,true]) {
      await page.evaluate(`window.activate('a',1,'https://one.test/',${large},false,'GET',false,true)`);
      expect(await page.locator('.application-panel').getAttribute('data-large')).toBe(String(large));
    }
  } finally {await page.close();}
});

smoke('agent tab selection spans the close button without a separate title pill',async()=>{
  const page=await browser.newPage({viewport:{width:440,height:600}});
  try{
    await page.addScriptTag({content:script});
    await page.evaluate('window.parallel()');
    await page.addStyleTag({path:'src/browser-panel.css'});
    await page.addStyleTag({content:':root{--surface:#14171c;--surface-raised:#22262e;--muted:#939baa;--accent:#80b5ff;--border:#303640}body{margin:0}.application-panel{width:430px}'});
    const styles=await page.locator('.browser-tab[data-selected=true]').evaluate(tab=>{
      const buttons=tab.querySelectorAll('button');
      return {shadow:getComputedStyle(tab).boxShadow,titleShadow:getComputedStyle(buttons[0]!).boxShadow,
        background:getComputedStyle(buttons[0]!).backgroundColor,overflow:getComputedStyle(tab).overflow,
        spanWidth:buttons[0]!.querySelector('span')!.getBoundingClientRect().width,
        closeWidth:buttons[1]!.getBoundingClientRect().width};
    });
    expect(styles.shadow).not.toBe('none');
    expect(styles.titleShadow).toBe('none');
    expect(styles.background).toBe('rgba(0, 0, 0, 0)');
    expect(styles.overflow).toBe('hidden');
    expect(styles.spanWidth).toBeGreaterThan(10);
    expect(styles.closeWidth).toBeGreaterThanOrEqual(28);
  }finally{await page.close();}
});

smoke('parallel agent tabs show different colors, names, progress and pause all', async()=>{
  const page=await browser.newPage();
  try {
    await page.addScriptTag({content:script});
    await page.evaluate('window.parallel()');
    expect(await page.locator('.browser-tab').allTextContents()).toEqual([expect.stringContaining('Alice'),expect.stringContaining('Bob')]);
    expect(await page.locator('.browser-tab [aria-busy=true]').count()).toBe(2);
    expect(new Set(await page.locator('.browser-tab').evaluateAll(tabs=>tabs.map(t=>t.getAttribute('style')))).size).toBe(2);
    expect(await page.getByRole('button',{name:'Pause all'}).count()).toBe(1);
  } finally {await page.close();}
});

smoke('isolated agent tab discloses separate sign-in and cannot be duplicated in an ordinary window',async()=>{
  const page=await browser.newPage();
  try {
    await page.addScriptTag({content:script});
    await page.evaluate(`window.activate('a',2,'https://example.org/',false,true)`);
    await page.addStyleTag({path:'src/browser-panel.css'});
    await page.addStyleTag({path:'src/standalone.css'});
    await page.addStyleTag({content:'.application-panel { height: 600px; }'});
    const overlay=page.locator('[data-browser-slot] .browser-takeover');
    const viewport=await page.locator('[data-browser-slot]').boundingBox();
    expect(viewport?.height).toBeGreaterThan(300);
    expect(await overlay.count()).toBe(0);
    await page.evaluate(`window.activate('a',2,'https://example.org/',false,true,'GET',false,false,'active')`);
    expect(await page.getByRole('status').getByRole('button',{name:'Take over'}).count()).toBe(1);
    expect(await page.locator('.browser-operating-label').evaluate(el=>getComputedStyle(el).clipPath)).toBe('inset(50%)');
    await page.evaluate(`window.activate('a',2,'https://example.org/',false,true,'GET',false,false,'blocked')`);
    expect(await overlay.boundingBox()).toEqual(viewport);
    expect(await page.locator('.browser-viewport img').count()).toBe(1);
    expect(await overlay.evaluate(el=>getComputedStyle(el).backgroundColor)).toMatch(/^rgba\(.*0\.\d+\)$/);
    expect(await overlay.getByText(/sign in separately/i).count()).toBe(1);
    expect(await overlay.getByRole('button',{name:'Take over'}).count()).toBe(1);
    await page.evaluate(`window.activate('a',2,'https://example.org/',false,true,'GET',true)`);
    expect(await overlay.count()).toBe(0);
    expect(await page.getByRole('combobox').isEditable()).toBe(false);
    expect(await page.getByRole('button',{name:/^Agent tab ·/}).count()).toBe(1);
    expect(await page.getByRole('button',{name:'Agent tab',exact:true}).count()).toBe(0);
    expect(await page.getByTitle('Open page in new window').count()).toBe(0);
    await page.evaluate(`window.activate('a',2,'https://example.org/result',false,true,'POST',true)`);
    expect(await page.getByText(/GET/).count()).toBe(1);
    expect(await page.locator('[role=status] button').isDisabled()).toBe(true);
    await page.evaluate('window.parallel()');
    const idle=await page.locator('[data-browser-slot]').boundingBox();
    for(const status of ['pending','active']) {
      await page.evaluate(`window.parallel('${status}')`);
      expect(await page.locator('[data-browser-slot]').boundingBox()).toEqual(idle);
      expect(await page.getByRole('button',{name:'Take over'}).isVisible()).toBe(true);
    }
  } finally {await page.close();}
});

smoke('annotation toggle sits on the tabs row and sends annotate commands', async () => {
  const page = await browser.newPage();
  try {
    await page.addScriptTag({ content:script });
    const toggle = page.getByRole('button', {name:'Annotation mode'});
    expect(await toggle.getAttribute('aria-pressed')).toBe('false');
    await toggle.click();
    expect(await page.evaluate('window.lastCommand')).toMatchObject({type:'annotate', enabled:true});
    expect(await toggle.getAttribute('aria-pressed')).toBe('true');
    await toggle.click();
    expect(await page.evaluate('window.lastCommand')).toMatchObject({type:'annotate', enabled:false});
  } finally { await page.close(); }
});

smoke('library icons hide native viewport, expose lists and restores the page for find', async () => {
  const page = await browser.newPage();
  try {
    await page.addScriptTag({ content:script });
    const tools=page.locator('.browser-tools');
    expect(await tools.getByRole('button',{name:'Agent tab',exact:true}).count()).toBe(0);
    expect(await tools.getByRole('button',{name:'Open page in new window'}).count()).toBe(0);
    expect(await page.getByTitle('Browser menu').count()).toBe(0);
    await tools.getByRole('button',{name:'Bookmarks'}).click();
    expect(await page.locator('[data-browser-slot]').count()).toBe(0);
    expect(await page.getByRole('heading',{name:'Bookmarks'}).count()).toBe(1);
    await tools.getByRole('button',{name:'Downloads'}).click();
    expect(await page.getByRole('heading',{name:'Downloads'}).count()).toBe(1);
    expect(await tools.locator('button[aria-label] svg').count()).toBeGreaterThanOrEqual(10);
    expect(await tools.evaluate(el=>el.nextElementSibling?.tagName)).toBe('FORM');
    await tools.getByRole('button',{name:'Find in page'}).click();
    expect(await page.locator('[data-browser-slot]').count()).toBe(1);
    expect(await page.getByRole('searchbox').evaluate(el => el === document.activeElement)).toBe(true);
  } finally { await page.close(); }
});

smoke('history and permissions panels confirm before clearing project data', async () => {
  const page = await browser.newPage();
  try {
    await page.addScriptTag({ content:script });
    const tools=page.locator('.browser-tools');
    await tools.getByRole('button',{name:'History'}).click();
    await page.getByRole('button',{name:'Clear history'}).click();
    await page.getByRole('button',{name:'OK',exact:true}).click();
    expect(await page.evaluate('window.lastCommand')).toMatchObject({type:'clearHistory'});
    await tools.getByRole('button',{name:'Site permissions'}).click();
    await page.getByRole('button',{name:'Clear site data and permissions for this project'}).click();
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    expect(await page.evaluate('window.lastCommand')).toMatchObject({type:'clearHistory'});
    await page.getByRole('button',{name:'Clear site data and permissions for this project'}).click();
    await page.getByRole('button',{name:'OK',exact:true}).click();
    expect(await page.evaluate('window.lastCommand')).toMatchObject({type:'clearData'});
  } finally { await page.close(); }
});

smoke('same chat: project switch clears errors and ignores late failures even after switching back', async () => {
  const page = await browser.newPage();
  try {
    await page.addScriptTag({ content: script });
    const large = () => page.locator('.application-panel').getAttribute('data-large');
    const errors = page.getByRole('alert');
    await page.getByTitle('Reload').click();
    await page.evaluate('window.fail()');
    await errors.waitFor();
    await page.evaluate(`window.activate('b', 2, 'https://two.test/')`);
    expect(await errors.count()).toBe(0);
    expect(await large()).toBe('false');
    await page.getByTitle('Reload').click();
    await page.evaluate(`window.activate('a', 3, 'https://one.test/', true); window.fail()`);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
    expect(await errors.count()).toBe(0);
    expect(await large()).toBe('true');
  } finally { await page.close(); }
});

smoke('history options dismiss on Escape and navigate by keyboard or mouse', async () => {
  const page = await browser.newPage();
  try {
    await page.addScriptTag({content:script});
    await page.evaluate(`window.recent=[{title:'Example',url:'https://two.test/',visitedAt:1}]; window.activate('a',1,'https://one.test/')`);
    const input = page.getByRole('combobox');
    await input.click();
    expect(await page.getByRole('option').count()).toBe(1);
    await input.press('Escape');
    expect(await page.getByRole('option').count()).toBe(0);
    await input.fill('exam'); await input.press('ArrowDown'); await input.press('Enter');
    expect(await page.evaluate('window.lastCommand')).toMatchObject({type:'navigate',input:'https://two.test/'});
    await input.click(); await page.getByRole('option').click();
    expect(await page.getByRole('option').count()).toBe(0);
  } finally { await page.close(); }
});

smoke('address discards unsubmitted edits on blur and on committed same-tab navigation', async () => {
  const page = await browser.newPage();
  try {
    await page.addScriptTag({ content: script });
    const address = page.getByRole('combobox');
    await address.fill('unused');
    await page.getByTitle('Back').click();
    expect(await address.inputValue()).toBe('https://one.test/');
    await address.fill('another draft');
    await page.evaluate(`window.activate('a', 1, 'https://one.test/path')`);
    expect(await address.inputValue()).toBe('https://one.test/path');
  } finally { await page.close(); }
});
