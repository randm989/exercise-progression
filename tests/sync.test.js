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

test('backup: this app\'s results only, without deleted ones, and nothing when the Mac is away', async () => {
  const r = (id, x = {}) => ({ schema: 's', id, source: 'exercise-progression', type: 'exercise.benchmark', test: 'dead_hang', at: '2026-12-01T10:00:00Z', value: 40, ...x });
  const events = [r('a'), r('b'), { ...r('c'), source: 'game-nav' }, { ...r('d'), type: 'exercise.plan' },
    { schema: 's', id: 'x', source: 'exercise-progression', type: 'gamify.retract', target: 'b' }];
  const got = await store.fetchBackup('https://mac/events', async () => ({ ok: true, json: async () => ({ events }) }));
  assert.deepEqual(got.map((e) => e.id), ['a']);
  assert.deepEqual(await store.fetchBackup('https://mac/events', async () => { throw new Error('offline'); }), []);
});

test('backup settings are taken only by a phone with none', () => {
  mem.delete('ep.settings');
  assert.equal(store.adoptSettings({ testsPerDay: 2 }), true);
  assert.equal(store.adoptSettings({ testsPerDay: 1 }), false);
  assert.equal(store.loadSettings().testsPerDay, 2);
});

test('a damaged log is set aside, not written over', () => {
  mem.set('ep.events', '[{"id":"a"');
  assert.deepEqual(store.loadEvents(), []);
  store.addEvent({ id: 'b' });
  assert.equal(mem.get('ep.events.damaged'), '[{"id":"a"');
  assert.equal(store.loadEvents().length, 1);
});

test('a correction swaps in place and withdraws the old id', () => {
  mem.clear();
  store.saveEvents([{ id: 'a' }, { id: 'b' }]);
  store.replaceEvent('a', { id: 'c' });
  assert.deepEqual(store.loadEvents().map((e) => e.id), ['c', 'b']);
  assert.ok(store.retractedIds().has('a'));
});

test('the Mac\'s extra results are offered until brought back, deleted or turned down', () => {
  mem.clear();
  store.saveEvents([{ id: 'here' }, { id: 'gone' }]);
  store.deleteEvent('gone');
  const mac = ['here', 'gone', 'lost', 'junk'].map((id) => ({ id }));
  assert.deepEqual(store.missingHere(mac).map((e) => e.id), ['lost', 'junk']);
  store.ignoreBackup([{ id: 'junk' }]);
  assert.deepEqual(store.missingHere(mac).map((e) => e.id), ['lost']);
});
