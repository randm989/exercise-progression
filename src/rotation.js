// Plans the test schedule: today's tests and the test days after it. Pure: no storage, no DOM,
// so tests/rotation.test.js can drive it. The rules are written out in docs/tests.md.
//
// - Each test is due minGapDays after its last result. Exhausting tests ("max") use settings.maxGapWeeks
//   (default 5) instead; low-fatigue tests come round weekly. Never-run tests are due now.
// - Test days are settings.testDayGapDays apart (default 2), counted from the last day with a result.
// - A test day holds up to settings.testsPerDay tests (default 3): the most overdue first, at most one
//   exhausting test, and no two tests that work the same system (two rows, two pulling tests, two grip tests).
// - An exhausting test needs at least 2 days (about 48 h) after the previous one, so you come to it rested,
//   and a week after the last exhausting test on the same system (no max pull-ups two days after max chin-ups).
// - Within a day, low-fatigue tests come first and the exhausting one last.
// - Tests already logged today stay in today's list, marked done. Pins join today.
// - settings.skips { id: day }: that test moves to a later day and nothing takes its place today.
// - settings.picks { id: { day, for } }: a test Josh added today. `for` names the test it stands in for, or is
//   null for an extra one. Extras, and anything logged on a rest day (inputs.extra), don't move the test days,
//   but an exhausting one still counts for rest.

export const DEFAULTS = { testsPerDay: 3, testDayGapDays: 2, maxGapWeeks: 5 };
export const REST_DAYS_BEFORE_MAX = 2;
export const SAME_SYSTEM_MAX_DAYS = 7;
export const OVERDUE_DAYS = 7; // test days fall every other day, so a few days past due is just the schedule
const DAY = 24 * 60 * 60 * 1000;

