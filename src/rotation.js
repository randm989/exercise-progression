// Picks the next test per axis. Pure: no storage, no DOM, so tests/rotation.test.js can drive it.
//
// Rules, in order:
// 1. A test pinned for the axis wins, if it can be done here.
// 2. After any test in an axis, that axis rests for RECOVERY_DAYS. You can still log; the card just says so.
// 3. Otherwise the most overdue test wins. Never-run tests count as most overdue, in catalog order.
// 4. Tests skipped today are left out.

export const RECOVERY_DAYS = 2;
const DAY = 24 * 60 * 60 * 1000;

export function localDay(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function placesFor(test, settings) {
  return settings.places?.[test.id] ?? test.places;
}

function lastAt(events, pred) {
  let best = null;
  for (const e of events) {
    if (!pred(e)) continue;
    const t = Date.parse(e.at);
    if (best === null || t > best) best = t;
  }
  return best;
}

export function pickNext({ axis, place, tests, events, settings, now }) {
  const nowMs = +now;
  const today = localDay(now);
  const here = tests.filter((t) => t.axis === axis && placesFor(t, settings).includes(place));
  if (here.length === 0) return { status: 'none' };

  const pinnedId = settings.pins?.[axis];
  const pinned = here.find((t) => t.id === pinnedId);
  if (pinned) return { status: 'pinned', test: pinned };

  const open = here.filter((t) => settings.skips?.[t.id] !== today);
  if (open.length === 0) return { status: 'none' };

  const ranked = open
    .map((t, i) => {
      const last = lastAt(events, (e) => e.test === t.id);
      return { test: t, i, dueAt: last === null ? -Infinity : last + t.minGapDays * DAY };
    })
    .sort((a, b) => a.dueAt - b.dueAt || a.i - b.i);
  const top = ranked[0];

  const lastAxis = lastAt(events, (e) => e.axis === axis);
  if (lastAxis !== null && nowMs < lastAxis + RECOVERY_DAYS * DAY) {
    return { status: 'recovering', test: top.test, availableAt: new Date(lastAxis + RECOVERY_DAYS * DAY) };
  }
  if (top.dueAt > nowMs) return { status: 'early', test: top.test, dueAt: new Date(top.dueAt) };
  return { status: 'due', test: top.test };
}
