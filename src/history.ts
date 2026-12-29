/** @module apps/browser/history — use only the current project's history. */
import type { BrowserPage } from '@mentalok.io/app-sdk/browser';

export function suggestions(history: (BrowserPage & { visitedAt: number })[], query: string) {
  const term = query.trim().toLowerCase();
  const recent = new Map<string, BrowserPage & { visitedAt: number }>();
  for (const page of [...history].sort((a,b) => b.visitedAt - a.visitedAt)) {
    if (recent.has(page.url)) continue;
    if (page.url.toLowerCase().includes(term) || page.title.toLowerCase().includes(term)) recent.set(page.url, page);
    if (recent.size === 6) break;
  }
  return [...recent.values()];
}
