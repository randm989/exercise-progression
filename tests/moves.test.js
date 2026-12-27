import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOVES, TESTS, testById } from '../src/catalog.js';
import { freeLift, lastOf, liftsUsed, movesFor, suggest } from '../src/moves.js';
import { GROUPS } from '../src/muscles.js';
import { prescribe } from '../src/prescribe.js';
import { isFree, isWorkout, labelOf, workoutEvent } from '../src/workouts.js';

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

const curl = MOVES.find((m) => m.id === 'db_curl');
const set = (reps, weight_lb, reps_in_reserve, daysAgo = 3) => ({ kinds: ['db_curl'], at: new Date(now - daysAgo * 864e5).toISOString(), sets: 3, reps, weight_lb, reps_in_reserve });
const next = (...a) => { const s = suggest(curl, set(...a), now); return [s.reps, s.weight]; };

test('reps climb to the top of the range, then the weight goes up', () => {
  assert.equal(suggest(curl, null, now), null);
  assert.deepEqual(next(10, 50, 2), [11, 50]);
  assert.deepEqual(next(10, 50, 4), [12, 50]);
  assert.deepEqual(next(11, 50, 4), [12, 50]);
  assert.deepEqual(next(12, 50, 1), [12, 50]);
  assert.deepEqual(next(12, 50, 2), [8, 55]);
  assert.deepEqual(next(12, 20, 2), [12, 20]); // 25% jump: wait
  assert.deepEqual(next(12, 20, 4), [5, 25]);
});

test('nothing left means lighter, or fewer reps at the lightest weight', () => {
  assert.deepEqual(next(10, 30, 0), [12, 25]);
  assert.deepEqual(next(10, 5, 0), [8, 5]);
});

test('time away: no increase, then lighter, never heavier or below nothing', () => {
  assert.deepEqual(next(12, 50, 4, 15), [12, 50]);
  assert.deepEqual(next(12, 50, 4, 22), [10, 45]);
  assert.deepEqual(next(12, 100, 2, 90), [10, 85]);
  assert.deepEqual(next(12, 20, 2, 22), [10, 20]); // 5% of 20 is no dumbbell, so just fewer reps
  assert.deepEqual(next(12, 5, 2, 90), [10, 5]);
  assert.deepEqual(next(12, 3, 2, 90), [10, 3]);
});

test('an entry from before reps left was asked repeats', () => assert.deepEqual(next(12, 30, undefined), [12, 30]));

test('free lifts are kept by name, whatever the capitals, latest first', () => {
  const lift = (name, d, kind = 'push') => workoutEvent({ kinds: [kind], place: 'gym', at: new Date(now - d * 864e5), details: { lift: name, sets: 3, reps: 8, weight_lb: 40, reps_in_reserve: 2 } });
  const log = [lift('Cable fly', 9), lift('Lat pulldown', 5, 'pull'), lift('cable fly', 2), did('db_curl', 1)];
  assert.deepEqual(liftsUsed(log).map((m) => [m.name, m.kind]), [['cable fly', 'push'], ['Lat pulldown', 'pull']]);
  assert.equal(lastOf(freeLift('CABLE FLY', 'push'), log), log[2]);
  assert.ok(isFree(log[0]));
  assert.equal(labelOf(log[0]), 'Cable fly');
});
