'use client';
/** @module apps/browser/browser-panel */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { suggestions } from './history.js';
import { AddressSuggestions } from './address-suggestions.js';
import { LoaderCircle, Pause, ArrowLeft, ArrowRight, Bot, Ellipsis, Plus, RotateCw, X } from 'lucide-react';
import { Star, ArrowUp, ArrowDown, ExternalLink, Undo2, ChevronLeft, ChevronRight, Search, Minus, Printer, Maximize } from 'lucide-react';
import { browserShortcut, needsBrowserTakeover, type BrowserClient, type BrowserCommand, type BrowserSnapshot } from '@mentalok.io/app-sdk/browser';
import { Tool } from './tool.js';
import './browser-panel.css';

export function BrowserChrome({ client, snapshot: { state, generation }, labels, send, error, visible }: {
  client: BrowserClient;
  snapshot: BrowserSnapshot; labels: Record<string, string>; send(command: BrowserCommand): void; error: boolean; visible: boolean;
}) {
  const win = state.windows.find(w => w.id === state.selectedWindowId)!;
  const index = win.tabs.findIndex(tab => tab.id === win.selectedTabId);
  const tab = win.tabs[index]!;
  const control = tab.agentName ? tab.control : state.control;
  const manual = tab.manualOnly || state.manualOnly;
  const takeover = needsBrowserTakeover(state, tab);
  const canPause = win.tabs.some(item => item.agentName && !item.manualOnly);
  const controlling = control === 'pending' || control === 'active';
  const [menu, setMenu] = useState(false);
  const [preview, setPreview] = useState<string>();
  useLayoutEffect(() => {
    setPreview(undefined);
    if (!takeover || !visible || menu) return;
    let stale = false;
    void client.preview(generation, tab.id).then(image => {
      if (!stale) setPreview(image);
    }).catch(() => {});
    return () => { stale = true; };
  }, [client, generation, tab.id, tab.url, tab.loading, takeover, visible, menu]);
  const [confirm, setConfirm] = useState<'clearData' | 'clearHistory' | null>(null);
  const [finding, setFinding] = useState(false);
  const [term, setTerm] = useState('');
  const address = useRef<HTMLInputElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const focus = (field: 'address' | 'find') => {
    setMenu(false);
    if (field === 'address') address.current?.select();
    else { setFinding(true); search.current?.select(); }
  };
  useLayoutEffect(() => { if (state.focus) focus(state.focus.field); }, [state.focus?.serial]);
  useEffect(() => { if (!menu) setConfirm(null); }, [menu]);
  useEffect(() => { setFinding(false); setTerm(''); }, [tab.id]);
  const stopFind = () => { setFinding(false); setTerm(''); send({type:'find', text:''}); };
  const [draft, setDraft] = useState<string | null>(null);
  const selected = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const pages = open && visible && !menu && !tab.agent && !controlling ? suggestions(state.history, draft ?? '') : [];
  const resetAddress = () => { setOpen(false); setDraft(null); setActive(-1); };
  const navigate = (input: string) => {
    if (!tab.agent && input.trim()) { action({type:'navigate', input}); resetAddress(); address.current?.blur(); }
  };
  useLayoutEffect(resetAddress, [tab.id, tab.url, visible, controlling]);
  useLayoutEffect(() => {
    if (active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({block:'nearest'});
  }, [active, listId]);
  useEffect(() => {
    selected.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [tab.id, index]);
  const t = (key: string) => labels[key]!;
  const messages: Record<string,string> = {
    window:'projectBrowser.window', bookmark:'projectBrowser.bookmark', bookmarks:'projectBrowser.bookmarks',
    history:'projectBrowser.history', downloads:'projectBrowser.downloads', permissions:'projectBrowser.permissions',
    clearData:'projectBrowser.clearData', clearHistory:'projectBrowser.clearHistory', find:'projectBrowser.find',
    zoom:'projectBrowser.zoom', print:'projectBrowser.print', fullscreen:'projectBrowser.fullscreen',
    notifications:'projectBrowser.notifications', geolocation:'projectBrowser.geolocation', manual:'projectBrowser.manual',
    resume:'projectBrowser.resume', completed:'projectBrowser.completed', interrupted:'projectBrowser.interrupted',
    cancelled:'projectBrowser.cancelled', forward:'projectBrowser.forward',
  };
  const label = (key: string) => t(messages[key]!);
  const bookmarked = state.bookmarks.some(p => p.url === tab.url);
  const downloads = state.downloads.filter(d => d.id);
  const needsGet = state.needsGet || tab.method !== 'GET' || tab.failed;
  const action = (command: BrowserCommand) => { setMenu(false); send(command); };
  const move = (offset: number) => action({ type: 'move', id: tab.id, index: index + offset });
  return <section className="browser-chrome" aria-label={t('projectBrowser.title')} onKeyDown={e => {
    if (e.key === 'Escape' && (menu || finding)) { e.stopPropagation(); if (menu) setMenu(false); else stopFind(); return; }
    const key = browserShortcut({ type:'keyDown', key:e.key, meta:e.metaKey, control:e.ctrlKey, shift:e.shiftKey, alt:e.altKey }, visible, /Mac/.test(navigator.platform));
    if (!key) return;
    e.preventDefault(); e.stopPropagation();
    if (e.repeat || e.nativeEvent.isComposing) return;
    if (key === 'find' || key === 'address') focus(key);
    else if (key === 'close') action({type:'close', id:tab.id});
    else if (key === 'zoomIn' || key === 'zoomOut' || key === 'reset') action({type:'zoom', delta:key === 'reset' ? 0 : key === 'zoomIn' ? 1 : -1});
    else action({type:key});
  }}>
    <div className="browser-row">
      <div className="browser-tabs">
        {win.tabs.map(item => {
          const title = (item.agent ? `${item.agentName || t('projectBrowser.agentTab')} · ` : '') + (item.title || (item.url === 'about:blank' ? labels['tabs.new']! : item.url));
          const busy = !item.manualOnly && !!(item.loading || item.working || item.control === 'pending');
          // Space adjacent agent colors around the hue wheel; keep the name visible without color.
          const color = item.agentColor === undefined ? undefined : `hsl(${(212 + item.agentColor * 137.5) % 360} 78% 72%)`;
          return <div key={item.id} className="browser-tab" data-selected={item === tab} data-agent={!!color} style={color ? { '--agent-color': color } as React.CSSProperties : undefined}>
            <button ref={item === tab ? selected : undefined} aria-busy={busy} aria-pressed={item === tab} title={title} onClick={() => action({ type:'select', id:item.id })}>
              {item.manualOnly ? <Pause size={13} aria-label={label('manual')}/> : busy ? <LoaderCircle className="browser-working" size={13} aria-hidden="true"/> : item.agentName ? <Bot size={13} aria-hidden="true"/> : null}
              <span dir="auto">{title}</span>
            </button>
            <Tool label={`${labels['tabs.close']} · ${title}`} icon={X} onClick={() => action({ type:'close', id:item.id })}/>
          </div>;
        })}
      </div>
      <Tool label={labels['tabs.new']!} icon={Plus} onClick={() => action({ type:'new' })}/>
      <Tool label={t('projectBrowser.menu')} icon={Ellipsis} expanded={menu} onClick={() => setMenu(!menu)}/>
    </div>
    {menu && <div className="browser-options">
      <button className="browser-narrow" disabled={!tab.canGoForward} onClick={() => action({ type:'forward' })}>{t('projectBrowser.forward')}</button>
      {(['bookmarks','history'] as const).map(key => <details key={key}><summary>{label(key)}</summary>
        {!state[key].length && <p>{t('select.empty')}</p>}
        {state[key].map((p,i) => <div className="browser-entry" key={`${p.url}-${i}`}>
          <button disabled={tab.agent} title={p.url} onClick={() => action({type:'navigate', input:p.url})}>{p.title || p.url}</button>
        </div>)}
      </details>)}
      <details><summary>{label('downloads')}</summary>
        {!state.downloads.length && <p>{t('select.empty')}</p>}
        {state.downloads.map((d,i) => <div className="browser-entry" key={`${d.startedAt}-${i}`}>
          <bdi>{d.url}</bdi><br/><bdi>{d.path}</bdi>
          {d.id ? <div className="browser-row"><progress aria-label={label('downloads')} max={d.total || 1} value={d.total ? d.received : undefined}/>
            <span>{d.received ?? 0} B</span><button onClick={() => send({type:'cancelDownload', id:d.id!})}>{t('common.cancel')}</button></div>
            : d.status && <p>{label(d.status)}</p>}
        </div>)}
      </details>
      <details><summary>{label('permissions')}</summary>
        {!state.siteSettings.length && <p>{t('select.empty')}</p>}
        {state.siteSettings.map(({origin,permission,decision}) => <div className="browser-entry" key={`${origin}-${permission}`}>
          {origin} · {label(permission) || permission} · {t(decision === 'allow' ? 'permission.allowAlways' : 'permission.reject')}
          <button onClick={() => send({type:'forget', origin, permission})}>{t('privacy.reset')}</button>
        </div>)}
      </details>
      {(['clearHistory','clearData'] as const).map(type => <div className="browser-entry" key={type}>
        <button onClick={() => setConfirm(type)}>{label(type)}</button>
        {confirm === type && <div className="browser-row">
          <button onClick={() => setConfirm(null)}>{t('common.cancel')}</button>
          <button onClick={() => action({type})}>{t('common.confirm')}</button>
        </div>}
      </div>)}
    </div>}
    <div className="browser-row browser-tools" role="group" aria-label={t('projectBrowser.title')}>
      <Tool label={t('projectBrowser.agentTab')} icon={Bot} onClick={() => action({type:'agentTab'})}/>
      <Tool label={label('window')} icon={ExternalLink} disabled={tab.agent || tab.failed || tab.loading || tab.method !== 'GET' || tab.url === 'about:blank'} onClick={() => action({type:'window'})}/>
      <Tool label={t('projectBrowser.reopen')} icon={Undo2} disabled={!state.canReopen} onClick={() => action({type:'reopen'})}/>
      <Tool label={t('projectBrowser.left')} icon={ChevronLeft} disabled={!index} onClick={() => move(-1)}/>
      <Tool label={t('projectBrowser.right')} icon={ChevronRight} disabled={index === win.tabs.length - 1} onClick={() => move(1)}/>
      <span aria-hidden="true"/>
      <Tool label={label('find')} icon={Search} onClick={() => focus('find')}/>
      <Tool label={`${label('zoom')} −`} icon={Minus} onClick={() => send({type:'zoom', delta:-1})}/>
      <button title={t('privacy.reset')} aria-label={`${label('zoom')} ${tab.zoom ?? 80}% · ${t('privacy.reset')}`} onClick={() => send({type:'zoom', delta:0})}>{tab.zoom ?? 80}%</button>
      <Tool label={`${label('zoom')} +`} icon={Plus} onClick={() => send({type:'zoom', delta:1})}/>
      <span aria-hidden="true"/>
      <Tool label={label('print')} icon={Printer} onClick={() => action({type:'print'})}/>
      <Tool label={label('fullscreen')} icon={Maximize} onClick={() => action({type:'fullscreen'})}/>
    </div>
    <form className="browser-row" onSubmit={e => {
      e.preventDefault();
      navigate(pages[active]?.url ?? draft ?? '');
    }}>
      <Tool label={labels['settings.back']!} icon={ArrowLeft} disabled={tab.agent || !tab.canGoBack} onClick={() => action({type:'back'})}/>
      <span className="browser-wide"><Tool label={t('projectBrowser.forward')} icon={ArrowRight} disabled={tab.agent || !tab.canGoForward} onClick={() => action({type:'forward'})}/></span>
      <Tool disabled={(tab.agent && !tab.loading) || (tab.crashed && !tab.recoverable)} label={tab.loading ? labels['composer.stop']! : t('projectBrowser.reload')} icon={tab.loading ? X : RotateCw} onClick={() => action({type:tab.loading ? 'stop' : 'reload'})}/>
      <input ref={address} readOnly={tab.agent} aria-label={t('projectBrowser.address')} placeholder={tab.agent ? t('projectBrowser.agentTab') : t('projectBrowser.address')} autoComplete="off" spellCheck={false}
        role="combobox" aria-autocomplete="list" aria-expanded={!!pages.length} aria-controls={pages.length ? listId : undefined}
        aria-activedescendant={pages[active] ? `${listId}-${active}` : undefined}
        value={draft ?? (tab.url === 'about:blank' ? '' : tab.url)} onFocus={e => { e.target.select(); setOpen(true); }} onBlur={resetAddress}
        onChange={e => { setDraft(e.target.value); setOpen(true); setActive(-1); }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape') { e.stopPropagation(); resetAddress(); }
          if (pages.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setActive(e.key === 'ArrowDown' ? (active + 1) % pages.length : (active <= 0 ? pages.length : active) - 1);
          }
        }}/>
      <button type="button" title={label('bookmark')} aria-label={label('bookmark')} aria-pressed={bookmarked} disabled={tab.url === 'about:blank'} onClick={() => action({type:'bookmark'})}><Star size={16} fill={bookmarked ? 'currentColor' : 'none'}/></button>
    </form>
    {!!pages.length && <AddressSuggestions pages={pages} active={active} choose={navigate} label={label('history')} id={listId}/>}
    {finding && <form className="browser-row" onSubmit={e => { e.preventDefault(); if (term) send({type:'find',text:term,forward:true}); }}>
      <input ref={search} type="search" autoFocus maxLength={1024} aria-label={label('find')} placeholder={label('find')} value={term}
        onChange={e => { setTerm(e.target.value); send({type:'find',text:e.target.value}); }}/>
      <output>{tab.matches}</output>
      <Tool label={t('settings.back')} icon={ArrowUp} disabled={!term} onClick={() => send({type:'find',text:term,forward:false})}/>
      <Tool label={label('forward')} icon={ArrowDown} disabled={!term} onClick={() => send({type:'find',text:term,forward:true})}/>
      <Tool label={t('common.close')} icon={X} onClick={stopFind}/>
    </form>}
    {/* A second row on lease acquisition would resize the page and invalidate fresh references. */}
    {(canPause || controlling) && <div className="browser-row browser-controls">
      {canPause && <button onClick={() => action({type:'pauseAll'})}><Pause size={13} aria-hidden="true"/>{t('projectBrowser.pauseAll')}</button>}
      {controlling && <div className="browser-control-status" role="status">
        {control === 'active' && tab.agent
          ? <span className="browser-operating-label">{t('projectBrowser.operating')}</span>
          : <span>{control === 'pending' ? t('projectBrowser.pending') : t('projectBrowser.active')} · {tab.title || tab.url}</span>}
        <button onClick={() => action({type:'takeover'})}>{t('projectBrowser.takeover')}</button>
      </div>}
    </div>}
    {control === 'blocked' && !manual && !takeover && <div className="browser-row" role="status">{t('projectBrowser.blocked')}</div>}
    {manual && <div className="browser-row" role="status">{tab.sensitiveHandoff ? t('projectBrowser.sensitive') : needsGet ? t('projectBrowser.resumeGet') : label('manual')}<button disabled={!!state.popupCount || needsGet || tab.loading} onClick={() => action({type:'resume'})}>{label('resume')}</button></div>}
    {!!downloads.length && !menu && <button onClick={() => setMenu(true)}>{label('downloads')} ({downloads.length})</button>}
    {tab.crashed ? <div role="alert">{t('projectBrowser.crashed')}
      {tab.recoverable && <button onClick={() => action({type:'reload'})}>{t('projectBrowser.reload')}</button>}
      <button onClick={() => action({type:'close',id:tab.id})}>{t('tabs.close')}</button>
    </div> : (error || tab.failed) && <div role="alert">{t('projectBrowser.failed')}</div>}
    {/* The SDK measures the visible slot; the native page never enters this DOM. */}
    <div className="browser-viewport" data-browser-slot={visible && !menu ? generation : undefined}>
      {takeover && preview && <img src={preview} alt="" draggable={false}/>}
      {takeover && <div className="browser-takeover" role="status">
        <div>
          <Bot size={28} aria-hidden="true"/>
          <strong>{t('projectBrowser.isolated')}</strong>
          {control === 'blocked' && <span>{t('projectBrowser.blocked')}</span>}
          <button onClick={() => action({type:'takeover'})}>{t('projectBrowser.takeover')}</button>
        </div>
      </div>}
    </div>
  </section>;
}
