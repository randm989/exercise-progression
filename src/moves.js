// Practice moves in the rotation: curls, shoulder presses, kettlebell swings. Josh likes them, but form is too easy to
// cheat to grade, so they're logged and never scored. Free lifts are any others he logs with a weight, by name. The app
// suggests sets, reps and a weight for both, and he can change all of it (his choice, 2026-12-27). Pure, so tests/moves.test.js can drive it. A logged one is an exercise.workout.
import { e1rm } from './measure.js';
import { LAYOFF, NO_INCREASE_AFTER_DAYS } from './prescribe.js';
import { localDay, placesFor } from './rotation.js';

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

export function lastOf(move, workouts) {
  return done(move, workouts).reduce((a, b) => (a && a.at > b.at ? a : b), null);
}

// Today's moves: the ones not done for longest, skipping any that repeat what one of today's tests works.
// Counted from the days before, so logging one doesn't bring up another. tests: today's planned or logged tests.
export function movesFor({ moves, workouts, settings, place, tests, now = new Date() }) {
  const before = workouts.filter((w) => localDay(w.at) < localDay(now));
  const busy = new Set(tests.map((t) => t.system));
  return moves
    .filter((m) => placesFor(m, settings).includes(place) && !busy.has(m.system))
    .map((m, i) => ({ m, i, at: lastOf(m, before)?.at ?? '' }))
    .sort((a, b) => a.at.localeCompare(b.at) || a.i - b.i)
    .slice(0, MOVES_PER_DAY)
    .map((x) => x.m);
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
  const { sets, reps, weight_lb: weight, reps_in_reserve: left } = last, [low, high] = move.range;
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
