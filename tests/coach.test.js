import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TESTS, testById } from '../src/catalog.js';
import { doubtful, firstSplit, platesPerSide, splitOf, targetLine, warmups } from '../src/coach.js';

const ev = (id, value, day = 1, extra = {}) => ({ test: id, value, at: `2026-12-${String(day).padStart(2, '0')}T18:00:00Z`, ...extra });
const T = testById;

test('every row has what a pace needs', () => {
  for (const t of TESTS.filter((x) => x.system === 'row')) assert.ok(t.meters || t.seconds, t.id);
});

test('splits for distance and timed rows', () => {
  assert.equal(splitOf(T('row_2k'), 480), 120);
  assert.equal(splitOf(T('row_30min'), 7500), 120);
  assert.equal(splitOf(T('dead_hang'), 60), null);
});

test('target line: last, best, and the pace that matches the best', () => {
  const h = [ev('row_2k', 465.2, 1), ev('row_2k', 470, 9)];
  assert.equal(targetLine(T('row_2k'), h), 'Last 7:50.0, best 7:45.2, which is 1:56.3 per 500m');
  assert.equal(targetLine(T('pullups_strict'), [ev('pullups_strict', 9)]), 'Best 9 reps');
  assert.equal(targetLine(T('cooper_12min'), [ev('cooper_12min', 1.5)]), 'Best 1.5 mi, which is 7.5 mph');
  assert.equal(targetLine(T('pullups_strict'), []), '');
});

test('a first row gets a starting pace from the closest long all-out row, never from sprints or the rate-20 piece', () => {
  const first = (id, events) => firstSplit(T(id), TESTS, events);
  assert.equal(first('row_1k', [ev('row_2k', 480)]).split, 115);
  assert.equal(first('row_5k', [ev('row_2k', 480), ev('row_1k', 230)]).from, T('row_2k').name);
  assert.equal(first('row_500', [ev('row_2k', 480)]), null);
  assert.equal(first('row_2k', [ev('row_500', 100), ev('row_20min_r20', 4800)]), null);
  assert.equal(first('row_20min_r20', [ev('row_2k', 480)]), null);
});

test('warm-ups climb to the working weight without repeating or reaching it', () => {
  const by = (step, min) => (x) => Math.max(min, Math.round(x / step) * step);
  assert.deepEqual(warmups(280, by(5, 45)), [{ weight: 140, reps: 5 }, { weight: 195, reps: 3 }, { weight: 240, reps: 2 }]);
  assert.deepEqual(warmups(50, by(5, 45)), [{ weight: 45, reps: 5 }]);
  assert.deepEqual(warmups(45, by(5, 45)), []);
});

test('plates per side', () => {
  assert.deepEqual(platesPerSide(275, 45), [45, 45, 25]);
  assert.deepEqual(platesPerSide(280, 60), [45, 45, 10, 10]);
  assert.deepEqual(platesPerSide(45, 45), []);
  assert.equal(platesPerSide(45, 60), null);
});

test('typos get a second look, ordinary results do not', () => {
  assert.match(doubtful(T('row_2k'), 48, []), /per 500m/);
  assert.match(doubtful(T('row_2k'), 765.2, [ev('row_2k', 465.2)]), /7:45\.2/);
  assert.equal(doubtful(T('row_2k'), 455, [ev('row_2k', 465.2)]), '');
  assert.equal(doubtful(T('pullups_strict'), 4, [ev('pullups_strict', 2)]), '');
  assert.match(doubtful(T('pullups_strict'), 90, [ev('pullups_strict', 9)]), /9 reps/);
  assert.match(doubtful(T('trapbar_5'), 34, [ev('trapbar_5', 340)]), /340 lb/);
});
