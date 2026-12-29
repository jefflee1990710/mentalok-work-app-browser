'use client';
/** @module apps/browser/address-suggestions — reserve space above the native page. */
import type { BrowserPage } from '@mentalok.io/app-sdk/browser';

export function AddressSuggestions({ pages, active, choose, label, id }: {
  pages: BrowserPage[]; active: number; choose(url: string): void; label: string; id: string;
}) {
  return <div className="address-suggestions" role="listbox" aria-label={label} id={id}>
    {pages.map(({url,title}, i) => <button key={url} type="button" role="option" id={`${id}-${i}`}
      aria-selected={i === active} tabIndex={-1} onMouseDown={e => e.preventDefault()} onClick={() => choose(url)}>
      {title && <bdi>{title}</bdi>}<span dir="ltr">{url}</span>
    </button>)}
  </div>;
}
