/** @module browser/preview-tools — serve only the currently mounted, sanitized document. */
import {onLifecycle} from '@mentalok.io/app-sdk/web';
import {workflow} from '@mentalok.io/app-sdk/workflow';

export const previewWidths=[0,390,768,1280];
type Args={token:string;start?:number;limit?:number;query?:string;width?:number;top?:number};
type Ticket={token:string;id:string;expires:number;operation:string;args:Args};
type Grant={token:string;status:string;until:number;readonly?:boolean;request?:Ticket};

function execute(host:HTMLElement,body:HTMLElement,setWidth:(width:number)=>void,{operation,args}:Ticket) {
  const invalid={status:'invalid'};
  const viewport=()=>({status:'ok',width:host.style.width==='100%' ? 0 : parseInt(host.style.width,10),
    clientWidth:host.clientWidth,height:host.clientHeight,top:host.scrollTop,scrollHeight:host.scrollHeight});
  if (operation==='viewport') {
    const {width,top}=args;
    if ((width===undefined && top===undefined) || (width!==undefined && !previewWidths.includes(width)) ||
        (top!==undefined && (!Number.isSafeInteger(top) || top<0 || top>2147483647))) return invalid;
    if (width!==undefined) setWidth(width);
    if (top!==undefined) host.scrollTop=top;
    return viewport();
  }
  // innerText on a detached or display:none element falls back to raw textContent.
  if (!body.getClientRects().length) return {status:'inactive'};
  const text=body.innerText;
  if (operation==='snapshot') {
    const headings=[],links=[];
    for (const el of body.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6,[data-preview-link]')) {
      const link=el.hasAttribute('data-preview-link');
      if ((link ? links : headings).length>=10 || !el.getClientRects().length) continue;
      const label=el.innerText.trim().slice(0,80);
      if (!label) continue;
      if (link) links.push(label);
      else headings.push({level:Number(el.localName[1]),text:label});
    }
    return {...viewport(),length:text.length,headings,links};
  }
  const {start=0,limit=1024,query}=args;
  if (!Number.isSafeInteger(start) || start<0 || start>text.length) return invalid;
  if (operation==='read') {
    if (!Number.isSafeInteger(limit) || limit<1 || limit>1024) return invalid;
    return {status:'ok',start,text:text.slice(start,start+limit),next:start+limit<text.length ? start+limit : null};
  }
  if (operation!=='search' || typeof query!=='string' || !query || query.length>128) return invalid;
  const matches:number[]=[];
  let index=text.indexOf(query,start);
  while(index>=0 && matches.length<20) {
    matches.push(index);
    index=text.indexOf(query,index+1);
  }
  return {status:'ok',matches,next:index<0 ? null : index};
}

export function listenPreview(host:HTMLElement,body:HTMLElement,setWidth:(width:number)=>void) {
  let shown=true,disposed=false,token='',timer:number,lastId='';
  const visible=(id:string)=>id===token && shown && !disposed && !document.hidden && body.isConnected;
  async function poll(id:string) {
    if (!visible(id)) return;
    let delay=650;
    try {
      const grant=await workflow.run({operation:'register',input:{token:id}}) as Grant;
      const ticket=grant?.request;
      // Recheck ownership after the asynchronous round trip, before any viewport change.
      if (visible(id) && !grant?.readonly && grant?.status==='owner' && grant.token===id && grant.until>Date.now() &&
          ticket?.token===id && ticket.args?.token===id && ticket.expires>Date.now() && ticket.id && ticket.id!==lastId) {
        lastId=ticket.id;
        const result=execute(host,body,setWidth,ticket);
        await workflow.run({operation:'finish',input:{token:id,id:ticket.id,result}});
      }
    } catch {delay=1500}
    if (visible(id)) timer=window.setTimeout(()=>void poll(id),delay);
  }
  function renew() {
    window.clearTimeout(timer);
    const previous=token;
    token='';
    if (previous) void workflow.run({operation:'leave',input:{token:previous}}).catch(()=>{});
    if (shown && !disposed && !document.hidden) {
      token=crypto.getRandomValues(new Uint32Array(4)).join('-');
      void poll(token);
    }
  }
  function hide() {disposed=true;renew()}
  let detach;
  try {detach=onLifecycle(state=>{shown=state==='visible';if(state==='disposed') disposed=true;renew()})}
  catch {return} // No lifecycle bridge: never offer agent access.
  window.addEventListener('pagehide',hide);
  document.addEventListener('visibilitychange',renew);
  renew();
  return ()=>{
    hide();
    detach();
    window.removeEventListener('pagehide',hide);
    document.removeEventListener('visibilitychange',renew);
  };
}
