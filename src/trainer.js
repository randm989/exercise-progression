// What a trainer keeps an eye on over the week: lifting days and their score, which muscles got work, the days Josh can
// come in, and whether today is a weak day. Pure: no storage, no DOM, so tests/trainer.test.js can drive it. Rules: docs/tests.md.
//
// The strength score (Josh, 2026-12-29), 0 to 100, for lifting days Monday to Sunday, never for weight:
// - 3 or 4 is the target and climbs, 2 holds, 1 slips a little, none drops fast. Muscle fatigue is src/strain.js, kept apart.
// - What a week adds shows on the day that earns it. What it costs is taken when the week is over.
import { HEADS, MOVES, testById } from './catalog.js';
import { covers, addDays, weekOf } from './endurance.js';
import { e1rm } from './measure.js';
import { localDay } from './rotation.js';
import { hasWarmups, setsIn, testSets } from './strain.js';

export const GAIN = { 3: 6, 4: 2 };   // on the third and fourth lifting day: about 17 weeks from 0 to 100 at 3 a week
export const LOSS = { 0: 12, 1: 3 };  // for a finished week with none, or one
export const TARGET = 3;
export const MOST = 4;
export const HOLDS = 2;
export const HITS = 2;                // days a week each muscle should get work
const COUNTS_FROM = '2026-12-21';
const FULL_DAY = 3;                   // sets: this many, or two exercises, make a lifting day

const moveOf = (w) => MOVES.find((m) => w.kinds.includes(m.id));
const LIFT_CHIPS = ['legs', 'push', 'pull', 'core'];
const isLifting = (w) => (moveOf(w) ? !moveOf(w).light : Boolean(w.lift) || w.kinds.some((k) => LIFT_CHIPS.includes(k)));
const isStrength = (e) => { const t = testById(e.test); return Boolean(t) && t.axis === 'strength' && t.kind !== 'number'; };

const byDay = (list) => {
  const out = new Map();
  for (const x of list) { const d = localDay(x.at); out.set(d, [...(out.get(d) ?? []), x]); }
  return out;
};

// Days with real lifting on them. One light extra or a single hang isn't one.
export function liftingDays(events, workouts) {
  const all = byDay([...events.filter(isStrength), ...workouts.filter(isLifting)]);
  return [...all].filter(([, list]) => new Set(list.map((x) => x.test ?? x.lift ?? x.kinds.join())).size >= 2
    || list.reduce((n, x) => n + (x.test ? testSets(testById(x.test), x) : x.sets ?? FULL_DAY), 0) >= FULL_DAY).map(([d]) => d).sort();
}

// { score, done, history }, or null before the first lifting day. pauses: as they really ran (src/endurance.js, ran).
// A paused day takes its share off what the week costs. The first week can't cost anything.
export function strengthScore(days, { pauses = [] } = {}, now = new Date()) {
  const today = localDay(now), counted = days.filter((d) => d >= COUNTS_FROM && d <= today);
  if (!counted.length) return null;
  const trained = new Set(counted), first = weekOf(counted[0]), history = [];
  let score = 0, done = 0, paused = 0, week = first;
  for (let day = counted[0]; day <= today; day = addDays(day, 1)) {
    if (weekOf(day) !== week) {
      if (week !== first) score = Math.max(0, score - Math.round((LOSS[done] ?? 0) * (7 - paused) / 7));
      week = weekOf(day); done = 0; paused = 0;
    }
    if (trained.has(day)) { done++; score = Math.min(100, score + (GAIN[done] ?? 0)); } else if (covers(pauses, day)) paused++;
    history.push({ at: day, value: score });
  }
  return { score, done, history };
}

// How many days each muscle got at least a set's worth of lifting, from `from` to `to`, both counted.
export function muscleDays(events, workouts, from, to) {
  const inside = (x) => localDay(x.at) >= from && localDay(x.at) <= to, out = {};
  const tests = byDay(events.filter((e) => isStrength(e) && inside(e))), lifts = byDay(workouts.filter((w) => (isLifting(w) || moveOf(w)?.light) && inside(w)));
  for (const d of new Set([...tests.keys(), ...lifts.keys()])) {
    for (const [g, n] of Object.entries(setsIn(Infinity, tests.get(d) ?? [], lifts.get(d) ?? [], new Date()))) if (n >= 1) out[g] = (out[g] ?? 0) + 1;
  }
  return out;
}
// The 7 days before today, which is what a pick looks at.
export const lastWeek = (events, workouts, now = new Date()) => muscleDays(events, workouts, addDays(localDay(now), -7), addDays(localDay(now), -1));

// What he can do on a day: 'lift' (anything, the usual), 'cardio' or 'off'. settings.days { day: { plan, at } }.
export const PLANS = ['lift', 'cardio', 'off'];
export const planOf = (settings, day) => settings.days?.[day]?.plan ?? 'lift';

// The days with the latest word on each, his tap here or a message from the Mac, without the ones gone by.
export function mergeDays(days = {}, incoming = [], now = new Date()) {
  const today = localDay(now), out = Object.fromEntries(Object.entries(days).filter(([d]) => d >= today));
  for (const e of Array.isArray(incoming) ? incoming : []) {
    if (e?.type !== 'exercise.day' || !/^\d{4}-\d\d-\d\d$/.test(e.day) || e.day < today || !PLANS.includes(e.plan) || !Number.isFinite(Date.parse(e.at))) continue;
    if (!(Date.parse(out[e.day]?.at) >= Date.parse(e.at))) out[e.day] = { plan: e.plan, at: e.at };
  }
  return out;
}

