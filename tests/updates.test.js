import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const memory = {};
globalThis.localStorage = { getItem: (k) => memory[k] ?? null, setItem: (k, v) => { memory[k] = String(v); } };
const store = await import('../src/store.js');
const result = (id) => ({ schema: 'gamify.event/1', id, type: 'exercise.benchmark', test: 'dead_hang', value: 60, place: 'home', at: '2026-12-20T12:00:00Z' });
const workout = { schema: 'gamify.event/1', id: 'w', source: 'exercise-progression', type: 'exercise.workout', kinds: ['core'], place: 'home', at: '2026-12-20T12:00:00Z' };

test('the phone list names every file of the app, and no others', () => {
  const list = JSON.parse(execFileSync('node', ['tools/files.js'], { cwd: new URL('../', import.meta.url), encoding: 'utf8' }));
  assert.match(list.commit, /^[0-9a-f]{40,64}$/);
  const offline = [...readFileSync(new URL('../sw.js', import.meta.url), 'utf8').matchAll(/'([\w./-]+\.\w+)'/g)].map((m) => m[1]).filter((f) => f !== 'manifest.webmanifest');
  for (const f of offline) assert.match(list.files[f] ?? '', /^[0-9a-f]{64}$/, f);
  assert.ok(Object.keys(list.files).every((f) => /^(index\.html|styles\.css|src\/|icons\/)/.test(f)));
});

test('results a page lost come back from the kept copy; deleted ones stay deleted, and nothing doubles', () => {
  for (const id of ['a', 'b']) store.addEvent(result(id));
  store.addWorkout(workout);
  const kept = store.snapshot();
  assert.equal(store.takeBack(kept), 0);
  store.deleteEvent('b');
  store.addEvent(result('later'));
  memory['ep.events'] = JSON.stringify([result('later')]);
  delete memory['ep.workouts'];
  assert.equal(store.takeBack(kept), 2);
  assert.deepEqual(store.loadEvents().map((e) => e.id).sort(), ['a', 'later']);
  assert.equal(store.loadWorkouts().length, 1);
});

test('no copy, or a damaged one, changes nothing', () => {
  const before = store.snapshot();
  for (const text of ['', '{', 'null', '{}']) assert.equal(store.takeBack(text), 0);
  assert.equal(store.snapshot(), before);
});

test('importing into a copy with no history brings the settings too, over ones made here', () => {
  store.saveSettings({ place: 'home' });
  assert.equal(store.historySettled(), false);
  assert.equal(store.adoptSettings({ place: 'onelife' }), false);
  assert.equal(store.adoptSettings({ place: 'onelife' }, { replace: true }), true);
  assert.equal(store.loadSettings().place, 'onelife');
  store.settleHistory();
  assert.equal(store.historySettled(), true);
});
