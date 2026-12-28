// Practice moves in the rotation: curls, triceps presses, calf raises and so on (moves in catalog.json). Josh likes them, but form is too easy to
// cheat to grade, so they're logged and never scored. Free lifts are any others he logs with a weight, by name. The app
// suggests sets, reps and a weight for both, and he can change all of it (his choice, 2026-12-27). Pure, so tests/moves.test.js can drive it. A logged one is an exercise.workout.
import { HEADS, testById } from './catalog.js';
import { warmups } from './coach.js';
import { e1rm } from './measure.js';
import { LAYOFF, NO_INCREASE_AFTER_DAYS, loadOf, rounder } from './prescribe.js';
import { localDay, placesFor } from './rotation.js';
import { musclesOf } from './workouts.js';

export const MOVES_PER_DAY = 2;

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const done = (move, workouts) => workouts.filter((w) => (move.lift ? w.lift && same(w.lift, move.lift) : w.kinds.includes(move.id)));

// A free lift as something a card can show, with the usual sets and reps. kind: the chip it belongs to (legs, push...).
export function freeLift(lift, kind) {
  return { id: `lift:${lift.toLowerCase()}`, lift, kind, name: lift, sets: 3, range: [8, 12], step: 5, min: 5, aim: 'Stop each set with 2 or 3 reps left' };
}

// The free lifts on file, latest first, one per name.
export function liftsUsed(workouts) {
  const out = [];
  for (const w of workouts.filter((x) => x.lift).sort((a, b) => b.at.localeCompare(a.at))) {
    if (!out.some((m) => same(m.lift, w.lift))) out.push(freeLift(w.lift, w.kinds[0]));
  }
  return out;
}

// What the next weight works from: for a cable or machine (move.perGym) only what was done at this place, since the number on
// a stack doesn't mean the same from one gym to the next.
export const lastHere = (move, workouts, place) => lastOf(move, move.perGym ? workouts.filter((w) => w.place === place) : workouts);

export function lastOf(move, workouts) {
  return done(move, workouts).reduce((a, b) => (a && a.at > b.at ? a : b), null);
}

// How far back a muscle's sets count when picking today's moves.
export const WINDOW_DAYS = 7;
const EVEN = 3; // sets: closer than about one move's worth is a tie, or muscles the tests half cover would never get a move
const WAIT_DAYS = 14, MOST_WAIT = 2; // each two weeks a move waits beats one step of sets, or the ones for well-worked muscles would never come up
const SETS_IF_UNSAID = 3; // a free workout logged with the chips doesn't say how many sets
const share = (role) => ({ 3: 1, 2: 0.5 })[role] ?? 0;

// Today's moves: the ones whose main muscles have had the fewest sets in the last week (in steps of EVEN, less one for every WAIT_DAYS the move has waited), then the
// ones not done for longest. Each pick counts before the next, so two don't land on one muscle. Skips any that repeat what one of today's
// tests works. tests: today's planned or logged tests. Workouts count from the days before, and today's tests by
// what they'd usually take, so logging something doesn't reshuffle the cards.
export function movesFor({ moves, workouts, events = [], settings, place, tests, now = new Date() }) {
  const before = (list) => list.filter((e) => localDay(e.at) < localDay(now));
  const past = before(workouts), load = muscleSets(before(events), past, now);
  for (const t of tests) add(load, t.muscles, t.kind === 'e1rm' ? 1 + WARMUP_SHARE * USUAL_WARMUPS : 1);
  const busy = new Set(tests.map((t) => t.system));
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const loadOn = (m) => mean(mainMuscles(m).map((g) => load[g] ?? 0));
  const left = moves.filter((m) => !m.light && placesFor(m, settings).includes(place));
  const out = [];
  while (out.length < MOVES_PER_DAY) {
    const [next] = left.filter((m) => !busy.has(m.system))
      .map((m) => ({ m, at: lastOf(m, past)?.at ?? '' }))
      .map((x) => ({ ...x, sets: Math.floor(loadOn(x.m) / EVEN) - waited(x.at, now) }))
      .sort((a, b) => a.sets - b.sets || a.at.localeCompare(b.at)); // a tie keeps the catalog's order
    if (!next) break;
    // Several ways to do that lift: the one for the head that needs it most, to the set.
    const need = (m) => loadOn(m) - EVEN * waited(lastOf(m, past)?.at ?? '', now);
    const m = !next.m.ways ? next.m : left.filter((x) => x.ways === next.m.ways)
      .sort((a, b) => need(a) - need(b) || (lastOf(a, past)?.at ?? '').localeCompare(lastOf(b, past)?.at ?? ''))[0];
    out.push(m);
    busy.add(m.system);
    add(load, m.muscles, m.sets);
  }
  return out;
}

