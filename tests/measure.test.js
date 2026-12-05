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
  const a = [{ id: '1', schema: 's' }];
  const r = mergeEvents(a, [{ id: '1', schema: 's' }, { id: '2', schema: 's' }, { foo: 1 }, null]);
  assert.equal(r.added, 1);
  assert.equal(r.events.length, 2);
});