// Stars with the latest word on each: { id: { on, at } }. more: another copy's stars, or [id, { on, at }] pairs.
export function mergeStars(stars = {}, more = []) {
  const out = { ...stars };
  for (const [id, s] of Array.isArray(more) ? more : Object.entries(more)) {
    if (Number.isFinite(Date.parse(s?.at)) && !(Date.parse(out[id]?.at) >= Date.parse(s.at))) out[id] = { on: Boolean(s.on), at: s.at };
  }
  return out;
}
// The ones he asked Claude to set.
export const toldStars = (events) => (Array.isArray(events) ? events : []).filter((e) => e?.type === 'exercise.star' && MOVES.some((m) => m.id === e.move) && typeof e.on === 'boolean')
  .map((e) => [e.move, { on: e.on, at: e.at }]);

// Days after today, up to Sunday, that he could lift on.
export function daysLeft(settings, now = new Date()) {
  const today = localDay(now), end = addDays(weekOf(today), 6);
  let n = 0;
  for (let d = addDays(today, 1); d <= end; d = addDays(d, 1)) if (planOf(settings, d) === 'lift') n++;
  return n;
}

const TIMES = ['First', 'Second', 'Third', 'Fourth'];
// Where the week stands, as today's session starts. done: lifting days before today.
export function weekLine(done, left) {
  if (done >= MOST) return 'You already have four lifting days this week. Resting will do more for you than a fifth.';
  const means = done + 1 === HOLDS ? ', which holds your score' : done + 1 === TARGET ? ', the one that raises your score' : done + 1 === MOST ? ', the top of your target' : '';
  const after = left === 0 ? ' It’s the last day you can lift this week, so it covers a little more.'
    : done + 1 + left < TARGET ? ` You can lift on ${left} more, so it covers a little more.` : '';
  return `${TIMES[done]} lifting day this week${means}.${after}`;
}
// One exercise more when the days he has left can't reach the target.
export const extraFor = (done, left) => (done < MOST && done + 1 + left < TARGET ? 1 : 0);

const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
// Why this one, in a line. main: its main muscles as { name, days } over the last week.
export function reasonFor(main, { starred = false } = {}) {
  const low = (s) => s[0].toLowerCase() + s.slice(1);
  const none = main.filter((m) => !m.days), once = main.filter((m) => m.days > 0 && m.days < HITS);
  const why = none.length ? `Nothing for your ${list(none.map((m) => low(m.name)))} in the last 7 days`
    : once.length ? `Your ${list(once.map((m) => low(m.name)))} got one day of work in the last 7, and two is the goal` : 'You’re on track here, and this keeps it that way';
  return `${why}${starred ? '. One of your favorites' : ''}.`;
}

// Is today a weak day? Compares each lift logged today with the last time, within 4 weeks. Two or more well below usual, and
// more than half of those compared, make one: { low: [names] }, else null. 4 or more left says too little to call it low.
const LOWER = 0.94;        // of the estimated max: about 3 reps fewer at the same weight
const LOWER_REPS = 0.85;
export function weakDay(events, workouts, now = new Date()) {
  const today = localDay(now), from = +now - 28 * 864e5, seen = new Map();
  const note = (key, name, at, cap, limit, sure) => { if (Date.parse(at) >= from && cap > 0) seen.set(key, [...(seen.get(key) ?? []), { name, at, cap, limit, sure }]); };
  for (const e of events) {
    const t = testById(e.test);
    if (!t || t.axis !== 'strength' || !hasWarmups(t)) continue;
    note(`${e.test}|${e.inputs?.machine ?? ''}`, t.name.split(',')[0], e.at, e.value, t.kind === 'reps' ? LOWER_REPS : LOWER, !(e.inputs?.reps_in_reserve >= 4));
  }
  for (const w of workouts) {
    const m = moveOf(w), left = w.reps_in_reserve;
    if (m?.light || !w.reps || left === undefined || !(m || w.lift)) continue;
    note(`${m?.id ?? w.lift.toLowerCase()}|${m?.perGym ? w.place : ''}`, m?.name ?? w.lift, w.at, w.weight_lb && !m?.bodyweight ? e1rm(w.weight_lb, w.reps, left) : w.reps + left, w.weight_lb && !m?.bodyweight ? LOWER : LOWER_REPS, left < 4);
  }
  const low = [];
  let compared = 0;
  for (const all of seen.values()) {
    const sorted = all.sort((a, b) => a.at.localeCompare(b.at)), before = sorted.filter((x) => localDay(x.at) < today).at(-1), now_ = sorted.filter((x) => localDay(x.at) === today).at(-1);
    if (!before || !now_) continue;
    compared++;
    if (now_.sure && now_.cap < before.cap * now_.limit) low.push(now_.name);
  }
  return low.length >= 2 && low.length * 2 > compared ? { low } : null;
}
export const weakLine = ({ low }) => `${list(low)} came in below your usual, so make the rest easy: a set less, the same weight, and stop with 4 left. Going home now is fine too, today already counts.`;

// Both parts of a muscle as one name when they stand the same, for the week's list: [{ name, days }].
export function checklist(days, names, whole) {
  const parts = Object.values(HEADS).flat(), out = [];
  for (const [g, name] of Object.entries(names)) {
    const group = Object.entries(HEADS).find(([, p]) => p.includes(g));
    if (!parts.includes(g)) { out.push({ name, days: days[g] ?? 0 }); continue; }
    const same = group[1].every((p) => (days[p] ?? 0) === (days[g] ?? 0));
    if (!same) out.push({ name, days: days[g] ?? 0 });
    else if (group[1][0] === g) out.push({ name: whole[group[0]], days: days[g] ?? 0 });
  }
  return out;
}