// The day's small extra on top of the two moves: rotator cuff work, light enough not to need a slot (move.light). The one
// done longest ago, by the days before today, so logging it doesn't bring up the other.
export function lightFor({ moves, workouts, settings, place, now = new Date() }) {
  const past = workouts.filter((w) => localDay(w.at) < localDay(now)), at = (m) => lastOf(m, past)?.at ?? '';
  return moves.filter((m) => m.light && placesFor(m, settings).includes(place)).sort((a, b) => at(a).localeCompare(at(b))).slice(0, 1);
}

const waited = (at, now) => (at ? Math.min(MOST_WAIT, Math.floor((now - Date.parse(at)) / (WAIT_DAYS * 864e5))) : MOST_WAIT);

export const mainMuscles = (move) => Object.entries(musclesOf({ kinds: [move.kind ?? move.id] })).filter(([, n]) => n === 3).map(([g]) => g);

function add(load, muscles, sets) {
  for (const [g, role] of Object.entries(muscles ?? {})) load[g] = (load[g] ?? 0) + sets * share(role);
}

// Sets each muscle has had in the last WINDOW_DAYS, warm-ups included: full for a main muscle, half for a second hand one.
// A test that isn't done in sets (a row, a hang) counts as one.
export function muscleSets(events, workouts, now = new Date()) {
  const load = {}, recent = (e) => +now - Date.parse(e.at) < WINDOW_DAYS * 864e5;
  for (const e of events.filter(recent)) { const t = testById(e.test); if (t) add(load, t.muscles, testSets(t, e)); }
  for (const w of workouts.filter(recent)) add(load, musclesOf(w), w.sets ?? SETS_IF_UNSAID);
  return load;
}

const MOST_LEFT = 4; // the card's "4+"
const LEAVE = 2;

// Sets, reps and weight to try, from the last time: { sets, reps, weight, why }, or null before there is one.
// Reps climb first, then the weight goes up and the reps drop back. Every suggestion should leave 2 or so in the tank:
// - None left last time: a step lighter. 1 left: the same again. 2 or 3 left: a rep more, up to the top of the range.
//   4 or more: two reps more.
// - At the top of the range with 2 or more left, a step heavier, if the last set says that still allows close to the
//   bottom of the range. Where one step is a big jump for a light weight, it waits for 4 or more left.
// - Time away: nothing goes up after 14 days, and longer breaks take the same cuts as the tests
//   (src/prescribe.js), to the nearest step, and go back to the bottom of the range.
export function suggest(move, last, now = new Date()) {
  if (!last?.weight_lb) return null;
  const { reps, weight_lb: weight, reps_in_reserve: left } = last, [low, high] = move.range;
  const sets = last.usual_sets ?? last.sets; // a day cut short by the tests (trimSets) doesn't lower the usual
  const best = left === undefined ? null : e1rm(weight, reps, left);
  // Reps this weight should allow with LEAVE to spare.
  const repsAt = (w) => Math.min(high, Math.max(5, Math.floor(30 * (best / w - 1) + 1e-9) - LEAVE));
  const out = (w, r, why) => ({ sets, reps: r, weight: w, why });
  const away = Math.floor((now - Date.parse(last.at)) / 864e5);
  const keep = LAYOFF.find(([days]) => away > days)?.[1];
  if (keep) {
    const w = Math.max(Math.min(weight, move.min), weight - Math.round((weight * (1 - keep)) / move.step) * move.step);
    return out(w, Math.min(reps, low), `${away} days since last time, so ease back in`);
  }
  if (best === null) return out(weight, reps, 'Same as last time');
  if (move.light) return suggestLight(move, { reps, weight, left, high, away }, out);
  if (left === 0) {
    const w = weight - move.step;
    return w >= move.min ? out(w, repsAt(w), 'Nothing left last time, so lighter')
      : out(weight, Math.max(1, reps - LEAVE), 'Nothing left last time, so fewer reps');
  }
  if (away > NO_INCREASE_AFTER_DAYS) return out(weight, reps, `${away} days since last time, so the same again`);
  if (left === 1) return out(weight, reps, '1 left last time, so the same again');
  if (reps >= high) {
    const w = weight + move.step, fits = 30 * (best / w - 1) - LEAVE >= low - 3;
    if (fits || left >= MOST_LEFT) return out(w, repsAt(w), `You did ${reps} with ${left >= MOST_LEFT ? '4 or more' : left} left, so heavier`);
    return out(weight, reps, 'The next weight is a big jump, so stay until you have 4 or more left');
  }
  const more = Math.min(high, reps + (left >= MOST_LEFT ? 2 : 1));
  return out(weight, more, `${left >= MOST_LEFT ? '4 or more' : left} left last time, so ${more - reps === 1 ? 'one more rep' : 'two more reps'}`);
}

