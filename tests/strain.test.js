import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATES, strainText } from '../src/muscles.js';
import { muscleStrain, strainOf } from '../src/strain.js';
import { workoutEvent } from '../src/workouts.js';

const now = new Date('2026-12-28T18:00:00Z');
const at = (hours) => new Date(now - hours * 36e5).toISOString();
const curls = (hours, sets, reps, left) => workoutEvent({ kinds: ['db_curl'], place: 'gym', at: at(hours), details: { sets, reps, weight_lb: 30, reps_in_reserve: left } });
const state = (log, muscle = 'bicepsLong', events = []) => strainOf(muscleStrain(events, log, now), muscle).state;

test('recovery times stay close to the studies they were tuned on', () => {
  // Refalo 2023, 6 sets: recovered by 24 h with 3 left; to failure, still down at 24 h and level around 48 h.
  assert.equal(state([curls(24, 6, 10, 3)]), 'ready');
  assert.equal(state([curls(24, 6, 10, 0)]), 'tired');
  assert.equal(state([curls(60, 6, 10, 0)]), 'ready');
  // Morán-Navarro 2017: 3 x 10 to failure takes longer than 24 h, and 3 x 5 with 5 left doesn't.
  assert.equal(state([curls(24, 3, 10, 0)]), 'easing');
  assert.equal(state([curls(24, 3, 5, 5)]), 'ready');
});

test('ordinary sets keep a muscle red until the next day, light rotator cuff work does not', () => {
  assert.equal(state([curls(3, 3, 10, 2)]), 'tired');
  assert.equal(state([curls(15, 3, 10, 2)]), 'easing');
  assert.equal(state([curls(19, 3, 10, 2)]), 'easing');
  assert.equal(state([curls(21, 3, 10, 2)]), 'ready');
  const m = muscleStrain([], [curls(5, 3, 10, 2)], now).bicepsLong;
  assert.ok(Math.abs(m.hours - 15) < 0.01);
  const cuff = workoutEvent({ kinds: ['cable_external_rotation'], place: 'gym', at: at(2), details: { sets: 2, reps: 15, weight_lb: 5, reps_in_reserve: 4 } });
  assert.equal(state([cuff], 'rotatorCuff'), 'ready');
});

test('an all-out row taps the legs out, an easy one does not', () => {
  const row = (test) => muscleStrain([{ test, at: at(2), inputs: {} }], [], now).quads.state;
  assert.deepEqual([row('row_500'), row('row_20min_r20')], ['tired', 'ready']);
});

test('the color fades with time and never jumps', () => {
  for (const log of [(h) => curls(h, 3, 10, 2), (h) => curls(h, 6, 10, 0)]) {
    let last = null;
    for (let h = 0; h < 21 * 24; h += 1) {
      const m = muscleStrain([], [log(h)], now).bicepsLong;
      if (last) {
        assert.ok(m.tired <= last.tired && last.tired - m.tired < 0.06, `tired at ${h}`);
        assert.ok(m.cold >= last.cold && m.cold - last.cold < 0.06, `cold at ${h}`);
      } else assert.equal(m.tired, 1);
      last = m;
    }
    assert.deepEqual([last.tired, last.cold], [0, 1]);
  }
});

test('blue is cold, and an ordinary move keeps a muscle green for most of a week', () => {
  assert.equal(state([]), 'cold');
  assert.equal(state([curls(5 * 24, 3, 10, 2)]), 'ready');
  assert.equal(state([curls(8 * 24, 3, 10, 2)]), 'cold');
});

test('more sets and more effort both mean more strain, and a day later there is less', () => {
  const f = (...a) => muscleStrain([], [curls(...a)], now).bicepsLong.fatigue;
  assert.ok(f(1, 4, 10, 2) > f(1, 3, 10, 2) && f(1, 3, 10, 0) > f(1, 3, 10, 2) && f(1, 3, 10, 2) > f(25, 3, 10, 2));
});

test('tests count with their warm-ups, and a log without numbers is marked as a guess', () => {
  const bench = { test: 'db_bench_5', at: at(2), inputs: { weight: 50, reps: 5, reps_in_reserve: 1, warmup_sets: 4 } };
  const m = muscleStrain([bench], [], now);
  assert.equal(m.chestLower.state, 'tired');
  assert.equal(m.tricepsLateral.state, 'ready');
  assert.ok(!m.chestLower.guessed && m.chestLower.fatigue > m.tricepsLateral.fatigue);
  assert.ok(muscleStrain([], [workoutEvent({ kinds: ['legs'], place: 'gym', at: at(5) })], now).quads.guessed);
});

test('every state has its words', () => {
  assert.match(strainText(strainOf(muscleStrain([], [curls(1, 6, 10, 0)], now), 'bicepsLong')), /^Tapped out\. Ready in about 2 days\.$/);
  assert.match(strainText(strainOf({}, 'abs')), /^Cold/);
  assert.deepEqual(Object.keys(STATES), ['cold', 'ready', 'easing', 'tired']);
});
