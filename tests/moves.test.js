import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOVES, TESTS, testById } from '../src/catalog.js';
import { movesFor } from '../src/moves.js';
import { GROUPS } from '../src/muscles.js';
import { prescribe } from '../src/prescribe.js';
import { isFree, isWorkout, workoutEvent } from '../src/workouts.js';

const now = new Date('2026-12-28T18:00:00');
const did = (id, daysAgo) => workoutEvent({ kinds: [id], place: 'gym', at: new Date(now - daysAgo * 864e5), details: { sets: 3, reps: 10, weight_lb: 30 } });
const pick = (workouts, tests = [], place = 'gym') => movesFor({ moves: MOVES, workouts, settings: {}, place, tests: tests.map(testById), now }).map((m) => m.id);

test('moves name real muscles and never clash with a test id', () => {
  for (const m of MOVES) {
    for (const k of Object.keys(m.muscles)) assert.ok(GROUPS[k], k);
    assert.ok(!TESTS.some((t) => t.id === m.id) && m.aim && m.how);
  }
});

test('two a day, longest ago first, and logging one today brings up no other', () => {
  assert.deepEqual(pick([]), ['db_curl', 'db_shoulder_press']);
  const log = [did('db_curl', 2), did('db_shoulder_press', 4)];
  assert.deepEqual(pick(log), ['kb_swing', 'db_shoulder_press']);
  assert.deepEqual(pick([...log, did('kb_swing', 0)]), ['kb_swing', 'db_shoulder_press']);
});

test('a move that repeats a test of the day waits, and gym moves stay at the gym', () => {
  assert.deepEqual(pick([], ['db_bench_5', 'trapbar_5']), ['db_curl']);
  assert.deepEqual(pick([], [], 'home'), []);
});

test('moves are whole workout events, but swings never soften a deadlift cut', () => {
  const w = did('kb_swing', 20);
  assert.ok(isWorkout(w) && !isFree(w));
  assert.equal(w.weight_lb, 30);
  const set = { test: 'trapbar_5', at: new Date(now - 50 * 864e5).toISOString(), inputs: { weight_lb: 300, reps: 5, reps_in_reserve: 2 } };
  assert.equal(prescribe(testById('trapbar_5'), [set], now, null, [w]).weight, 270);
});
