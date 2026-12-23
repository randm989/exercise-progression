import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haptic, hasNative, remindersFor } from '../src/native.js';

const now = new Date('2026-12-23T12:00:00');
const day = (d) => new Date(2026, 11, d);
const low = { test: { name: 'Dead hang', effort: 'low' }, status: 'due' };
const max = { test: { name: '2k row', effort: 'max' }, status: 'due' };

test('reminders: test mornings, 2 days ahead of an all-out test, none in the past or for done tests', () => {
  const plan = [
    { date: day(23), tests: [low] }, // 8 AM is gone
    { date: day(26), tests: [low, max] },
    { date: day(28), tests: [{ ...low, status: 'done' }] },
    { date: new Date(2027, 0, 20), tests: [low] },
  ];
  assert.deepEqual(remindersFor(plan, now), [
    { id: 'rest-2026-12-26', title: '2k row in 2 days', body: 'All-out test. No hard training until then.', day: '2026-12-24', hour: 8 },
    { id: 'test-2026-12-26', title: 'Test day', body: 'Dead hang · 2k row', day: '2026-12-26', hour: 8 },
  ]);
});

test('in a browser the bridge does nothing', async () => {
  assert.equal(hasNative(), false);
  assert.equal(await haptic('success'), null);
});
