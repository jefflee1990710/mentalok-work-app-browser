import assert from 'node:assert/strict';
import test from 'node:test';
import { createPreviewClient } from '../src/preview.ts';

function setup() {
  const client = createPreviewClient();
  let snapshot;
  const unsubscribe = client.subscribe(next => { snapshot = next; });
  return {
    client, unsubscribe,
    current: () => snapshot.state.windows[0],
    send: command => client.command(snapshot.generation, command),
  };
}

test('opening and selecting tabs preserves previous snapshots; closing the last tab leaves a usable blank tab', async () => {
  const { current, send } = setup();
  const initial = current();
  await send({ type: 'new' });
  const second = current().selectedTabId;
  assert.notEqual(second, initial.selectedTabId);
  assert.equal(initial.tabs.length, 1);
  assert.equal(current().tabs.length, 2);
  await send({ type: 'select', id: initial.selectedTabId });
  assert.equal(current().selectedTabId, initial.selectedTabId);
  await send({ type: 'close', id: initial.selectedTabId });
  assert.equal(current().selectedTabId, second);
  await send({ type: 'close', id: second });
  assert.equal(current().tabs.length, 1);
  assert.equal(current().tabs[0].url, 'about:blank');
  assert.equal(current().selectedTabId, current().tabs[0].id);
});

test('navigation is offline, per tab and discards forward history on a new branch', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected network request'));
  const { current, send } = setup();
  const first = current().selectedTabId;
  await send({ type: 'navigate', input: 'https://example.test/a' });
  await send({ type: 'navigate', input: 'https://example.test/b' });
  await send({ type: 'new' });
  assert.equal(current().tabs[1].canGoBack, false);
  await send({ type: 'select', id: first });
  await send({ type: 'back' });
  assert.equal(current().tabs[0].url, 'https://example.test/a');
  await send({ type: 'forward' });
  assert.equal(current().tabs[0].url, 'https://example.test/b');
  await send({ type: 'back' });
  await send({ type: 'navigate', input: 'offline search' });
  assert.equal(current().tabs[0].canGoForward, false);
  assert.equal(current().tabs[0].url, 'offline search');
  assert.equal(fetch.mock.callCount(), 0);
});

test('stale requests, native-only commands and detached listeners cannot change the displayed tabs', async () => {
  const { current, client, unsubscribe, send } = setup();
  await client.command(-1, { type: 'new' });
  await send({ type: 'agentTab' });
  assert.equal(current().tabs.length, 1);
  unsubscribe();
  await send({ type: 'new' });
  assert.equal(current().tabs.length, 1);
});
