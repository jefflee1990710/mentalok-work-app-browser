/** @module browser/automation — short-lived tickets, never a document mirror. */
function run({operation,input,state,runId}) {
  const now=Date.now();
  let views=(state?.views ?? []).filter(view=>view.until>now);
  const previous=views.length===1 ? views[0].token : null;
  const internal=operation==='register' || operation==='leave';
  if (internal && typeof input?.token==='string' && input.token && input.token.length<=128) {
    views=views.filter(view=>view.token!==input.token);
    if (operation==='register') views.push({token:input.token,until:now+5000});
  }
  const token=views.length===1 ? views[0].token : null;
  // A lapse, replacement or competing preview invalidates outstanding tickets.
  const same=token && previous===token;
  let request=same && state.request?.token===token && state.request.expires>now ? state.request : null;
  let response=same && state.response?.output?.token===token && state.response.until>now ? state.response : null;
  const reply=output=>({state:{views,request,response},output});
  const inactive={status:'inactive'}, invalid={status:'invalid'};
  if (operation==='leave') return reply({status:'ok'});
  if (operation==='register') return reply(token && token===input?.token ? {status:'owner',token,until:views[0].until,request} : inactive);
  if (operation==='finish') {
    if (!request || input?.token!==token || input.id!==request.id || !input.result?.status) return reply({status:'expired'});
    response={id:request.id,until:now+30000,output:{...input.result,token}};
    request=null;
    return reply({status:'ok'});
  }
  if (!['snapshot','read','search','viewport','result'].includes(operation) || typeof input!=='string' || input.length>4096) return reply(invalid);
  if (!token) return reply(inactive);
  if (!input) return reply({status:'active',token});
  let args;
  try {args=JSON.parse(input)} catch {return reply(invalid)}
  if (args?.token!==token) return reply(inactive);
  if (operation==='result') {
    if (request && request.id===args.id) return reply({status:'pending',id:args.id,token});
    if (!response || response.id!==args.id) return reply({status:'expired'});
    const output=response.output;
    response=null;
    return reply(output);
  }
  // Allow the host's 100 ms polling loop to collect the last answer.
  if (request || (response && response.until-now>29500)) return reply({status:'busy'});
  request={id:runId,token,operation,args,expires:now+10000};
  return reply({status:'pending',id:runId,token,awaitEditor:runId});
}
