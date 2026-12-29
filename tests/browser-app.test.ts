/** @module tests/browser-app — Browser must run with only its local labels and SDKs. */
import { expect, test } from 'bun:test';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
test('Browser UI is independent of the shell and has standalone labels', async () => {
  const labels = await Bun.file(join(root,'src/labels.json')).json();
  const files = [...new Bun.Glob('src/**/*.{ts,tsx}').scanSync({cwd:root})];
  expect(files).toContain('src/App.tsx');
  for (const file of files) {
    const code = await Bun.file(join(root,file)).text();
    expect(code).not.toMatch(/window\.mentalok|from ['"](?:electron|node:|\.\.\/\.\.\/)/);
    for (const [,key] of code.matchAll(/['"]((?:projectBrowser|common|tabs|update|permission|privacy|select|settings|composer)\.\w+)['"]/g)) {
      expect(labels[key!]).toMatch(/\S/);
    }
  }
});

test('SDKs are pinned to verified vendor archives', async () => {
  const pkg = await Bun.file('package.json').json();
  const lock = await Bun.file('package-lock.json').json();
  const archive='vendor/mentalok.io-app-sdk-0.10.0.tgz';
  const bytes=await Bun.file(archive).arrayBuffer();
  const digest=Buffer.from(await crypto.subtle.digest('SHA-512',bytes)).toString('base64');
  expect(pkg.dependencies['@mentalok.io/app-sdk']).toBe(`file:${archive}`);
  expect(lock.packages['node_modules/@mentalok.io/app-sdk']).toMatchObject({
    version:'0.10.0',resolved:`file:${archive}`,integrity:`sha512-${digest}`,
  });
});
