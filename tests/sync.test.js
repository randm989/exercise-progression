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

test('workouts are kept apart from results, sent to the Mac, and come back with them', async () => {
  mem.clear();
  const result = { schema: 's', id: 'r', type: 'exercise.benchmark', source: 'exercise-progression', test: 'dead_hang', at: '2026-12-01T10:00:00Z', value: 40 };
  const workout = { schema: 's', id: 'w', type: 'exercise.workout', source: 'exercise-progression', kinds: ['legs'], at: '2026-12-01T11:00:00Z' };
  assert.equal(store.takeIn([result, workout, workout, { ...workout, id: 'x', kinds: null }]), 2);
  assert.deepEqual([store.loadEvents().length, store.loadWorkouts().length], [1, 1]);
  let sent;
  await store.sync('https://mac/events', async (u, init) => { sent = JSON.parse(init.body).events; return { ok: true }; });
  assert.deepEqual(sent.map((e) => e.id), ['r', 'w']);
  const back = await store.fetchBackup('https://mac/events', async () => ({ ok: true, json: async () => ({ events: sent }) }));
  assert.equal(back.length, 2);
  assert.equal(store.missingHere(back).length, 0);
  store.deleteWorkout('w');
  assert.equal(store.takeIn([workout]), 0);
});

test('results from Onelife logged as the gym are refiled once, as corrections', () => {
  mem.clear();
  const r = (id, day, place = 'gym') => ({ schema: 's', id, source: 'exercise-progression', type: 'exercise.benchmark', test: 'dead_hang', at: new Date(`2026-12-${day}T15:00:00`).toISOString(), place, value: 40 });
  store.saveEvents([r('a', 25), r('b', 26), r('c', 26, 'home'), r('d', 28)]);
  store.addWorkout({ ...r('w', 28), type: 'exercise.workout', kinds: ['push'] });
  assert.equal(store.refileGyms(), 3);
  assert.deepEqual(store.loadEvents().map((e) => e.place), ['gym', 'onelife', 'home', 'onelife']);
  assert.equal(store.loadWorkouts()[0].place, 'onelife');
  assert.deepEqual([...store.retractedIds()].sort(), ['b', 'd', 'w']);
  assert.ok(!store.loadEvents().some((e) => ['b', 'd'].includes(e.id)));
  assert.equal(store.refileGyms(), 0);
  store.takeIn([r('b', 26), r('n', 28)]); // the old one stays withdrawn; one only the Mac had is refiled too
  assert.deepEqual(store.loadEvents().map((e) => e.place), ['gym', 'onelife', 'home', 'onelife', 'onelife']);
});

test('stars travel with a backup: the latest tap wins, and other settings stay', () => {
  mem.clear();
  store.saveSettings({ place: 'home', gyms: true, places: {}, stars: { a: { on: false, at: '2026-12-30T00:00:00Z' }, b: { on: true, at: '2026-12-29T00:00:00Z' } } });
  const from = { place: 'onelife', stars: { a: { on: true, at: '2026-12-29T00:00:00Z' }, b: { on: false, at: '2026-12-31T00:00:00Z' }, c: { on: true, at: '2026-12-29T00:00:00Z' } } };
  assert.equal(store.adoptSettings(from), false);
  const s = store.loadSettings();
  assert.deepEqual([s.place, s.stars.a.on, s.stars.b.on, s.stars.c.on], ['home', false, false, true]);
  assert.equal(store.adoptSettings({ place: 'onelife' }, { replace: true }), true);
  assert.deepEqual([store.loadSettings().place, store.loadSettings().stars.c.on], ['onelife', true]);
  store.setStar('c', false);
  assert.equal(store.loadSettings().stars.c.on, false);
});
