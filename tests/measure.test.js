import { test } from 'node:test';
import assert from 'node:assert/strict';
import { e1rm, parseTime, formatTime, isBetter } from '../src/measure.js';
import { mergeEvents } from '../src/store.js';

test('e1RM counts reps left in the tank', () => {
  assert.equal(e1rm(300, 5, 1), 360);
  assert.ok(Math.abs(e1rm(300, 5, 2) - 370) < 1e-9);
});

test('times parse and format', () => {
  assert.equal(parseTime('7:05.3'), 425.3);
  assert.equal(parseTime('95.4'), 95.4);
  assert.ok(Number.isNaN(parseTime('7:x')));
  assert.equal(formatTime(425.3), '7:05.3');
  assert.equal(formatTime(59.96), '1:00.0');
});

test('faster rows are better, more reps are better', () => {
  assert.ok(isBetter({ lowerIsBetter: true }, 420, 425));
  assert.ok(isBetter({}, 12, 10));
});

test('import merges by id and ignores junk', () => {
  const ok = (id) => ({ id, schema: 's', type: 'exercise.benchmark', test: 'dead_hang', at: '2026-12-05T18:00:00Z', value: 40 });
  const r = mergeEvents([ok('1')], [ok('1'), ok('2'), ok('2'), { foo: 1 }, null], new Set());
  assert.deepEqual(r.events.map((e) => e.id), ['1', '2']);
  // Another app's event, a damaged one, and one deleted on this phone all stay out.
  const bad = [{ ...ok('3'), type: 'drive.arrived' }, { ...ok('4'), at: 'soon' }, { ...ok('5'), value: null }, ok('6')];
  assert.equal(mergeEvents([], bad, new Set(['6'])).added, 0);
});
