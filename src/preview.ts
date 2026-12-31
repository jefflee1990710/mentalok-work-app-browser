/** @module browser/preview */
import type { BrowserClient, BrowserSnapshot } from '@mentalok.io/app-sdk/browser';

/** Addresses are display text only. No web contents or host services are created. */
export function createPreviewClient(): BrowserClient {
  let serial = 0;
  const blank = () => ({ id: `tab-${++serial}`, entries: ['about:blank'], index: 0 });
  const tabs = [blank()];
  let selected = tabs[0]!;
  let large = false;
  let panel: BrowserSnapshot['state']['panel'] = 'browser';
  const generation = 1;
  const listeners = new Set<(snapshot: BrowserSnapshot | null) => void>();

  // Keep mutable navigation stacks private and publish fresh views to React.
  function snapshot(): BrowserSnapshot {
    return {
      generation,
      state: {
        profileId: 'preview', panel, large, selectedWindowId: 'preview',
        bookmarks: [], history: [], downloads: [], siteSettings: [],
        windows: [{
          id: 'preview', temporary: true, selectedTabId: selected.id,
          tabs: tabs.map(({ id, entries, index }) => ({
            id, title: '', url: entries[index]!, method: 'GET',
            canGoBack: index > 0, canGoForward: index < entries.length - 1,
          })),
        }],
      },
    };
  }

  return {
    async preview() { return undefined; },
    subscribe(callback) {
      listeners.add(callback);
      callback(snapshot());
      return () => { listeners.delete(callback); };
    },
    async command(expected, command) {
      if (expected !== generation) return;
      if ((command as {type:string}).type === 'annotate') return;
      switch (command.type) {
        case 'panel': panel = command.panel; break;
        case 'enlarge': large = command.large; break;
        case 'new':
          selected = blank();
          tabs.push(selected);
          break;
        case 'select':
          selected = tabs.find(tab => tab.id === command.id) ?? selected;
          break;
        case 'close': {
          const index = tabs.findIndex(tab => tab.id === command.id);
          if (index < 0) return;
          tabs.splice(index, 1);
          if (!tabs.length) tabs.push(blank());
          if (selected.id === command.id) selected = tabs[index] ?? tabs[index - 1]!;
          break;
        }
        case 'navigate': {
          const address = command.input.trim() || 'about:blank';
          if (address === selected.entries[selected.index]) return;
          selected.entries.splice(selected.index + 1, Infinity, address);
          selected.index++;
          break;
        }
        case 'back': if (selected.index > 0) selected.index--; break;
        case 'forward': if (selected.index + 1 < selected.entries.length) selected.index++; break;
        default: return;
      }
      const next = snapshot();
      listeners.forEach(callback => callback(next));
    },
  };
}
