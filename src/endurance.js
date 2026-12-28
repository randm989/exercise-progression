// Endurance: a short interval session after the strength part, and a score for turning up. Pure: no storage, no DOM,
// so tests/endurance.test.js can drive it. The rules are written out in docs/tests.md.
//
// The score (Josh, 2026-12-26) rewards turning up, never weight, speed or distance. It's replayed from the log each time,
// not stored. It runs 0 to 100:
// - Each session adds CLIMB, up to the week's goal (Monday to Sunday). One session a day counts, at home or the gym.
// - A session is late once more than 8 - goal days have passed since the last one. That's the longest gap in any weekly
//   routine that meets the goal, so planned rest days are never late.
// - Late starts a grace period, not a drop: GRACE days, and GRACE_LESS fewer for each other late one in PATTERN_DAYS.
// - Past the grace period every day without a session takes DROP. Training stops it that day.
// - A pause (sick, traveling) stops the clock, up to PAUSE_DAYS in any PAUSE_WINDOW days. A session ends it.
import { testById } from './catalog.js';
import { localDay } from './rotation.js';

export const CLIMB = 3;        // about 17 weeks from 0 to 100 at 2 a week
export const DROP = 3;         // a day, so a week of it takes back 7 sessions
export const GRACE = 4;
export const GRACE_LESS = 2;
export const PATTERN_DAYS = 28;
export const PAUSE_DAYS = 14;
export const PAUSE_WINDOW = 90;
export const GOALS = [1, 2, 3, 4];
export const DEFAULT_GOAL = 2;
export const COUNTS_FROM = '2026-12-21'; // the week this shipped; days before it had no goal to miss

export const MACHINES = [
  { id: 'row', label: 'Rower', places: ['home', 'gym', 'onelife'] },
  { id: 'run', label: 'Treadmill', places: ['gym', 'onelife'] },
  { id: 'bike', label: 'Bike', places: ['gym', 'onelife'] },
  { id: 'ski', label: 'SkiErg', places: ['gym'] },
];

// Seconds. 9 to 12 minutes each. A treadmill belt takes too long to change speed for 30 second rounds.
const FORMATS = [
  { rounds: 6, work: 60, easy: 60 },
  { rounds: 10, work: 30, easy: 30 },
  { rounds: 4, work: 120, easy: 60 },
];

export const isIntervals = (w) => w.kinds.includes('intervals');

// The next session's format: they take turns.
export function formatFor(workouts, machine) {
  const usable = FORMATS.filter((f) => machine !== 'run' || f.work >= 60);
  return usable[workouts.filter(isIntervals).length % usable.length];
}

const span = (s) => (s % 60 ? `${s} seconds` : `${s / 60} minute${s === 60 ? '' : 's'}`);
export const describe = (f) => `${f.rounds} rounds of ${span(f.work)} hard, ${span(f.easy)} easy`;
export const minutesOf = (f) => Math.round((f.rounds * (f.work + f.easy) - f.easy) / 60);

// Where the interval clock is, `s` seconds after round 1 starts: { round, hard, left }, or null when it's over.
// There's no easy part after the last round.
export function phaseAt(f, s) {
  const each = f.work + f.easy, i = Math.floor(s / each), t = s - i * each;
  if (i >= f.rounds || (i === f.rounds - 1 && t >= f.work)) return null;
  return t < f.work ? { round: i + 1, hard: true, left: f.work - t } : { round: i + 1, hard: false, left: each - t };
}

// Hard parts finished `s` seconds in.
export function roundsDone(f, s) {
  return Math.min(f.rounds, Math.max(0, Math.floor((s + f.easy) / (f.work + f.easy))));
}

// Does a logged workout count as an endurance session? At least half the rounds, or a free workout with a row or run.
function counts(w) {
  if (isIntervals(w)) return !(w.planned > 0) || w.rounds * 2 >= w.planned;
  return w.kinds.includes('row') || w.kinds.includes('run');
}

// A stamina test long enough to be the day's endurance. A 500 m or 1 minute sprint is over too soon.
export const isLong = (test) => test?.axis === 'stamina' && (test.meters >= 2000 || test.seconds >= 600 || test.minutes >= 10);

