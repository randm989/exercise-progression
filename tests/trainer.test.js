import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOVES, TESTS, testById } from '../src/catalog.js';
import { ran } from '../src/endurance.js';
import { extraFor, checklist, daysLeft, liftingDays, mergeDays, mergeStars, muscleDays, reasonFor, strengthScore, toldStars, weakDay, weekLine } from '../src/trainer.js';
import { GROUPS, WHOLE } from '../src/muscles.js';
import { lightFor, movesFor } from '../src/moves.js';
import { localDay, planSchedule } from '../src/rotation.js';
import { statusEvent } from '../src/shared.js';
import { workoutEvent } from '../src/workouts.js';

const MON = new Date('2026-12-28T18:00:00');
const at = (n) => { const d = new Date(MON); d.setDate(d.getDate() + n); return d; };
const day = (n) => localDay(at(n));
const did = (id, n, more = {}) => workoutEvent({ kinds: [id], place: 'onelife', at: at(n), details: { sets: 3, reps: 10, weight_lb: 50, reps_in_reserve: 2, ...more } });
// `per` lifting days in each of n weeks, from Monday 2026-12-28.
const weeks = (n, per) => Array.from({ length: n }, (_, w) => Array.from({ length: per }, (_, i) => day(w * 7 + i))).flat();
const score = (days, n, pauses) => strengthScore(days, { pauses }, at(n)).score;

test('3 a week climbs, 4 climbs faster, 2 holds, 1 slips and none drops fast', () => {
  assert.deepEqual([3, 4, 2].map((per) => score(weeks(5, per), 34)), [30, 40, 0]);
  const base = weeks(10, 3); // 60 by day 69
  assert.equal(score(base, 69), 60);
  const then = (per, n) => score([...base, ...weeks(n, per).map((d) => localDay(new Date(+new Date(`${d}T12:00:00`) + 70 * 864e5)))], 70 + n * 7);
  assert.deepEqual([then(2, 4), then(1, 4), then(0, 4)], [60, 48, 12]);
  assert.equal(score(weeks(30, 4), 209), 100);
});

test('a week costs nothing until it is over, and a pause takes its share off', () => {
  const base = weeks(5, 3); // 30
  assert.deepEqual([score(base, 41), score(base, 42)], [30, 18]);
  assert.equal(score(base, 42, [{ from: day(35), until: day(42) }]), 30);
  assert.equal(score(base, 42, ran([{ from: day(35), until: day(38) }], base)), 23);
  assert.equal(strengthScore([], {}, at(0)), null);
});

test('a lifting day is two exercises or three sets, not one light extra, a hang or a row', () => {
  assert.deepEqual(liftingDays([], [did('db_curl', 0), did('cable_external_rotation', 1), did('db_curl', 2, { sets: 1 }), did('db_curl', 3, { sets: 1 }), did('cable_crunch', 3, { sets: 1 })]), [day(0), day(3)]);
  const e = (id, n, value = 40) => ({ test: id, at: at(n).toISOString(), value, inputs: {} });
  assert.deepEqual(liftingDays([e('dead_hang', 0), e('row_2k', 1), e('dead_hang', 2), e('pullups_strict', 2)], [workoutEvent({ kinds: ['intervals', 'bike'], place: 'onelife', at: at(4) })]), [day(2)]);
});

test('muscles count once a day, and heads that stand the same share a line', () => {
  const days = muscleDays([], [did('db_curl', 0), did('db_curl', 0), did('incline_curl', 2)], day(0), day(6));
  assert.deepEqual([days.bicepsLong, days.bicepsShort, days.lats], [2, 2, undefined]);
  const names = checklist(days, GROUPS, WHOLE).map((x) => x.name);
  assert.ok(names.includes(WHOLE.biceps) && !names.includes(GROUPS.bicepsLong) && names.includes(GROUPS.lats));
  assert.ok(checklist({ tricepsLong: 1 }, GROUPS, WHOLE).some((x) => x.name === GROUPS.tricepsLong && x.days === 1));
});

test('days off move the tests, cardio days get stamina tests only', () => {
  const plan = (days) => planSchedule({ tests: TESTS, events: [], settings: { days, testToday: null }, now: at(1), workouts: [did('db_curl', 0)] });
  const second = localDay(plan({})[1].date);
  assert.ok(!plan({ [second]: { plan: 'off' } }).slice(1).some((d) => localDay(d.date) === second));
  const cardio = plan({ [second]: { plan: 'cardio' } }).find((d) => localDay(d.date) === second);
  assert.ok(cardio.tests.length && cardio.tests.every((p) => p.test.axis === 'stamina'));
});

test('the latest word on a day wins, and days gone by are dropped', () => {
  const told = (d, plan, when) => ({ type: 'exercise.day', day: day(d), plan, at: at(when).toISOString() });
  const days = mergeDays({ [day(1)]: { plan: 'off', at: at(-1).toISOString() }, [day(-1)]: { plan: 'off', at: at(-3).toISOString() } }, [told(1, 'lift', -2), told(2, 'off', -1), told(2, 'cardio', 0), told(3, 'nonsense', 0), null], at(0));
  assert.deepEqual(Object.fromEntries(Object.entries(days).map(([d, x]) => [d, x.plan])), { [day(1)]: 'off', [day(2)]: 'cardio' });
  assert.deepEqual([daysLeft({}, at(0)), daysLeft({ days }, at(0)), daysLeft({}, at(6))], [6, 4, 0]);
});

