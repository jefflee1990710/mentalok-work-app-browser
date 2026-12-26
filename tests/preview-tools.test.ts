/** @module tests/preview-tools — exercise the actual worker and a top-level SDK file guest. */
import {expect,test} from 'bun:test';
import {chromium} from 'playwright-core';
import {existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const worker=()=>Bun.file('public/automation.js').text();
test('requires a unique current view and invalidates pending tickets on replacement',async()=>{
  const run=runInNewContext(`${await worker()};run`);
  let state:any;
  function call(operation:string,input:unknown){
    const reply=run({operation,input,state,runId:'ticket'});
    state=reply.state;
    return reply.output;
  }
  expect(call('snapshot','').status).toBe('inactive');
  call('register',{token:'one'});
  expect(call('read','').token).toBe('one');
  expect(call('read','{"token":"other"}').status).toBe('inactive');
  expect(call('open','{"token":"one"}').status).toBe('invalid');
  expect(call('read','{"token":"one"}').awaitEditor).toBe('ticket');
  expect(call('register',{token:'two'}).status).toBe('inactive');
  call('leave',{token:'one'});
  expect(call('finish',{token:'one',id:'ticket',result:{status:'ok'}}).status).toBe('expired');
  expect(state.request).toBeNull();
  state.views[0].until=0;
  expect(call('snapshot','').status).toBe('inactive');
});

const executablePath=process.env.MENTALOK_BROWSER_EXECUTABLE || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium',chromium.executablePath()].find(p=>existsSync(p));
test.skipIf(!executablePath)('tools read only mounted rendered text, apply bounded controls and retire hidden views',async()=>{
  const browser=await chromium.launch({executablePath});
  try {
    const page=await browser.newPage();
    const bundle=await Bun.build({entrypoints:['src/main.tsx'],target:'browser',format:'iife'});
    await page.setContent('<div id="root"></div>');
    await page.evaluate(`${await worker()};let state,seq=0;
      function call(operation,input){const r=run({operation,input,state,runId:String(++seq)});state=r.state;return r.output}
      window.mentalokWeb={onLifecycle(fn){window.lifecycle=fn},onOpen(fn){window.openPreview=fn},async invoke(op,args){
        if(op==='workflow.run')return call(args.operation,args.input);
        if(op==='files.readChunk')return {done:true,data:btoa('<h2>Before</h2><a href="https://secret.test/">Label</a><h1 style="display:none">secret</h1><script>secret</script><p>'+ 'x'.repeat(3000)+'</p>')};
        throw Error(op);
      }};
      window.tool=async(op,args={})=>{const {token}=call(op,'');const ticket=call(op,JSON.stringify({token,...args}));
        if(!ticket.awaitEditor)throw Error(JSON.stringify(ticket));
        for(let i=0;i<100;i++){if(state.response?.id===ticket.id)return call('result',JSON.stringify({token,id:ticket.id}));await new Promise(r=>setTimeout(r,25))}
        throw Error('timeout')};`);
    await page.addScriptTag({content:await bundle.outputs.find(o=>o.path.endsWith('.js'))!.text()});
    await page.addStyleTag({path:'src/standalone.css'});
    await page.addStyleTag({path:'src/html-preview.css'});
    await page.evaluate(`window.openPreview({name:'demo.htm',handle:'initial'})`);
    await page.waitForFunction(`call('snapshot','').status==='active'`,undefined,{timeout:1500});
    const snapshot=await page.evaluate(`tool('snapshot')`);
    expect(snapshot).toMatchObject({headings:[{level:2,text:'Before'}],links:['Label'],width:0});
    expect(JSON.stringify(snapshot)).not.toContain('secret');
    await page.locator('h2').evaluate(el=>el.textContent='After');
    const read=await page.evaluate(`tool('read')`) as {text:string;next:number};
    expect(read.text.startsWith('After')).toBe(true);
    expect(read.text).not.toContain('secret');
    expect(read.next).toBe(1024);
    expect(await page.evaluate(`tool('search',{query:'After'})`)).toMatchObject({matches:[0]});
    expect(await page.evaluate(`tool('search',{query:'x'})`)).toMatchObject({matches:Array.from({length:20},(_,i)=>read.text.indexOf('x')+i)});
    expect(await page.evaluate(`tool('viewport',{width:999})`)).toMatchObject({status:'invalid'});
    expect(await page.evaluate(`tool('viewport',{width:390,top:50})`)).toMatchObject({width:390,top:50});
    expect(await page.locator('.html-page').evaluate(el=>el.clientWidth)).toBe(390);
    await page.evaluate(`window.lifecycle('hidden')`);
    expect(await page.evaluate(`call('read','').status`)).toBe('inactive');
  } finally {await browser.close()}
},35000);
