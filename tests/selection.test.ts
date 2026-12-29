/** @module tests/selection */
import {expect,test} from 'bun:test';
import {bindSelection,menuLabels} from '../src/selection.js';

test('Browser requests drafts only, with the native focus choice, no message or extra page info',async()=>{
  const {port1,port2}=new MessageChannel();
  const selection={type:'selection',title:'Title',url:'https://example.org/post',text:'chosen'};
  const next=()=>new Promise<any>(resolve=>{port2.onmessage=event=>resolve(event.data);});
  const ready=next();
  const stop=bindSelection(port1,'zh-Hant');
  try {
    expect((await ready).labels).toEqual(menuLabels['zh-Hant']);
    expect(Object.keys(menuLabels)).toHaveLength(12);
    for(const focus of [false,true]){
      const pending=next();
      port2.postMessage({id:'ticket',selection:{...selection,raw:'extra'},focus});
      const request=await pending;
      expect(request).toEqual({id:'ticket',method:'agent.draftMessage',args:{context:[selection],focus}});
      port2.postMessage({id:'ticket',ok:true});
    }
  } finally {stop();port2.close();}
});
