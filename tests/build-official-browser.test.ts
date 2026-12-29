/** @module tests/build-official-browser — verify the standalone package produced by npm run build. */
import { expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { parseWebManifest } from '@mentalok.io/app-sdk/web-manifest';

test('ships browser research and user-controlled navigation guides in the archive', async () => {
  const files = unzipSync(await readFile('dist/app.mentalokapp'));
  const manifest = JSON.parse(strFromU8(files['mentalok.json']!));
  expect(manifest).toEqual(await Bun.file('mentalok.json').json());
  expect(manifest.skills?.map((s: {name:string}) => s.name)).toEqual(['browser-research', 'browser-navigation']);
  for (const {name, path, description} of manifest.skills) {
    expect(path).toBe(`skills/${name}/SKILL.md`);
    expect(description).toMatch(/^[ -~]{1,200}$/);
    const bytes = files[`dist/${path}`]!;
    expect(bytes.length).toBeLessThanOrEqual(32768);
    const guide = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
    expect(guide).toBe(await Bun.file(`public/${path}`).text());
    for (const tool of name === 'browser-research' ? ['browser_find', 'browser_links', 'browser_snapshot'] : ['browser_action', 'browser_handoff', 'browser_download']) expect(guide).toContain(tool);
  }
});

test('builds a self-contained Browser with the original identity', async () => {
  const files = unzipSync(await readFile('dist/app.mentalokapp'));
  const {skills, ...base} = JSON.parse(strFromU8(files['mentalok.json']!));
  expect(parseWebManifest(base).id).toBe('mentalok.browser');
  expect(base.permissions).toEqual(['browser','browser.downloads','browser.automation','files','workflow','agent.tools','agent.draft']);
  expect(base.origins).toBeUndefined();
  const names=['snapshot','read','search','viewport','result'];
  expect(base.tools.map((tool:{name:string})=>tool.name)).toEqual(names);
  expect(JSON.parse(strFromU8(files['dist/automation.json']!))).toEqual({toolContext:'active-view',operations:['register','leave','finish',...names]});
  expect(strFromU8(files['dist/automation.js']!)).toBe(await Bun.file('public/automation.js').text());
  for(const {path} of skills) for(const name of names) expect(strFromU8(files[`dist/${path}`]!)).toContain('`'+name+'`');
  expect(base.fileAssociations).toEqual([{extensions:['.html','.htm','.xhtml'], actions:['open']}]);
  const html = strFromU8(files['dist/index.html']!);
  expect(html).toContain('src="./assets/');
  for (const [, path] of html.matchAll(/(?:src|href)="\.\/(.*?)"/g)) expect(files[`dist/${path}`]?.length).toBeGreaterThan(0);
});
