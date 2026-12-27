import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consistency, endPause, enduranceDays, formatFor, pauseLeft, phaseAt, roundsDone, setGoal, startPause, weekOf } from '../src/endurance.js';
import { workoutEvent } from '../src/workouts.js';

const at = (day) => new Date(`${day}T18:00:00`);
const intervals = (day, rounds = 6, planned = 6) => workoutEvent({ kinds: ['intervals', 'row'], place: 'gym', at: at(day), details: { rounds, planned } });
const date = (n) => { const d = at('2026-12-28'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// n full weeks at 2 a week from Monday 2026-12-28.
const weeks = (n) => Array.from({ length: n }, (_, i) => [date(i * 7), date(i * 7 + 3)]).flat();

test('weeks run Monday to Sunday, across the new year', () => {
  assert.equal(weekOf('2027-01-03'), '2026-12-28');
  assert.equal(weekOf('2026-12-28'), '2026-12-28');
});

const on = (days, n, more) => consistency(days, more, at(date(n)));

test('climbs slowly, reaches 100 after 17 weeks and stops there', () => {
  assert.equal(on(weeks(5), 34).score, 30);
  assert.equal(on(weeks(16), 111).score, 96);
  assert.equal(on(weeks(20), 139).score, 100);
});

test('no weekly routine that meets the goal is ever late', () => {
  for (const [a, b] of [[0, 1], [5, 6], [1, 3], [0, 5]]) {
    const days = Array.from({ length: 6 }, (_, i) => [date(i * 7 + a), date(i * 7 + b)]).flat();
    for (let n = b; n <= 35 + b; n++) assert.equal(on(days.filter((d) => d <= date(n)), n).state, 'good', `${a},${b} day ${n}`);
  }
});

test('one missed session costs nothing: grace, then 3 a day, and training stops it', () => {
  const days = weeks(5); // last on day 31, 6 days allowed, 4 of grace
  assert.equal(on(days, 37).state, 'good');
  const g = on(days, 38);
  assert.deepEqual([g.state, g.until, g.score], ['grace', date(41), 30]);
  assert.deepEqual([on(days, 41).state, on(days, 41).score], ['grace', 30]);
  assert.deepEqual([on(days, 42).state, on(days, 42).score], ['dropping', 30]); // today can still be saved
  assert.equal(on(days, 45).score, 21);
  const back = on([...days, date(45)], 45);
  assert.deepEqual([back.state, back.score], ['good', 24]);
  assert.equal(on(days, 90).score, 0);
});

test('a pattern of late sessions shortens the grace period, and it grows back', () => {
  const once = [...weeks(2), date(18)]; // 8 days after the last
  assert.equal(on(once, 25).until, date(26));
  const twice = [...once, date(26)];
  assert.equal(on(twice, 33).state, 'dropping');
  const mended = [...twice, ...Array.from({ length: 10 }, (_, i) => date(29 + i * 3))]; // to day 56, late ones 28+ days old
  assert.equal(on(mended, 63).until, date(66));
});

test('a pause stops the clock, a session ends it, and it runs out', () => {
  const days = weeks(5), now = at(date(36));
  const pauses = startPause([], 14, days, now);
  assert.deepEqual(pauses, [{ from: date(36), until: date(50) }]);
  assert.deepEqual([on(days, 45, { pauses }).state, on(days, 45, { pauses }).until], ['paused', date(50)]);
  assert.deepEqual([on(days, 51, { pauses }).state, on(days, 52, { pauses }).state, on(days, 56, { pauses }).state], ['good', 'grace', 'dropping']);
  assert.equal(on(days, 56, { pauses }).score, 30);
  assert.equal(pauseLeft(pauses, days, at(date(50))), 0);
  assert.deepEqual(startPause(pauses, 7, days, at(date(50))), pauses);
  assert.equal(pauseLeft(pauses, days, at(date(36 + 14 + 90))), 14);
  const early = [...days, date(39)]; // back after 3 days
  assert.equal(pauseLeft(pauses, early, at(date(50))), 11);
  assert.equal(on(early, 40, { pauses }).state, 'good');
  assert.deepEqual(endPause(pauses, at(date(38))), [{ from: date(36), until: date(38) }]);
  assert.deepEqual(endPause(pauses, now), []);
});

test('extra sessions past the goal add nothing', () => {
  const c = on([0, 1, 2, 3, 4].map(date), 4);
  assert.deepEqual([c.score, c.done], [6, 5]);
});

test('nothing before the score shipped counts, and no sessions is null', () => {
  assert.equal(on(['2026-12-10'], 0), null);
  assert.equal(on([], 0), null);
});

test('a new goal starts next Monday and leaves past weeks alone', () => {
  const days = weeks(3), goals = setGoal({}, 4, days, at(date(17)));
  assert.deepEqual(goals, { [date(21)]: 4 });
  assert.deepEqual([on(days, 20, { goals }).score, on(days, 20, { goals }).goal, on(days, 21, { goals }).goal], [18, 2, 4]);
  assert.deepEqual(setGoal({}, 3, [], at(date(17))), { [date(14)]: 3 });
});

test('a day counts once: intervals at least half done, long stamina tests, free rows and runs', () => {
  const free = (day, k) => workoutEvent({ kinds: [k], place: 'gym', at: at(day) });
  const ev = (id, day) => ({ test: id, at: at(day).toISOString() });
  assert.deepEqual(enduranceDays([ev('row_2k', date(0)), ev('trapbar_5', date(1)), ev('row_500', date(1))],
    [intervals(date(0)), intervals(date(2), 3), intervals(date(3), 2), free(date(4), 'run'), free(date(5), 'legs')]),
  [date(0), date(2), date(4)]);
});

test('the clock: hard, easy, then over with no last rest', () => {
  const f = { rounds: 2, work: 60, easy: 30 };
  assert.deepEqual(phaseAt(f, 0), { round: 1, hard: true, left: 60 });
  assert.deepEqual(phaseAt(f, 60), { round: 1, hard: false, left: 30 });
  assert.deepEqual(phaseAt(f, 149), { round: 2, hard: true, left: 1 });
  assert.equal(phaseAt(f, 150), null);
  assert.deepEqual([-3, 59, 60, 149, 150, 500].map((s) => roundsDone(f, s)), [0, 0, 1, 1, 2, 2]);
});

test('formats take turns, and a treadmill never gets 30 second rounds', () => {
  const log = [intervals(date(0))];
  assert.equal(formatFor([], 'row').work, 60);
  assert.equal(formatFor(log, 'row').work, 30);
  assert.equal(formatFor(log, 'run').work, 120);
});
