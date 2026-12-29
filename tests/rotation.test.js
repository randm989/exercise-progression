import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TESTS } from '../src/catalog.js';
import { planSchedule, localDay, gapDays, knowGyms, restUntil } from '../src/rotation.js';

const DAY = 864e5;
const now = new Date('2026-12-05T18:00:00');
const base = { tests: TESTS, settings: { places: {}, pins: {}, skips: {} }, now };
const byId = (id) => TESTS.find((t) => t.id === id);
const ev = (id, daysAgo) => ({ test: id, axis: byId(id).axis, at: new Date(+now - daysAgo * DAY).toISOString() });
const ids = (day) => day.tests.map((p) => p.test.id);
const dayIndex = (d) => Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / DAY);

// Play the plan forward: do every planned test on its day, re-plan, repeat.
function simulate(days, settings = base.settings) {
  const events = [];
  for (let d = 0; d < days; d++) {
    const when = new Date(+now + d * DAY);
    const plan = planSchedule({ ...base, settings, now: when, events });
    for (const p of plan[0].tests) if (p.status !== 'done') events.push({ test: p.test.id, axis: p.test.axis, at: when.toISOString() });
  }
  return events;
}

test('catalog: every test has effort, system, gap and instructions', () => {
  for (const t of TESTS) {
    assert.ok(['max', 'low'].includes(t.effort), t.id);
    assert.ok(t.system && t.minGapDays > 0 && t.how, t.id);
  }
});

test('first day: 3 tests, one exhausting at most, no shared system, low-fatigue first', () => {
  const [today] = planSchedule({ ...base, events: [] });
  assert.equal(today.tests.length, 3);
  assert.ok(today.tests.filter((p) => p.test.effort === 'max').length <= 1);
  assert.equal(new Set(today.tests.map((p) => p.test.system)).size, 3);
  const efforts = today.tests.map((p) => p.test.effort);
  assert.deepEqual(efforts, [...efforts].sort((a, b) => (a === 'max') - (b === 'max')));
});

test('the plan shows dated test days ahead', () => {
  const plan = planSchedule({ ...base, events: [] });
  assert.ok(plan.length >= 5);
  for (let i = 2; i < plan.length; i++) assert.ok(dayIndex(plan[i].date) - dayIndex(plan[i - 1].date) >= 2);
});

test('over 12 weeks: exhausting tests are 48h+ apart, each repeats no sooner than its gap', () => {
  const events = simulate(84);
  const maxDays = events.filter((e) => byId(e.test).effort === 'max').map((e) => dayIndex(e.at));
  for (let i = 1; i < maxDays.length; i++) assert.ok(maxDays[i] - maxDays[i - 1] >= 2, `max tests on days ${maxDays[i - 1]} and ${maxDays[i]}`);
  const seen = new Map();
  for (const e of events) {
    const d = dayIndex(e.at);
    if (seen.has(e.test)) assert.ok(d - seen.get(e.test) >= gapDays(byId(e.test), base.settings), `${e.test} repeated after ${d - seen.get(e.test)} days`);
    seen.set(e.test, d);
  }
  // Everything that's switched on gets run.
  const on = TESTS.filter((t) => t.places.length);
  assert.equal(new Set(events.map((e) => e.test)).size, on.length);
});

test('low-fatigue tests come round about weekly, exhausting ones about every 5 weeks', () => {
  const events = simulate(84);
  const count = (id) => events.filter((e) => e.test === id).length;
  assert.ok(count('dead_hang') >= 8, `dead hang ran ${count('dead_hang')} times`);
  assert.ok(count('row_2k') <= 3, `2k ran ${count('row_2k')} times`);
});

test('maxGapWeeks setting stretches exhausting tests', () => {
  const settings = { ...base.settings, maxGapWeeks: 6 };
  const events = simulate(84, settings);
  const days = events.filter((e) => e.test === 'row_2k').map((e) => dayIndex(e.at));
  for (let i = 1; i < days.length; i++) assert.ok(days[i] - days[i - 1] >= 42);
});