// Light moves stay light: fewer than 2 left is too heavy, 2 or 3 is the same again, and 4 or more adds a rep. The weight
// never goes up by itself, since one step on a cable is a big jump for a small muscle.
function suggestLight(move, { reps, weight, left, high, away }, out) {
  if (left < 2) {
    return weight - move.step >= move.min ? out(weight - move.step, reps, 'That was too heavy for light work, so lighter')
      : out(weight, Math.max(1, reps - LEAVE), 'That was too heavy for light work, so fewer reps');
  }
  if (left < MOST_LEFT || away > NO_INCREASE_AFTER_DAYS) return out(weight, reps, 'The same again, to keep it light');
  if (reps < high) return out(weight, reps + 1, '4 or more left last time, so one more rep');
  return out(weight, reps, 'The same again. Go up only if this feels like nothing');
}

// A test's own set counts as one, and each warm-up as half, since a warm-up stops far from failure. The numbers are our pick.
const WARMUP_SHARE = 0.5;
const USUAL_WARMUPS = 3;
const FEWEST_SETS = 2;

// Tests done as sets, so warm-up sets are asked for (docs/tests.md, "Warm-ups count").
export const hasWarmups = (test) => test.kind === 'e1rm' || test.kind === 'reps';

// Warm-up sets behind a result: the number he tapped, else the ones the card suggested for that weight.
function warmupsBefore(test, e) {
  return e.inputs?.warmup_sets ?? (test.kind === 'e1rm' ? warmups(loadOf(e), rounder(test, e)).length : 0);
}

const testSets = (test, e) => 1 + (hasWarmups(test) ? WARMUP_SHARE * warmupsBefore(test, e) : 0);

// Fewer sets when today's tests, warm-ups included, already worked this move's main muscles: { sets, usual, why }, or
// null when nothing changes. usual: the sets it would get on another day. Never the weight or reps, and never below 2 sets.
export function trimSets(move, usual, events, now = new Date()) {
  // By the whole muscle: a tired outer head tires a lift for the long head too.
  const main = mainMuscles(move).flatMap((m) => Object.values(HEADS).find((parts) => parts.includes(m)) ?? [m]);
  let done = 0;
  const names = [];
  for (const e of events) {
    const test = testById(e.test);
    if (!test || !hasWarmups(test) || localDay(e.at) !== localDay(now)) continue;
    const part = share(Math.max(0, ...main.map((m) => test.muscles?.[m] ?? 0)));
    if (!part) continue;
    done += testSets(test, e) * part;
    names.push(test.name.split(',')[0].toLowerCase());
  }
  const sets = Math.max(Math.min(usual, FEWEST_SETS), usual - Math.floor(done));
  return sets < usual ? { sets, usual, why: `${sets} sets instead of ${usual}, because today's ${names.join(' and ')} already worked this, warm-ups included` } : null;
}
