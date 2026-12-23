'use client';
/** @module apps/browser/App — the host owns native views and supplies the scoped client. */
import {useCallback,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {Maximize2,Minimize2} from 'lucide-react';
import type {BrowserClient,BrowserCommand,BrowserSnapshot} from '@mentalok.io/app-sdk/browser';
import {BrowserChrome} from './browser-panel.js';

interface Props {
  client: BrowserClient;
  active: boolean;
  hosted?: boolean;
  visible: boolean;
  labels: Record<string,string>;
  setToolbar(content:ReactNode,large:boolean):void;
}

export function BrowserApplication({client,labels,visible,active,setToolbar,hosted}:Props) {
  const [snapshot,setSnapshot]=useState<BrowserSnapshot|null>(null);
  const current=useRef<BrowserSnapshot|null>(null);
  const request=useRef(0);
  const [error,setError]=useState(false);
  const [connection,reconnect]=useState(0);
  useEffect(()=>client.subscribe(next=>{
    if(current.current?.generation!==next?.generation || current.current?.state.profileId!==next?.state.profileId) {
      request.current++;
      setError(false);
    }
    current.current=next;
    setSnapshot(next);
  }),[client,connection]);
  const generation=snapshot?.generation;
  const send=useCallback((command:BrowserCommand)=>{
    if(generation===undefined || generation!==current.current?.generation) return;
    const id=++request.current;
    setError(false);
    void client.command(generation,command).catch(()=>{
      if(id===request.current) setError(true);
    });
  },[client,generation]);
  // Only explicit selection mounts a page. Ordinary snapshots cannot steal focus.
  useLayoutEffect(()=>{
    if(hosted || !active || generation===undefined) return;
    send({type:'panel',panel:'browser'});
    return ()=>send({type:'panel',panel:'agent'});
  },[active,generation,send,hosted]);
  const large=!!snapshot?.state.large;
  const ready=active && snapshot?.state.panel==='browser';
  useLayoutEffect(()=>{
    if(!ready) return;
    const Icon=large?Minimize2:Maximize2;
    const label=labels[large?'projectBrowser.restore':'projectBrowser.enlarge'];
    setToolbar(<button title={label} aria-label={label} onClick={()=>send({type:'enlarge',large:!large})}><Icon size={16}/></button>,large);
    return ()=>setToolbar(null,false);
  },[ready,large,labels,send,setToolbar]);
  if(!active) return null;
  if(!snapshot || !ready) {
    const retry=()=>snapshot ? send({type:'panel',panel:'browser'}) : reconnect(n=>n+1);
    return !snapshot || error ? <div role="alert">{labels['projectBrowser.failed']} <button onClick={retry}>{labels['update.retry']}</button></div> : null;
  }
  return <BrowserChrome key={generation} client={client} snapshot={snapshot} labels={labels} send={send} error={error} visible={visible}/>;
}