test('today asks for a little more only when the days left can not reach the target', () => {
  assert.deepEqual([extraFor(0, 6), extraFor(1, 0), extraFor(2, 0), extraFor(0, 1), extraFor(4, 0)], [0, 1, 0, 1, 0]);
  assert.match(weekLine(2, 3), /^Third lifting day this week, the one that raises your score\.$/);
  assert.match(weekLine(1, 0), /holds your score.*last day/);
  assert.match(reasonFor([{ name: 'Lats', days: 0 }, { name: 'Glutes', days: 1 }], { starred: true }), /^Nothing for your lats in the last 7 days\. One of your favorites\.$/);
});

test('what tomorrow needs waits, and what fell behind comes first', () => {
  const pick = (ids, log, soon) => movesFor({ moves: MOVES.filter((m) => ids.includes(m.id)), workouts: log, settings: {}, place: 'onelife', tests: [], soon, now: at(6) }).map((m) => m.id);
  assert.deepEqual(pick(['db_curl', 'cable_crunch'], [], ['bicepsLong']), ['cable_crunch', 'db_curl']);
  assert.deepEqual(pick(['db_curl', 'cable_crunch'], [did('db_curl', 1, { sets: 5 }), did('db_curl', 3, { sets: 2 }), did('cable_crunch', 3, { sets: 7 })], []), ['cable_crunch', 'db_curl']);
});

test('a weak day takes two lifts well below usual, and more than half of them', () => {
  const before = ['db_curl', 'leg_press', 'cable_crunch', 'db_shrug'].map((id) => did(id, 0));
  const low = (id) => did(id, 7, { reps: 6 }), same = (id) => did(id, 7);
  assert.equal(weakDay([], [...before, low('db_curl')], at(7)), null);
  assert.deepEqual(weakDay([], [...before, low('db_curl'), low('leg_press')], at(7)).low.length, 2);
  assert.equal(weakDay([], [...before, low('db_curl'), low('leg_press'), same('cable_crunch'), same('db_shrug')], at(7)), null);
  assert.equal(weakDay([], [...before, did('db_curl', 7, { reps: 5, reps_in_reserve: 4 }), low('leg_press')], at(7)), null); // stopped early on purpose
  assert.equal(weakDay([], [...before, did('db_curl', 7, { reps: 9 }), did('leg_press', 7, { reps: 9 })], at(7)), null); // a rep off is nothing
});

test('the status for the trainer goes out only when it changed', () => {
  const kept = new Map(), storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  const e = statusEvent({ favorites: ['plank'] }, at(0), storage);
  assert.deepEqual([e.type, e.favorites], ['exercise.status', ['plank']]);
  assert.equal(statusEvent({ favorites: ['plank'] }, at(1), storage), null);
  assert.ok(statusEvent({ favorites: [] }, at(1), storage));
});

test('3 days a week for 6 weeks reaches most muscles twice a week and every one weekly on average', () => {
  const days = {};
  let log = [], hit = 0, all = 0;
  for (let w = 0; w < 6; w++) {
    for (const d of [0, 2, 4]) {
      const now = at(w * 7 + d);
      const all = { moves: MOVES, workouts: log, settings: {}, place: 'onelife', now }, picks = movesFor({ ...all, tests: [], count: 6 });
      log = [...log, ...[...picks, ...lightFor({ ...all, picks, between: 2 })].map((m) => did(m.id, w * 7 + d))];
    }
    if (w) for (const g of Object.keys(GROUPS)) if (g !== 'rotatorCuff') {
      const n = muscleDays([], log, day(w * 7), day(w * 7 + 6))[g] ?? 0;
      all++; hit += n >= 2; days[g] = (days[g] ?? 0) + n;
    }
  }
  assert.ok(hit / all > 0.5, `${hit} of ${all}`);
  for (const [g, n] of Object.entries(days)) assert.ok(n >= 5, `${g} ${n} days in 5 weeks`);
});

test('a star set through the Mac arrives, and his own later tap wins', () => {
  const told = toldStars([{ type: 'exercise.star', move: 'zercher_deadlift', on: true, at: at(1).toISOString() }, { type: 'exercise.star', move: 'nope', on: true, at: at(1).toISOString() }, null]);
  assert.equal(told.length, 1);
  assert.equal(mergeStars({}, told).zercher_deadlift.on, true);
  assert.equal(mergeStars({ zercher_deadlift: { on: false, at: at(2).toISOString() } }, told).zercher_deadlift.on, false);
});

test('heavy pulls stay 4 days apart, from the trap bar test too, and leave room for the reverse hyper', () => {
  const settings = { stars: { zercher_deadlift: { on: true, at: at(0).toISOString() } } };
  const hinge = MOVES.filter((m) => m.system === 'hinge');
  const go = (events, workouts, more = {}) => movesFor({ moves: hinge, workouts, events, settings, place: 'onelife', tests: [], now: at(10), ...more }).map((m) => m.id)[0];
  const trap = (n) => [{ test: 'trapbar_5', at: at(n).toISOString(), value: 300, inputs: { weight_lb: 240, reps: 5, reps_in_reserve: 2 } }];
  assert.equal(go([], []), 'zercher_deadlift');
  assert.notEqual(go(trap(7), []), 'zercher_deadlift');
  assert.equal(go(trap(6), []), 'zercher_deadlift');
  assert.notEqual(go([], [did('bb_deadlift', 7)]), 'zercher_deadlift');
  assert.notEqual(go([], [], { heavySoon: true }), 'zercher_deadlift');
  let log = [];
  for (let d = 0; d < 42; d += 2) log = [...log, ...movesFor({ moves: MOVES, workouts: log, settings, place: 'onelife', tests: [], count: 6, now: at(d) }).map((m) => did(m.id, d))];
  const n = (id) => log.filter((w) => w.kinds[0] === id).length;
  assert.ok(n('zercher_deadlift') >= 3 && n('reverse_hyper') >= 1, `${n('zercher_deadlift')} ${n('reverse_hyper')}`);
});
