'use client';
/** @module apps/browser/html-preview — isolated, responsive local document surface. */
import {useLayoutEffect,useRef,useState} from 'react';
import {RefreshCw} from 'lucide-react';
import {flushSync} from 'react-dom';
import {listenPreview,previewWidths} from './preview-tools.js';
import {files,type FileHandle} from '@mentalok.io/app-sdk/files';
import {readPreview} from './static-html.js';
import './html-preview.css';

export function HtmlPreview({page}:{page:Awaited<ReturnType<typeof readPreview>>}) {
  const host=useRef<HTMLDivElement>(null);
  const [width,setWidth]=useState(0);
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const [picked,setPicked]=useState<typeof page>();
  const current=picked ?? page;
  useLayoutEffect(()=>{
    const element=host.current!;
    const shadow=element.shadowRoot ?? element.attachShadow({mode:'open'});
    // Read rendered text inside the shadow tree, never the original file or toolbar.
    const body=document.createElement('div');
    body.append(current.content.cloneNode(true));
    shadow.replaceChildren(body);
    element.scrollTop=0;
    return listenPreview(element,body,value=>flushSync(()=>setWidth(value)));
  },[current]);

  // Only a picker grant survives the host's onOpen acknowledgement.
  const grant=useRef<FileHandle | null>(null);
  const active=useRef(true);
  function release(file:FileHandle | null) {
    if (file) void files.close(file).catch(()=>{});
  }
  useLayoutEffect(()=>{
    active.current=true;
    const dispose=()=>{
      active.current=false;
      release(grant.current);
      grant.current=null;
    };
    window.addEventListener('pagehide',dispose);
    return ()=>{ window.removeEventListener('pagehide',dispose); dispose(); };
  },[]);

  async function reopen(reload:boolean) {
    setBusy(true);
    setFailed(false);
    let candidate:FileHandle | null=null;
    try {
      if (!reload) candidate=await files.pickOpen() ?? null;
      const file=reload ? grant.current : candidate;
      if (!file || !active.current) return;
      const next=await readPreview(file);
      if (!active.current) return;
      if (candidate) {
        release(grant.current);
        grant.current=candidate;
        candidate=null;
      }
      setPicked(next);
    } catch { setFailed(true); }
    finally { release(candidate); setBusy(false); }
  }

  return <main className="html-preview">
    <header>
      <strong title={current.name}>{current.name}</strong>
      <div role="group" aria-label="Preview width">
        {previewWidths.map(value=><button key={value} aria-pressed={width===value} onClick={()=>setWidth(value)}>{value ? `${value} px` : 'Fit'}</button>)}
      </div>
      {picked && <button disabled={busy} onClick={()=>reopen(true)}><RefreshCw size={14}/> Reload</button>}
      <button disabled={busy} onClick={()=>reopen(false)}>Reopen file</button>
    </header>
    <p role="note">Static preview · Limited inline styles only. Scripts, links, images and external resources are disabled.</p>
    {failed && <p role="alert">Could not reopen. Select a UTF-8 HTML, HTM or XHTML file up to 2 MiB.</p>}
    <div className="html-stage"><div className="html-page" ref={host} style={{width:width || '100%'}}/></div>
  </main>;
}
