'use client';
/** @module apps/browser/standalone */
import { useCallback, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { files } from '@mentalok.io/app-sdk/files';
import { HtmlPreview } from './html-preview.js';
import { readPreview } from './static-html.js';
import { getTheme, onThemeChange } from '@mentalok.io/app-sdk/web';
import { connectBrowserHost } from '@mentalok.io/app-sdk/browser';
import { BrowserApplication } from './App.js';
import labels from './labels.json';
import { createPreviewClient } from './preview.js';
import { listenForChromeTheme } from './browser-theme.js';
import './standalone.css';

import { listenForSelections } from './selection.js';

listenForChromeTheme();
listenForSelections();

// The standalone panel is always visible, even without a desktop host.
const preview = { client: createPreviewClient(), active: true, visible: true, labels };

// In Vite there is no SDK host; leave color-scheme at the system default.
void getTheme().then(theme => {
  const apply = (value: string) => {
    const root = document.documentElement;
    if (!root.dataset.mentalokTheme) root.style.colorScheme = value;
  };
  apply(theme);
  window.addEventListener('pagehide', onThemeChange(apply), { once: true });
}).catch(error => {
  if (error?.code !== 'SDK_UNAVAILABLE') console.warn('Browser preview: theme unavailable');
});

function StandalonePreview() {
  const [toolbar, update] = useState<{ content: ReactNode; large: boolean }>({ content: null, large: false });
  const setToolbar = useCallback((content: ReactNode, large: boolean) => update({ content, large }), []);
  return (
    <main className="application-panel" data-large={toolbar.large}>
      <header>
        <strong>{labels['projectBrowser.title']}</strong>
        <span>Standalone preview</span>
        {toolbar.content}
      </header>
      <p role="note">The desktop browser host is unavailable. Tabs and addresses stay in memory. No websites are loaded.</p>
      <BrowserApplication {...preview} setToolbar={setToolbar} />
    </main>
  );
}

const root=createRoot(document.getElementById('root')!);
const hosted=connectBrowserHost((client,translations,visible)=>{
  root.render(<main className="application-panel" data-hosted="true">
    <BrowserApplication client={client} labels={translations} active hosted visible={visible} setToolbar={()=>{}}/>
  </main>);
});
if (!hosted) {
  root.render(<StandalonePreview />);
  // Only top-level WorkApp guests receive file grants; native browser chrome uses a frame.
  let revision=0;
  window.addEventListener('pagehide', files.onOpen(async file=>{
    const id=++revision;
    const page=await readPreview(file);
    if (id!==revision) throw Error('Superseded preview');
    flushSync(()=>root.render(<HtmlPreview key={id} page={page}/>));
  }), {once:true});
}
