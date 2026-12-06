import { test } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
const store = await import('../src/store.js');

test('sync sends results and deletions, and records the outcome', async () => {
  store.saveEvents([{ id: 'a' }, { id: 'b' }]);
  store.deleteEvent('a');
  let sent;
  const ok = await store.sync('https://mac/events', async (url, init) => { sent = JSON.parse(init.body); return { ok: true }; });
  assert.equal(ok.ok, true);
  assert.deepEqual(sent.events.map((e) => e.id ?? e.type).slice(0, 1), ['b']);
  assert.equal(sent.events[1].type, 'gamify.retract');
  assert.equal(sent.events[1].target, 'a');
  const down = await store.sync('https://mac/events', async () => { throw new Error('offline'); });
  assert.equal(down.ok, false);
  assert.equal(store.syncStatus().ok, false);
});
