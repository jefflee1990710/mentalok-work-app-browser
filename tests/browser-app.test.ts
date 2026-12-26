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

test('SDKs are pinned to public npm releases', async () => {
  const pkg = await Bun.file('package.json').json();
  const lock = await Bun.file('package-lock.json').json();
  for (const [name, version] of [['app-sdk','0.7.0'], ['react','0.7.1']] as const) {
    const id = `@mentalok.io/${name}`;
    expect(pkg.dependencies[id]).toBe(version);
    expect(lock.packages[`node_modules/${id}`]).toMatchObject({
      version, resolved: `https://registry.npmjs.org/${id}/-/${name}-${version}.tgz`,
      integrity: expect.stringMatching(/^sha512-/),
    });
  }
});
