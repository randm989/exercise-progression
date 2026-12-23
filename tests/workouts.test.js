import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TESTS, testById } from '../src/catalog.js';
import { GROUPS, muscleHeat } from '../src/muscles.js';
import { prescribe } from '../src/prescribe.js';
import { KINDS, isWorkout, labelOf, trains, workoutEvent } from '../src/workouts.js';

const now = new Date('2026-12-20T18:00:00Z');
const ago = (d) => new Date(now - d * 864e5).toISOString();
const w = (d, ...kinds) => workoutEvent({ kinds, place: 'gym', at: ago(d) });
const trap = testById('trapbar_5');
const set = (d, rir = 2) => ({ test: 'trapbar_5', at: ago(d), inputs: { weight_lb: 300, reps: 5, reps_in_reserve: rir } });

test('workout events are whole, and every kind names real muscles', () => {
  const e = workoutEvent({ kinds: ['legs', 'core'], place: 'gym', note: '  easy  ', at: now });
  assert.ok(isWorkout(e));
  assert.deepEqual([labelOf(e), e.note], ['Legs, Core', 'easy']);
  for (const k of KINDS) for (const m of Object.keys(k.muscles)) assert.ok(GROUPS[m], m);
});

test('leg days soften the time-away cut on the trap bar, arm days do not', () => {
  assert.equal(prescribe(trap, [set(50)], now, null, []).weight, 270);
  assert.equal(prescribe(trap, [set(50)], now, null, [w(40, 'push'), w(20, 'push')]).weight, 270);
  const kept = prescribe(trap, [set(50)], now, null, [w(35, 'legs'), w(18, 'legs')]);
  assert.equal(kept.weight, 300); // held, not raised: only a set of the test earns that
  assert.match(kept.why, /no increase/);
});

test('one workout after months off does not undo the months', () => {
  const rx = prescribe(trap, [set(100)], now, null, [w(2, 'legs')]);
  assert.equal(rx.weight, 255);
  assert.match(rx.why, /98 days without training this/);
});

test('workouts light their muscles and never push past full', () => {
  const heat = muscleHeat(TESTS, [], [w(0, 'legs'), w(1, 'legs')], +now);
  assert.equal(heat.quads, 1);
  assert.equal(heat.chest, undefined);
  assert.ok(trains(w(0, 'pull'), testById('pullups_strict')) && !trains(w(0, 'other'), trap));
});
