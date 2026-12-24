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
afterAll(async()=>{await browser?.close()});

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
      port.onmessage=e=>{if(e.data.method==='ready')send({method:'state',snapshot:null,labels:{},visible:true})};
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
    expect(await page.getByRole('textbox').isEditable()).toBe(false);
    expect(await page.getByRole('button',{name:/^Agent tab ·/}).count()).toBe(1);
    await page.getByTitle('Browser menu').click();
    expect(await page.getByText('Open page in new window').isDisabled()).toBe(true);
    await page.getByTitle('Browser menu').click();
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

smoke('browser menu hides native viewport, exposes library and restores the page for find', async () => {
  const page = await browser.newPage();
  try {
    await page.addScriptTag({ content:script });
    await page.getByTitle('Browser menu').click();
    expect(await page.locator('[data-browser-slot]').count()).toBe(0);
    expect(await page.getByText('Downloads', {exact:true}).count()).toBe(1);
    await page.getByText('Find in page').click();
    expect(await page.locator('[data-browser-slot]').count()).toBe(1);
    expect(await page.getByRole('searchbox').evaluate(el => el === document.activeElement)).toBe(true);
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

smoke('address discards unsubmitted edits on blur and on committed same-tab navigation', async () => {
  const page = await browser.newPage();
  try {
    await page.addScriptTag({ content: script });
    const address = page.getByRole('textbox');
    await address.fill('unused');
    await page.getByTitle('Back').click();
    expect(await address.inputValue()).toBe('https://one.test/');
    await address.fill('another draft');
    await page.evaluate(`window.activate('a', 1, 'https://one.test/path')`);
    expect(await address.inputValue()).toBe('https://one.test/path');
  } finally { await page.close(); }
});