// Days with an endurance session: intervals, a long stamina test, or a free row or run.
export function enduranceDays(events, workouts) {
  const at = [...events.filter((e) => isLong(testById(e.test))), ...workouts.filter(counts)];
  return [...new Set(at.map((e) => localDay(e.at)))].sort();
}

const noon = (day) => new Date(`${day}T12:00:00`);
function addDays(day, n) {
  const d = noon(day);
  d.setDate(d.getDate() + n);
  return localDay(d);
}

// The Monday of a day's week.
export function weekOf(day) {
  return addDays(day, -((noon(day).getDay() + 6) % 7));
}

// goals: { Monday: sessions a week from then on }, so a new goal never rewrites the weeks behind it.
export function goalFor(week, goals = {}) {
  const from = Object.keys(goals).filter((k) => k <= week).sort().at(-1);
  return from ? goals[from] : DEFAULT_GOAL;
}

// A changed goal starts next Monday, so it can't rescue a week that's going badly. Before any session, it starts now.
export function setGoal(goals, n, days, now = new Date()) {
  const week = weekOf(localDay(now)), started = days.some((d) => d >= COUNTS_FROM);
  return started ? { ...goals, [addDays(week, 7)]: n } : { [week]: n };
}

// Pauses as they really ran: { from, until }, until not included. The first session on or after a pause's start ends it.
function ran(pauses, days) {
  return pauses.map((p) => {
    const back = days.find((d) => d >= p.from);
    return back && back < p.until ? { ...p, until: back } : p;
  }).filter((p) => p.from < p.until);
}
const covers = (pauses, day) => pauses.find((p) => p.from <= day && day < p.until);

// Days of pause still free to use from today.
export function pauseLeft(pauses = [], days = [], now = new Date()) {
  const used = ran(pauses, days), today = localDay(now);
  let n = PAUSE_DAYS;
  for (let i = 1; i < PAUSE_WINDOW; i++) if (covers(used, addDays(today, -i))) n--;
  return Math.max(0, n);
}

// Starts a pause today for n days, or for as many as are left.
export function startPause(pauses = [], n, days = [], now = new Date()) {
  const today = localDay(now), length = Math.min(n, pauseLeft(pauses, days, now));
  return length > 0 ? [...pauses, { from: today, until: addDays(today, length) }] : pauses;
}

// Ends the one running now, keeping the days it already covered.
export function endPause(pauses = [], now = new Date()) {
  const today = localDay(now);
  return pauses.map((p) => (p.from <= today && today < p.until ? { ...p, until: today } : p)).filter((p) => p.from < p.until);
}

// { score, done, goal, state, until, history }, or null before the first session. done: sessions this week.
// state: 'good'; 'grace' (late; train by `until`, a day, and nothing is lost); 'dropping'; 'paused' (until `until`).
// history: [{ at: day, value }], one a day.
export function consistency(days, { goals = {}, pauses = [] } = {}, now = new Date()) {
  const today = localDay(now), counted = days.filter((d) => d >= COUNTS_FROM && d <= today);
  if (!counted.length) return null;
  const trained = new Set(counted), paused = ran(pauses, counted), history = [];
  let score = 0, idle = 0, week = '', done = 0, late = [], limit, grace, state, until;
  for (let day = counted[0]; day <= today; day = addDays(day, 1)) {
    if (weekOf(day) !== week) { week = weekOf(day); done = 0; }
    const pause = covers(paused, day);
    state = 'good'; until = null;
    if (trained.has(day)) {
      if (idle + 1 > limit) late.push(day); // a day late still counts as late
      done++;
      if (done <= goalFor(week, goals)) score = Math.min(100, score + CLIMB);
      idle = 0;
      limit = 8 - goalFor(week, goals);
      late = late.filter((d) => d > addDays(day, -PATTERN_DAYS));
      grace = Math.max(0, GRACE - GRACE_LESS * late.length);
    } else if (pause) {
      state = 'paused'; until = pause.until;
    } else {
      idle++;
      if (idle > limit + grace) {
        state = 'dropping';
        if (day < today) score = Math.max(0, score - DROP); // today isn't over yet
      } else if (idle > limit) {
        state = 'grace'; until = addDays(day, limit + grace - idle);
      }
    }
    history.push({ at: day, value: score });
  }
  return { score, done, goal: goalFor(week, goals), state, until, history };
}
