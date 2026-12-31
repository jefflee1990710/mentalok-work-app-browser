'use client';
/** @module apps/browser/browser-library — one library list opened from the toolbar. */
import { useState } from 'react';
import type { BrowserCommand, BrowserSnapshot } from '@mentalok.io/app-sdk/browser';

export type LibrarySection = 'bookmarks' | 'history' | 'downloads' | 'permissions';

export function BrowserLibrary({ section, state, tabAgent, labels, label, send, action }: {
  section: LibrarySection;
  state: BrowserSnapshot['state'];
  tabAgent: boolean;
  labels: Record<string, string>;
  label(key: string): string;
  send(command: BrowserCommand): void;
  action(command: BrowserCommand): void;
}) {
  const t = (key: string) => labels[key]!;
  const [confirm, setConfirm] = useState<'clearData' | 'clearHistory' | null>(null);
  const clear = section === 'history' ? 'clearHistory' : section === 'permissions' ? 'clearData' : null;
  return <div className="browser-options">
    <h2>{label(section)}</h2>
    {section === 'bookmarks' || section === 'history' ? <>
      {!state[section].length && <p>{t('select.empty')}</p>}
      {state[section].map((page, i) => <div className="browser-entry" key={`${page.url}-${i}`}>
        <button disabled={tabAgent} title={page.url} onClick={() => action({type:'navigate', input:page.url})}>{page.title || page.url}</button>
      </div>)}
    </> : section === 'downloads' ? <>
      {!state.downloads.length && <p>{t('select.empty')}</p>}
      {state.downloads.map((item, i) => <div className="browser-entry" key={`${item.startedAt}-${i}`}>
        <bdi>{item.url}</bdi><br/><bdi>{item.path}</bdi>
        {item.id ? <div className="browser-row"><progress aria-label={label('downloads')} max={item.total || 1} value={item.total ? item.received : undefined}/>
          <span>{item.received ?? 0} B</span><button onClick={() => send({type:'cancelDownload', id:item.id!})}>{t('common.cancel')}</button></div>
          : item.status && <p>{label(item.status)}</p>}
      </div>)}
    </> : <>
      {!state.siteSettings.length && <p>{t('select.empty')}</p>}
      {state.siteSettings.map(({origin, permission, decision}) => <div className="browser-entry" key={`${origin}-${permission}`}>
        {origin} · {label(permission) || permission} · {t(decision === 'allow' ? 'permission.allowAlways' : 'permission.reject')}
        <button onClick={() => send({type:'forget', origin, permission})}>{t('privacy.reset')}</button>
      </div>)}
    </>}
    {clear && <div className="browser-entry">
      <button onClick={() => setConfirm(clear)}>{label(clear)}</button>
      {confirm === clear && <div className="browser-row">
        <button onClick={() => setConfirm(null)}>{t('common.cancel')}</button>
        <button onClick={() => action({type:clear})}>{t('common.confirm')}</button>
      </div>}
    </div>}
  </div>;
}
