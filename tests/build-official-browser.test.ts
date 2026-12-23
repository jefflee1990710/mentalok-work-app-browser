/** @module tests/build-official-browser — verify the standalone package produced by npm run build. */
import { expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { parseWebManifest } from '@mentalok.io/app-sdk/web-manifest';

test('builds a self-contained Browser with the original identity', async () => {
  const files = unzipSync(await readFile('dist/app.mentalokapp'));
  expect(parseWebManifest(JSON.parse(strFromU8(files['mentalok.json']!))).id).toBe('mentalok.browser');
  const html = strFromU8(files['dist/index.html']!);
  expect(html).toContain('src="./assets/');
  for (const [, path] of html.matchAll(/(?:src|href)="\.\/(.*?)"/g)) expect(files[`dist/${path}`]?.length).toBeGreaterThan(0);
});
