import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TESTS } from '../src/catalog.js';
import { buildSession, localDay } from '../src/rotation.js';

const DAY = 864e5;
const now = new Date('2026-12-05T18:00:00');
const base = { place: 'gym', tests: TESTS, settings: { places: {}, pins: {}, skips: {} }, now };
const ev = (id, daysAgo) => ({ test: id, axis: TESTS.find((t) => t.id === id).axis, at: new Date(+now - daysAgo * DAY).toISOString() });
const ids = (s) => s.tests.map((p) => p.test.id);
const byId = (id) => TESTS.find((t) => t.id === id);

test('catalog: every test has the fields the rotation needs', () => {
  for (const t of TESTS) {
    assert.ok(['strength', 'stamina'].includes(t.axis), t.id);
    assert.ok(['hard', 'moderate'].includes(t.effort), t.id);
    assert.ok(t.system && t.minGapDays > 0 && t.how, t.id);
  }
});

test('a fresh session has 3 tests, both axes, at most one hard, no shared system', () => {
  const s = buildSession({ ...base, events: [] });
  assert.equal(s.tests.length, 3);
  const axes = new Set(s.tests.map((p) => p.test.axis));
  assert.deepEqual([...axes].sort(), ['stamina', 'strength']);
  assert.ok(s.tests.filter((p) => p.test.effort === 'hard').length <= 1);
  assert.equal(new Set(s.tests.map((p) => p.test.system)).size, 3);
  assert.equal(s.resting, false);
});

test('session size 2 is honoured', () => {
  const s = buildSession({ ...base, settings: { ...base.settings, sessionSize: 2 }, events: [] });
  assert.equal(s.tests.length, 2);
});

test('rotation moves on: tests done last session give way to others', () => {
  const first = buildSession({ ...base, now: new Date(+now - 3 * DAY), events: [] });
  const events = first.tests.map((p) => ({ test: p.test.id, axis: p.test.axis, at: new Date(+now - 3 * DAY).toISOString() }));
  const next = buildSession({ ...base, events });
  for (const id of ids(first)) assert.ok(!ids(next).includes(id), `${id} came back too soon`);
});

test('over a few weeks of sessions every 2 to 3 days, most of the catalog gets used', () => {
  const events = [];
  const seen = new Set();
  for (let day = 0; day < 42; day += 2 + (day % 3 === 0 ? 1 : 0)) {
    const when = new Date(+now + day * DAY);
    for (const place of ['gym']) {
      const s = buildSession({ ...base, place, now: when, events });
      for (const p of s.tests) {
        events.push({ test: p.test.id, axis: p.test.axis, at: when.toISOString() });
        seen.add(p.test.id);
      }
    }
  }
  const gymTests = TESTS.filter((t) => t.places.includes('gym'));
  assert.ok(seen.size >= gymTests.length - 1, `only used ${seen.size} of ${gymTests.length}`);
});

test('tests logged today stay in the session as done', () => {
  const s = buildSession({ ...base, events: [ev('row_2k', 0)] });
  assert.equal(s.tests[0].test.id, 'row_2k');
  assert.equal(s.tests[0].status, 'done');
  // 2k is hard, so nothing else hard joins it.
  assert.equal(s.tests.filter((p) => p.test.effort === 'hard').length, 1);
});

test('sessions are spaced: the day after a session is a rest day', () => {
  const s = buildSession({ ...base, events: [ev('pullups_strict', 1)] });
  assert.equal(s.resting, true);
  assert.equal(localDay(s.nextSessionAt), localDay(new Date(+now + DAY)));
  assert.equal(buildSession({ ...base, events: [ev('pullups_strict', 2)] }).resting, false);
  const gap3 = { ...base.settings, sessionGapDays: 3 };
  assert.equal(buildSession({ ...base, settings: gap3, events: [ev('pullups_strict', 2)] }).resting, true);
});

test('home only offers rower tests unless settings move others', () => {
  const s = buildSession({ ...base, place: 'home', events: [] });
  assert.ok(s.tests.every((p) => p.test.system === 'row'));
  assert.equal(s.tests.length, 1); // one row per session
  const settings = { ...base.settings, places: { dead_hang: ['home', 'gym'] } };
  assert.ok(ids(buildSession({ ...base, place: 'home', settings, events: [] })).includes('dead_hang'));
});

test('grip dynamometer is off until turned on', () => {
  for (let d = 0; d < 30; d += 2) {
    assert.ok(!ids(buildSession({ ...base, events: [] })).includes('grip_dyno'));
  }
});

test('a pin is always in the session', () => {
  const settings = { ...base.settings, pins: { stamina: 'row_30min' } };
  const s = buildSession({ ...base, settings, events: [ev('row_30min', 3)] });
  assert.ok(ids(s).includes('row_30min'));
  assert.equal(s.tests.find((p) => p.test.id === 'row_30min').status, 'pinned');
});

test('a test skipped today is left out', () => {
  const first = ids(buildSession({ ...base, events: [] }))[0];
  const settings = { ...base.settings, skips: { [first]: localDay(now) } };
  assert.ok(!ids(buildSession({ ...base, settings, events: [] })).includes(first));
});

test('hard tests are flagged as such', () => {
  for (const id of ['row_2k', 'row_500', 'trapbar_5', 'cooper_12min']) assert.equal(byId(id).effort, 'hard');
});
