import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask, question } from '../src/ask.js';
import { MOVES, TESTS, testById } from '../src/catalog.js';
import { lightFor, mainMuscles, movesFor, soonFor } from '../src/moves.js';

const now = new Date('2027-01-01T13:00:00');
const at = (day, hour = 12) => new Date(`${day}T${hour}:00:00`).toISOString();
const workout = (day, id, o = {}) => ({ schema: 's', id: `${day}${id}`, type: 'exercise.workout', at: at(day), place: 'onelife', kinds: [id], sets: 3, reps: 10, weight_lb: 30, reps_in_reserve: 2, ...o });
const settings = { place: 'onelife', stars: { tbar_shrug: { on: true, at: at('2026-12-30') } } };
const trapbar = testById('trapbar_5');
const plan = [{ date: now, tests: [] }, { date: new Date('2027-01-02T12:00:00'), tests: [{ test: trapbar, status: 'due' }] }];
const base = { events: [], settings, place: 'onelife', plan, tests: TESTS, now };

test('the question has every muscle, the tests ahead and only exercises he may do', () => {
  const q = question({ ...base, workouts: [workout('2027-01-01', 'db_curl', { at: new Date('2027-01-01T11:00:00').toISOString(), sets: 6, reps_in_reserve: 0, note: 'a private note' })], soon: soonFor([trapbar]), heavySoon: true });
  assert.equal(q.day, '2027-01-01');
  assert.equal(q.days_ahead[0].tests[0].name, trapbar.name);
  assert.equal(q.muscles.find((m) => m.name.startsWith('Biceps')).state, 'tapped out');
  assert.ok(!q.moves.some((m) => m.id === 'db_curl' || m.heavy), 'nothing for a tapped out muscle, and no heavy pull before the trap bar');
  assert.ok(q.moves.find((m) => m.id === 'tbar_shrug').needed_tomorrow);
  assert.ok(!JSON.stringify(q).includes('private'), 'notes stay on the phone');
  assert.ok(JSON.stringify(q).length < 100e3);
});

test('an exercise comes with the last time and the app’s own suggestion', () => {
  const m = question({ ...base, workouts: [workout('2026-12-28', 'db_curl', { weight_lb: 25, reps: 10 })] }).moves.find((x) => x.id === 'db_curl');
  assert.deepEqual([m.last.weight_lb, m.try.weight_lb, m.try.reps], [25, 25, 11]);
});

test('the day before the trap bar nothing mainly works what it needs, shrugs and inner thighs included', () => {
  const a = { moves: MOVES, workouts: [], events: [], settings, place: 'onelife', tests: [], soon: soonFor([trapbar]), now };
  const picks = movesFor({ ...a, heavySoon: true, count: 6 });
  assert.ok(picks.length >= 3);
  for (const m of [...picks, ...lightFor({ ...a, picks, between: 2 })]) assert.ok(!mainMuscles(m).some((g) => a.soon.includes(g)), m.id);
  assert.ok(movesFor({ ...a, soon: [], count: 6 }).length >= 3);
});

const answer = { schema: 'gamify.event/1', id: 'p', type: 'exercise.pick', at: now.toISOString(), day: '2027-01-01', verdict: 'rest', say: 'Four days already.', moves: [] };
const mac = (...replies) => { const calls = []; return { calls, wait: async () => {}, fetchFn: async (url) => { calls.push(url); const r = replies.shift(); if (r instanceof Error) throw r; return { ok: r !== null, json: async () => r }; } }; };

test('asking waits for the answer, through a dropped request', async () => {
  const m = mac({ job: 'j1' }, { state: 'reading' }, new Error('offline'), { state: 'done', result: answer });
  assert.equal(await ask('https://mac.test/events', {}, m), answer);
  assert.deepEqual(m.calls.slice(0, 2), ['https://mac.test/coach', 'https://mac.test/coach/j1']);
});

test('no Mac, a failure, a restart, nonsense or silence is no answer', async () => {
  for (const replies of [[new Error('offline')], [null], [{ job: 'j' }, { state: 'failed' }], [{ job: 'j' }, null], [{ job: 'j' }, { state: 'done', result: { type: 'x' } }]]) assert.equal(await ask('https://mac.test/events', {}, mac(...replies)), null);
  let t = 0;
  assert.equal(await ask('https://mac.test/events', {}, { ...mac({ job: 'j' }, ...Array(99).fill({ state: 'reading' })), now: () => (t += 60e3) }), null);
});
