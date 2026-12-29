import { expect, test } from 'bun:test';
import { suggestions } from '../src/history';

test('recent distinct addresses match title or URL, newest first', () => {
  const pages = Array.from({length: 9}, (_, visitedAt) => ({url:`https://site.test/${visitedAt}`, title:`Page ${visitedAt}`, visitedAt}));
  pages.push({...pages[1]!, visitedAt: 10});
  expect(suggestions(pages, '').map(p => p.visitedAt)).toEqual([10,8,7,6,5,4]);
  expect(suggestions(pages, ' PAGE 1 ')).toEqual([pages[9]!]);
  expect(suggestions(pages, 'TEST/5')).toEqual([pages[5]!]);
  expect(suggestions([], '')).toEqual([]);
});
