import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TESTS } from '../src/catalog.js';
import { pickNext, localDay } from '../src/rotation.js';

const DAY = 864e5;
const now = new Date('2026-12-05T18:00:00');
const base = { place: 'gym', tests: TESTS, settings: { places: {}, pins: {}, skips: {} }, now };
const ev = (test, axis, daysAgo) => ({ test, axis, at: new Date(+now - daysAgo * DAY).toISOString() });

test('with no history, the first catalog test for the place is due', () => {
  assert.equal(pickNext({ ...base, axis: 'strength', events: [] }).test.id, 'pullups_strict');
  assert.equal(pickNext({ ...base, axis: 'stamina', events: [] }).test.id, 'row_500');
});

test('a never-run test beats one already done', () => {
  const r = pickNext({ ...base, axis: 'strength', events: [ev('pullups_strict', 'strength', 20)] });
  assert.equal(r.test.id, 'trapbar_5');
  assert.equal(r.status, 'due');
});

test('the most overdue test wins', () => {
  const events = [
    ev('pullups_strict', 'strength', 30), // due 16 days ago
    ev('trapbar_5', 'strength', 25), // due 4 days ago
    ev('dead_hang', 'strength', 20), // due 6 days ago
  ];
  assert.equal(pickNext({ ...base, axis: 'strength', events }).test.id, 'pullups_strict');
});

test('the axis rests for 2 days after any test in it', () => {
  const r = pickNext({ ...base, axis: 'stamina', events: [ev('row_2k', 'stamina', 1)] });
  assert.equal(r.status, 'recovering');
  assert.notEqual(r.test.id, 'row_2k');
  // The other axis is unaffected.
  assert.equal(pickNext({ ...base, axis: 'strength', events: [ev('row_2k', 'stamina', 1)] }).status, 'due');
});

test('when nothing is due, the soonest test is shown as early', () => {
  const events = ['row_500', 'row_2k', 'row_5k', 'row_30min'].map((t) => ev(t, 'stamina', 5));
  const r = pickNext({ ...base, axis: 'stamina', events });
  assert.equal(r.status, 'early');
  assert.equal(r.test.id, 'row_500'); // 14-day gap is the shortest
});

test('place filters tests, and settings can move a test', () => {
  assert.equal(pickNext({ ...base, place: 'home', axis: 'strength', events: [] }).status, 'none');
  const settings = { ...base.settings, places: { dead_hang: ['home', 'gym'] } };
  assert.equal(pickNext({ ...base, settings, place: 'home', axis: 'strength', events: [] }).test.id, 'dead_hang');
});

test('grip is off until turned on', () => {
  const events = ['pullups_strict', 'trapbar_5', 'dead_hang'].map((t) => ev(t, 'strength', 3));
  assert.notEqual(pickNext({ ...base, axis: 'strength', events }).test.id, 'grip_dyno');
});

test('a pin wins over the rotation and over rest days', () => {
  const settings = { ...base.settings, pins: { strength: 'dead_hang' } };
  const r = pickNext({ ...base, settings, axis: 'strength', events: [ev('dead_hang', 'strength', 0)] });
  assert.equal(r.status, 'pinned');
  assert.equal(r.test.id, 'dead_hang');
});

test('a test skipped today is left out', () => {
  const settings = { ...base.settings, skips: { pullups_strict: localDay(now) } };
  assert.equal(pickNext({ ...base, settings, axis: 'strength', events: [] }).test.id, 'trapbar_5');
});