test('the day after a test day is a rest day, but the plan still shows the next one', () => {
  const plan = planSchedule({ ...base, events: [ev('dead_hang', 1), ev('trapbar_5', 1)] });
  assert.equal(plan[0].tests.length, 0);
  assert.equal(dayIndex(plan[1].date), 1);
});

test('no exhausting test within 2 days after one', () => {
  const plan = planSchedule({ ...base, settings: { ...base.settings, testDayGapDays: 1 }, events: [ev('row_2k', 1)] });
  for (const d of plan) {
    if (dayIndex(d.date) < 1) assert.ok(d.tests.every((p) => p.test.effort !== 'max'));
  }
});

test('tests logged today stay, marked done, and the rest of the day fills around them', () => {
  const [today] = planSchedule({ ...base, events: [ev('row_2k', 0)] });
  assert.equal(today.tests.find((p) => p.test.id === 'row_2k').status, 'done');
  assert.equal(today.tests.filter((p) => p.test.effort === 'max').length, 1);
  assert.ok(!today.tests.some((p) => p.test.id !== 'row_2k' && p.test.system === 'row'));
});

test('a pin joins today, a skip moves a test on', () => {
  const pinned = planSchedule({ ...base, settings: { ...base.settings, pins: { stamina: 'row_30min' } }, events: [ev('row_30min', 3)] });
  assert.equal(pinned[0].tests.find((p) => p.test.id === 'row_30min')?.status, 'pinned');
  const first = ids(planSchedule({ ...base, events: [] })[0])[0];
  const skipped = planSchedule({ ...base, settings: { ...base.settings, skips: { [first]: localDay(now) } }, events: [] });
  assert.ok(!ids(skipped[0]).includes(first));
  assert.ok(skipped.slice(1).some((d) => ids(d).includes(first)));
});

test('tests switched off everywhere never appear', () => {
  for (const d of planSchedule({ ...base, events: [] })) assert.ok(!ids(d).includes('grip_dyno'));
});

test('exhausting tests on the same system are a week apart', () => {
  const events = simulate(84);
  const last = new Map();
  for (const e of events) {
    const t = byId(e.test);
    if (t.effort !== 'max') continue;
    const d = dayIndex(e.at);
    if (last.has(t.system)) assert.ok(d - last.get(t.system) >= 7, `${t.system} max tests ${d - last.get(t.system)} days apart`);
    last.set(t.system, d);
  }
});

const today = localDay(now);
const plan0 = (settings, events = []) => planSchedule({ ...base, settings: { ...base.settings, ...settings }, events })[0];

test('skipping a test shortens the day instead of pulling in another', () => {
  const before = ids(plan0({}));
  const after = ids(plan0({ skips: { [before[0]]: today } }));
  assert.deepEqual(after, before.slice(1));
  assert.equal(plan0({ skips: Object.fromEntries(before.map((id) => [id, today])) }).tests.length, 0);
});

test('a swap replaces its test, and still does after it is logged', () => {
  const before = ids(plan0({}));
  const picks = { dead_hang: { day: today, for: before[0] } };
  assert.deepEqual(ids(plan0({ picks })).sort(), ['dead_hang', ...before.slice(1)].sort());
  assert.deepEqual(ids(plan0({ picks }, [ev('dead_hang', 0)])).sort(), ['dead_hang', ...before.slice(1)].sort());
  assert.ok(!ids(plan0({ picks: { dead_hang: { day: '2026-12-04', for: before[0] } } })).includes('dead_hang'));
});

test('an extra on a rest day leaves the test days where they were, but an all-out one still needs rest after it', () => {
  const events = [ev('dead_hang', 1), ev('trapbar_5', 1)];
  const extra = { ...ev('row_2k', 0), inputs: { extra: true } };
  const [day, next] = planSchedule({ ...base, events: [...events, extra] });
  assert.deepEqual(ids(day), ['row_2k']);
  assert.equal(dayIndex(next.date), 1);
  assert.ok(next.tests.every((p) => p.test.effort !== 'max'));
  assert.deepEqual(ids(plan0({ picks: { row_2k: { day: today, for: null } } }, events)), ['row_2k']);
});

