'use client';
/** @module tests/panel-fixture — drive the public Browser client without Desktop. */
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {BrowserApplication} from '../src/App.js';
import labels from '../src/labels.json';
import type {BrowserClient, BrowserSnapshot} from '@mentalok.io/app-sdk/browser';

const host = window as any;
let publish: (value: BrowserSnapshot | null) => void;
const client: BrowserClient = {
  preview: async()=>document.createElement('canvas').toDataURL(),
  subscribe(fn) {
    publish = fn;
    if(host.reconnect) queueMicrotask(()=>host.activate('a',2,'https://one.test/'));
    return () => {};
  },
  command: (_, command) => new Promise((_, reject) => { host.lastCommand = command; host.fail = reject; }),
};
const panel=document.createElement('main');
panel.className='application-panel';
document.body.append(panel);
const setToolbar=(_: unknown,large:boolean)=>{panel.dataset.large=String(large)};
flushSync(()=>createRoot(panel).render(<BrowserApplication hosted active visible labels={labels} client={client} setToolbar={setToolbar}/>));
host.disconnect=()=>flushSync(()=>publish(null));
host.activate = (profileId, generation, url, large = false, agent = false, method='GET', manualOnly=false, fullscreen=false, control) => flushSync(() => publish({ generation, state: { fullscreen, control,
  bookmarks:[], history:host.recent ?? [], downloads:[], siteSettings:[], panel:'browser', profileId, large, manualOnly, selectedWindowId:'main', windows:[{id:'main', selectedTabId:'tab', tabs:[{id:'tab', agent, url, canGoBack:true, method}]}]
}}));
host.parallel = (control) => flushSync(() => publish({generation:2,state:{panel:'browser',profileId:'a',selectedWindowId:'main',bookmarks:[],history:[],downloads:[],siteSettings:[],windows:[{id:'main',selectedTabId:'one',tabs:[
  {id:'one',agent:true,agentName:'Alice',agentColor:0,control,working:true,url:'https://one.test/',method:'GET'},
  {id:'two',agent:true,agentName:'Bob',agentColor:1,loading:true,url:'https://two.test/',method:'GET'}]}]}}));
host.activate('a',1,'https://one.test/',true);