export function localDay(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function dayDiff(a, b) {
  return Math.round((startOfDay(a) - startOfDay(b)) / DAY);
}

export function placesFor(test, settings) {
  return settings.places?.[test.id] ?? test.places;
}

export function gapDays(test, settings) {
  return test.effort === 'max' ? 7 * (settings.maxGapWeeks ?? DEFAULTS.maxGapWeeks) : test.minGapDays;
}

// When an exhausting test is next allowed after what's been logged: null if now, else that day (a Date).
export function restUntil(test, { tests, events, now }) {
  if (test.effort !== 'max') return null;
  const byId = new Map(tests.map((t) => [t.id, t]));
  let until = null;
  for (const e of events) {
    const t = byId.get(e.test);
    if (t?.effort !== 'max') continue;
    const day = addDays(startOfDay(e.at), t.system === test.system ? SAME_SYSTEM_MAX_DAYS : REST_DAYS_BEFORE_MAX);
    if (!until || day > until) until = day;
  }
  return until && until > startOfDay(now) ? until : null;
}

// All-out last; Josh's own picks after the planned tests, so choosing one doesn't reshuffle the cards above it.
const picked = (p) => p.status === 'swapped' || p.status === 'extra';
const order = (a, b) => (a.test.effort === 'max') - (b.test.effort === 'max') || picked(a) - picked(b);

export function planSchedule({ tests, events, settings, now, horizonDays = 42 }) {
  const opt = { ...DEFAULTS, ...settings };
  const today = startOfDay(now);
  const todayKey = localDay(now);
  const active = tests.filter((t) => placesFor(t, settings).length > 0);
  const byId = new Map(active.map((t) => [t.id, t]));

  // State from history, before today.
  const lastDone = new Map(); // test id -> Date (day)
  let lastMaxDay = null;
  const lastMaxBySystem = new Map(); // system -> Date (day)
  const noteMax = (t, day) => {
    if (t?.effort !== 'max') return;
    if (!lastMaxDay || day > lastMaxDay) lastMaxDay = day;
    if (!lastMaxBySystem.has(t.system) || day > lastMaxBySystem.get(t.system)) lastMaxBySystem.set(t.system, day);
  };
  let lastTestDay = null;
  for (const e of events) {
    if (localDay(e.at) === todayKey) continue;
    const day = startOfDay(e.at);
    if (!lastDone.has(e.test) || day > lastDone.get(e.test)) lastDone.set(e.test, day);
    if (!e.inputs?.extra && (!lastTestDay || day > lastTestDay)) lastTestDay = day;
    noteMax(byId.get(e.test), day);
  }
  const NEVER = new Date(0); // never-run tests are the most overdue
  const dueDay = (t) => (lastDone.has(t.id) ? addDays(lastDone.get(t.id), gapDays(t, settings)) : NEVER);

  const days = [];
  const commit = (day, picks) => {
    for (const p of picks) {
      lastDone.set(p.test.id, day);
      noteMax(p.test, day);
    }
    if (picks.some((p) => !p.extra)) lastTestDay = day;
  };
  const maxAllowedOn = (day, t) =>
    (!lastMaxDay || dayDiff(day, lastMaxDay) >= REST_DAYS_BEFORE_MAX) &&
    (!lastMaxBySystem.has(t.system) || dayDiff(day, lastMaxBySystem.get(t.system)) >= SAME_SYSTEM_MAX_DAYS);

  function fill(day, picks, { skip = new Set(), size = opt.testsPerDay } = {}) {
    const fits = (t) =>
      !picks.some((p) => p.test.id === t.id || p.test.system === t.system) &&
      !(t.effort === 'max' && (picks.some((p) => p.test.effort === 'max') || !maxAllowedOn(day, t)));
    const candidates = active
      .filter((t) => !skip.has(t.id) && dueDay(t) <= day)
      .map((t, i) => ({ t, i, due: dueDay(t) }))
      .sort((a, b) => a.due - b.due || a.i - b.i);
    for (const c of candidates) {
      if (picks.length >= size) break;
      if (fits(c.t)) picks.push({ test: c.t, status: c.due === NEVER ? 'first' : dayDiff(day, c.due) >= OVERDUE_DAYS ? 'overdue' : 'due' });
    }
    return picks;
  }

  // Today.
  const doneToday = new Set(events.filter((e) => localDay(e.at) === todayKey).map((e) => e.test));
  const isTestDay = !lastTestDay || dayDiff(today, lastTestDay) >= opt.testDayGapDays;
  const extraDone = new Set(events.filter((e) => localDay(e.at) === todayKey && e.inputs?.extra).map((e) => e.test));
  const todayPicks = [...doneToday].filter((id) => byId.has(id))
    .map((id) => ({ test: byId.get(id), status: 'done', extra: extraDone.has(id) }));
  for (const p of todayPicks) noteMax(p.test, today);
  for (const id of Object.values(settings.pins ?? {})) {
    const t = byId.get(id);
    if (t && !todayPicks.some((p) => p.test.id === id)) todayPicks.push({ test: t, status: 'pinned', extra: !isTestDay });
  }
  const picks = Object.entries(settings.picks ?? {}).filter(([, p]) => p.day === todayKey);
  for (const [id, p] of picks) {
    const t = byId.get(id);
    if (t && !todayPicks.some((q) => q.test.id === id)) todayPicks.push({ test: t, status: p.for ? 'swapped' : 'extra', extra: !p.for, for: p.for });
  }
  const skippedToday = new Set(Object.entries(settings.skips ?? {}).filter(([, d]) => d === todayKey).map(([id]) => id));
  if (isTestDay) {
    const out = new Set([...skippedToday, ...picks.map(([, p]) => p.for).filter(Boolean)]);
    const extras = todayPicks.filter((p) => p.extra).length;
    fill(today, todayPicks, { skip: out, size: opt.testsPerDay - skippedToday.size + extras });
  }
  todayPicks.sort(order);
  commit(today, todayPicks);
  days.push({ date: today, tests: todayPicks, isToday: true, isTestDay });

  // Following test days.
  for (let d = 1; d <= horizonDays; d++) {
    const day = addDays(today, d);
    if (lastTestDay && dayDiff(day, lastTestDay) < opt.testDayGapDays) continue;
    const picks = fill(day, []).sort(order);
    if (!picks.length) continue;
    commit(day, picks);
    days.push({ date: day, tests: picks });
  }
  return days;
}