test('restUntil: 2 days after any all-out test, a week on the same system, never for low-fatigue ones', () => {
  const at = (id, events) => { const d = restUntil(byId(id), { tests: TESTS, events, now }); return d && dayIndex(d); };
  assert.equal(at('pullups_strict', [ev('row_2k', 1)]), 1);
  assert.equal(at('row_1k', [ev('row_2k', 1)]), 6);
  assert.equal(at('pullups_strict', [ev('row_2k', 2)]), null);
  assert.equal(at('dead_hang', [ev('row_2k', 0)]), null);
});

test('a test is only called overdue a week past due', () => {
  const only = [byId('dead_hang')];
  const status = (daysAgo) => planSchedule({ ...base, tests: only, events: [ev('dead_hang', daysAgo)] })[0].tests[0].status;
  assert.equal(status(9), 'due');
  assert.equal(status(14), 'overdue');
});

test('today holds what the place allows, and names what is due elsewhere', () => {
  const at = (place) => planSchedule({ ...base, events: [], place })[0];
  assert.ok(at('home').tests.length > 0);
  assert.ok(at('home').tests.every((p) => p.test.places.includes('home')));
  assert.ok(at('home').elsewhere.length > 0);
  assert.ok(at('home').elsewhere.every((p) => !p.test.places.includes('home')));
  assert.deepEqual(ids(at('onelife')), ids(planSchedule({ ...base, events: [] })[0]));
});

test('a day with nothing for this place does not count as a test day', () => {
  const rows = TESTS.filter((t) => t.system === 'row').map((t) => ev(t.id, 3));
  const [day, next] = planSchedule({ ...base, events: rows, place: 'home' });
  assert.equal(day.tests.length, 0);
  assert.equal(dayIndex(next.date), 1);
});

test('no all-out test on the first day back after 3 weeks away, unless a workout filled the gap', () => {
  const day = (workouts) => planSchedule({ ...base, events: [ev('dead_hang', 30)], workouts })[0];
  assert.ok(day([]).returning);
  assert.ok(day([]).tests.length === 3 && day([]).tests.every((p) => p.test.effort !== 'max'));
  assert.ok(day([{ at: new Date(+now - 5 * DAY).toISOString() }]).tests.some((p) => p.test.effort === 'max'));
});

test('testToday turns a rest day into a test day, for that day only', () => {
  const events = [ev('dead_hang', 1), ev('trapbar_5', 1)];
  assert.equal(plan0({ testToday: today }, events).tests.length, 3);
  assert.equal(plan0({ testToday: '2026-12-04' }, events).tests.length, 0);
});

test('a lone test does not make the next day a rest day, unless one a day is the setting', () => {
  const events = [ev('row_2k', 1)];
  const day = plan0({}, events);
  assert.equal(day.tests.length, 3);
  assert.ok(day.tests.every((p) => p.test.effort !== 'max')); // 48 h after the 2k
  assert.equal(plan0({ testsPerDay: 1 }, events).tests.length, 0);
});

test('settings that still name the old gym move to Onelife, where it has the equipment', () => {
  const s = knowGyms({ place: 'gym', places: { trapbar_5: ['gym'], row_2k: ['home'], grip_dyno: ['gym'], dead_hang: [] } }, TESTS);
  assert.equal(s.place, 'onelife');
  assert.deepEqual(s.places, { trapbar_5: ['onelife'], row_2k: ['home'], grip_dyno: [], dead_hang: [] });
  assert.equal(knowGyms(s, TESTS), s);
  // Saved while both were options: what he chose for Onelife stands.
  const both = knowGyms({ place: 'home', gyms: true, places: { trapbar_5: ['gym', 'onelife'], row_2k: ['home', 'gym'] } }, TESTS);
  assert.deepEqual([both.place, both.places], ['home', { trapbar_5: ['onelife'], row_2k: ['home'] }]);
});
