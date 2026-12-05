// Builds today's session: a small set of tests across both axes. Pure: no storage, no DOM,
// so tests/rotation.test.js can drive it. Rules are written out in docs/tests.md.
//
// 1. Tests already logged today stay in the session, marked done.
// 2. Pinned tests come next, if they can be done here.
// 3. Then the most overdue tests fill the session (never-run tests count as most overdue, in catalog order),
//    starting with the best test from each axis so both axes get tested.
// 4. A session holds at most one all-out ("hard") test, and no two tests that work the same system
//    (two pulling tests, two rows, two grip tests).
// 5. Tests skipped today are left out.
// 6. Sessions are spaced settings.sessionGapDays apart. Before then the session shows as a preview, still loggable.

export const DEFAULT_SESSION_SIZE = 3;
export const DEFAULT_SESSION_GAP_DAYS = 2;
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

export function placesFor(test, settings) {
  return settings.places?.[test.id] ?? test.places;
}

function lastAt(events, testId) {
  let best = null;
  for (const e of events) {
    if (e.test !== testId) continue;
    const t = Date.parse(e.at);
    if (best === null || t > best) best = t;
  }
  return best;
}

export function buildSession({ place, tests, events, settings, now }) {
  const nowMs = +now;
  const today = localDay(now);
  const size = settings.sessionSize ?? DEFAULT_SESSION_SIZE;
  const gapDays = settings.sessionGapDays ?? DEFAULT_SESSION_GAP_DAYS;

  const doneToday = new Set(events.filter((e) => localDay(e.at) === today).map((e) => e.test));
  const here = tests.filter((t) => placesFor(t, settings).includes(place));

  const ranked = here
    .filter((t) => doneToday.has(t.id) || settings.skips?.[t.id] !== today)
    .map((t, i) => {
      const last = lastAt(events.filter((e) => localDay(e.at) !== today), t.id);
      return { test: t, i, dueAt: last === null ? -Infinity : last + t.minGapDays * DAY };
    })
    .sort((a, b) => a.dueAt - b.dueAt || a.i - b.i);

  const picked = [];
  const fits = (t) =>
    !picked.some((p) => p.test.id === t.id) &&
    !picked.some((p) => p.test.system === t.system) &&
    !(t.effort === 'hard' && picked.some((p) => p.test.effort === 'hard'));
  const add = (r, status) => picked.push({ test: r.test, status, dueAt: r.dueAt === -Infinity ? null : new Date(r.dueAt) });

  // 1. Done today (always kept, even past the size or the rules).
  for (const r of ranked) if (doneToday.has(r.test.id)) add(r, 'done');
  // 2. Pins.
  for (const id of Object.values(settings.pins ?? {})) {
    const r = ranked.find((x) => x.test.id === id);
    if (r && picked.length < size && fits(r.test)) add(r, 'pinned');
  }
  // 3. One per axis, then fill.
  const status = (r) => (r.dueAt <= nowMs ? 'due' : 'early');
  for (const axis of [...new Set(ranked.map((r) => r.test.axis))]) {
    if (picked.some((p) => p.test.axis === axis)) continue;
    const r = ranked.find((x) => x.test.axis === axis && fits(x.test));
    if (r && picked.length < size) add(r, status(r));
  }
  for (const r of ranked) {
    if (picked.length >= size) break;
    if (fits(r.test)) add(r, status(r));
  }

  // Session spacing: the most recent earlier day with any result.
  let lastSessionDay = null;
  for (const e of events) {
    if (localDay(e.at) === today) continue;
    const d = startOfDay(e.at);
    if (!lastSessionDay || d > lastSessionDay) lastSessionDay = d;
  }
  const nextSessionAt = lastSessionDay ? addDays(lastSessionDay, gapDays) : null;
  const resting = doneToday.size === 0 && nextSessionAt !== null && nowMs < +nextSessionAt;

  return { tests: picked, resting, nextSessionAt };
}
