/** @module apps/browser/selection — a single-use channel for native selections, never page APIs. */
import {agent} from '@mentalok.io/app-sdk/agent';

export const menuLabels:Record<string,readonly [string,string]>={
  en:['Add to Chat','Ask Agent'], 'zh-Hant':['加入對話','詢問 Agent'], 'zh-Hans':['添加到对话','询问 Agent'],
  ja:['チャットに追加','エージェントに質問'], ko:['채팅에 추가','에이전트에게 질문'],
  de:['Zum Chat hinzufügen','Agent fragen'], es:['Añadir al chat','Preguntar al agente'],
  fr:['Ajouter au chat','Demander à l’agent'], pt:['Adicionar à conversa','Perguntar ao agente'],
  vi:['Thêm vào cuộc trò chuyện','Hỏi trợ lý'], th:['เพิ่มลงในแชต','ถามเอเจนต์'],
  id:['Tambahkan ke obrolan','Tanya agen'],
};

export function bindSelection(port:MessagePort,locale:string) {
  let ticket:string|undefined;
  const pending=new Map<string,(ok:boolean)=>void>();
  // The signed chrome is an iframe, not a general WebApp guest. Expose just one SDK operation.
  const bridge={operations:['agent.draftMessage'],invoke(method:string,{context,focus}:Record<string,unknown>){
    const id=ticket;
    ticket=undefined;
    if(!id || method!=='agent.draftMessage') throw Error('SDK_DENIED');
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>pending.get(id)?.(false),10000);
      pending.set(id,ok=>{clearTimeout(timer);pending.delete(id);if(ok)resolve({id});else reject(Error('SDK_DENIED'));});
      port.postMessage({id,method,args:{context,focus}});
    });
  }};
  Object.defineProperty(globalThis,'mentalokWeb',{configurable:true,value:bridge});
  port.onmessage=({data})=>{
    if(typeof data?.id!=='string') return;
    if(!data.selection){pending.get(data.id)?.(data.ok===true);return;}
    const {title,text,url}=data.selection;
    ticket=data.id;
    void agent.draftMessage({context:[{type:'selection',title,text,url}],focus:data.focus}).catch(()=>{});
  };
  port.postMessage({labels:menuLabels[locale]??menuLabels.en});
  return ()=>{
    for(const finish of pending.values()) finish(false);
    port.close();
    if(Object.getOwnPropertyDescriptor(globalThis,'mentalokWeb')?.value===bridge) Reflect.deleteProperty(globalThis,'mentalokWeb');
  };
}

export function listenForSelections(){
  if(window.parent===window) return;
  let stop:(()=>void)|undefined;
  window.addEventListener('message',event=>{
    if(event.source!==window.parent || event.data?.method!=='browser:selections' || !event.ports[0]) return;
    stop?.();
    stop=bindSelection(event.ports[0],event.data.locale);
  });
  window.addEventListener('pagehide',()=>stop?.(),{once:true});
}
