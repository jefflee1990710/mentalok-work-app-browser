import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('signs the exact archive and refuses mismatched tags', () => {
  const dir = mkdtempSync(join(tmpdir(), 'release-'));
  const {privateKey,publicKey} = generateKeyPairSync('ed25519');
  const manifest = JSON.parse(readFileSync('mentalok.json'));
  const bytes = Buffer.from('fixture');
  const env = { ...process.env, WORKAPP_SIGNING_KEY:privateKey.export({type:'pkcs8',format:'pem'}), GITHUB_REF_NAME:`v${manifest.version}` };
  try {
    writeFileSync(join(dir,'app.mentalokapp'), bytes);
    const run = () => execFileSync(process.execPath,['scripts/release.mjs',dir],{env,stdio:'pipe'});
    run();
    const {payload,signature} = JSON.parse(readFileSync(join(dir,'workapp-v1.json')));
    assert.ok(verify(null,Buffer.from(payload),publicKey,Buffer.from(signature,'base64')));
    assert.equal(JSON.parse(payload).asset.digest,createHash('sha256').update(bytes).digest('hex'));
    assert.deepEqual(JSON.parse(payload).manifest,manifest);
    env.GITHUB_REF_NAME = 'v0.0.0';
    assert.throws(run);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
