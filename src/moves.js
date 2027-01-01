// Practice moves in the rotation: curls, triceps presses, calf raises and so on (moves in catalog.json). Josh likes them, but form is too easy to
// cheat to grade, so they're logged and never scored. Free lifts are any others he logs with a weight, by name. The app
// suggests sets, reps and a weight for both, and he can change all of it (his choice, 2026-12-27). Pure, so tests/moves.test.js can drive it. A logged one is an exercise.workout.
import { HEADS, MOVES, testById } from './catalog.js';
import { e1rm } from './measure.js';
import { LAYOFF, NO_INCREASE_AFTER_DAYS } from './prescribe.js';
import { localDay, placesFor } from './rotation.js';
import { WARMUP_SHARE, add, hasWarmups, muscleStrain, setsIn, share, strainOf, testSets, tires } from './strain.js';
import { HITS, lastWeek } from './trainer.js';
import { musclesOf } from './workouts.js';

export const MOVES_PER_DAY = 3;
export const HEAVY_TEST = 'trapbar_5';
const HEAVY_GAP = 4; // days
const FEWEST_RESTED = 3; // kinds of move: with fewer than this left, the ones tomorrow's tests need come back, last
export const FULL_SESSION = 6; // when he asks for a whole workout, on any day

// The ones he starred: settings.stars { id: { on, at } }, at being when he last tapped it.
export const starred = (settings, id) => Boolean(settings.stars?.[id]?.on);
// What the app may recommend: its own regulars, plus anything starred. more: the rest of the list, there to search and add.
// homePick: only recommended at home, since the gym has a version that's easier to load.
// At someone's own gym (settings.myGyms) the rest of the list stands in where it has none of the regulars for that kind of lift,
// so a gym with only a barbell still gets a full session. Heavy pulls and the ones that leave you very sore stay out.
const regular = (m) => !(m.more || m.onRequest);
export const inRotation = (m, settings, place = null) => (regular(m) && !(m.homePick && place && place !== 'home' && !settings.myGyms)) || starred(settings, m.id)
  || Boolean(settings.myGyms && place && !m.onRequest && !m.heavy && !m.gentle && !MOVES.some((x) => x.system === m.system && regular(x) && placesFor(x, settings).includes(place)));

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

// Heavy pulls (heavy, and the trap bar test) stay HEAVY_GAP days apart, and none in the 2 days before that test (heavySoon).
export const pulledLately = ({ moves, events, workouts, tests = [], heavySoon = false, now = new Date() }) => heavySoon || tests.some((t) => t.id === HEAVY_TEST)
  || [...events, ...workouts].some((x) => (x.test ? x.test === HEAVY_TEST : moves.some((m) => m.heavy && x.kinds.includes(m.id)))
    && Date.parse(`${localDay(now)}T12:00`) - Date.parse(`${localDay(x.at)}T12:00`) < (HEAVY_GAP - 0.5) * 864e5);

// The muscles tomorrow's tests need fresh: what each is mainly about, and for the trap bar also what helps (upper traps, lower back,
// hamstrings, inner thighs), since a tired one of those costs pounds on the heaviest lift there is.
export const soonFor = (tests) => [...new Set(tests.flatMap((t) => Object.keys(t.muscles ?? {}).filter((g) => t.muscles[g] >= (t.id === HEAVY_TEST ? 2 : 3))))];

// Today's moves: none for a tired muscle, recovering ones last, cold ones first, then the ones whose main muscles have had the fewest sets in the last week (in steps of EVEN, less one for every WAIT_DAYS the move has waited), then the
// ones not done for longest. Between cold and sets: the muscles furthest behind two days of work in the last 7 (src/trainer.js).
// soon: muscles tomorrow's tests need (soonFor), so moves for those are left out, or come last when little else is left. Each pick counts before the next, so two don't land on one muscle. Skips any that repeat what one of today's
// tests works. tests: today's planned or logged tests. Workouts count from the days before, and today's tests by
// what they'd usually take, so logging something doesn't reshuffle the cards.
export function movesFor({ moves, workouts, events = [], settings, place, tests, soon = [], heavySoon = false, count = MOVES_PER_DAY, now = new Date() }) {
  const before = (list) => list.filter((e) => localDay(e.at) < localDay(now));
  const past = before(workouts), load = muscleSets(before(events), past, now);
  for (const t of tests) add(load, t.muscles, t.kind === 'e1rm' ? 1 + WARMUP_SHARE * USUAL_WARMUPS : 1);
  const busy = new Set(tests.map((t) => t.system));
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const loadOn = (m) => mean(mainMuscles(m).map((g) => load[g] ?? 0));
  // The body's colors decide first: nothing mainly for a muscle that's still tired (red), cold ones (blue) before the rest,
  // and recovering ones (yellow) last.
  // Work today's tests and earlier picks will give a cold muscle counts as warming it up.
  const planned = {};
  for (const t of tests) add(planned, t.muscles, 1);
  const strain = muscleStrain(before(events), past, now), is = (m, state) => mainMuscles(m).some((g) => strainOf(strain, g).state === state);
  // Today's tests will turn their own main muscles red, so nothing for those either.
  const used = new Set(tests.filter(tires).flatMap((t) => Object.keys(t.muscles).filter((g) => t.muscles[g] === 3)));
  const pulled = pulledLately({ moves, events: before(events), workouts: past, tests, heavySoon, now });
  const all = moves.filter((m) => !m.light && !(m.heavy && pulled) && inRotation(m, settings, place) && placesFor(m, settings).includes(place) && !is(m, 'tired') && !mainMuscles(m).some((g) => used.has(g)));
  // Nothing for what tomorrow's tests need, unless that leaves too little to do.
  const saved = (m) => mainMuscles(m).some((g) => soon.includes(g)), rested = all.filter((m) => !saved(m));
  const left = new Set(rested.map((m) => m.system)).size >= Math.min(count, FEWEST_RESTED) ? rested : all;
  const cold = (m) => mean(mainMuscles(m).map((g) => (strainOf(strain, g).work + (planned[g] ?? 0) < 1 ? 1 : 0)));
  // Days of work each main muscle is short of its two, today's tests and picks included.
  const days = lastWeek(events, workouts, now), short = (m) => mean(mainMuscles(m).map((g) => Math.max(0, HITS - (days[g] ?? 0) - ((planned[g] ?? 0) >= 1 ? 1 : 0))));
  const liked = (m) => starred(settings, m.id), at = (m) => lastOf(m, past)?.at ?? '';
  const out = [];
  while (out.length < count) {
    const [next] = left.filter((m) => !busy.has(m.system))
      .map((m) => ({ m, at: lastOf(m, past)?.at ?? '' }))
      .map((x) => ({ ...x, sets: Math.floor(loadOn(x.m) / EVEN) - waited(x.at, now) }))
      .sort((a, b) => is(a.m, 'easing') - is(b.m, 'easing') || saved(a.m) - saved(b.m) || cold(b.m) - cold(a.m) || short(b.m) - short(a.m) || a.sets - b.sets || liked(b.m) - liked(a.m) || a.at.localeCompare(b.at)); // a tie keeps the catalog's order
    if (!next) break;
    // Several ways to do that lift: the one for the head that needs it most, to the set.
    const need = (m) => (is(m, 'easing') ? 100 : 0) + loadOn(m) - EVEN * waited(lastOf(m, past)?.at ?? '', now);
    let m = !next.m.ways ? favored(next.m, left, moves, past) : left.filter((x) => x.ways === next.m.ways)
      .sort((a, b) => need(a) - need(b) || (lastOf(a, past)?.at ?? '').localeCompare(lastOf(b, past)?.at ?? ''))[0];
    // A starred one takes its place when it works all the same main muscles, so a star never leaves one out. Several take turns.
    if (!liked(m)) {
      m = left.filter((x) => liked(x) && !busy.has(x.system) && mainMuscles(m).every((g) => mainMuscles(x).includes(g)) && is(x, 'easing') <= is(m, 'easing') && saved(x) <= saved(m))
        .sort((a, b) => at(a).localeCompare(at(b)))[0] ?? m;
    }
    out.push(m);
    busy.add(m.system);
    add(load, m.muscles, m.sets);
    add(planned, m.muscles, m.sets);
  }
  return out;
}

// Josh's favorite for a system (favored) comes every other time: whenever the last move of that kind was a different one.
// onRequest moves he likes less: never picked, still there to add.
function favored(m, left, moves, past) {
  const fav = left.find((x) => x.favored && x.system === m.system && mainMuscles(m).every((g) => mainMuscles(x).includes(g)));
  if (!fav) return m;
  const at = (x) => lastOf(x, past)?.at ?? '', done = at(fav);
  if (!done || moves.some((x) => x.system === m.system && at(x) > done)) return fav;
  return left.filter((x) => x.system === m.system && x !== fav).sort((a, b) => at(a).localeCompare(at(b)))[0] ?? fav;
}

// The day's small extras on top of the moves (move.light), which never use a slot. One for the rotator cuff, done longest ago by the
// days before today, so logging it doesn't bring up the other. Then up to `between` for the small muscles big lifts leave out
// (move.between: shins, hip flexors, outer hips, inner thighs, serratus, lower traps, neck), done while he rests from something else: furthest behind
// two days of work in the last 7 first, counting what today's tests and picks already do for them.
export function lightFor({ moves, workouts, events = [], settings, place, tests = [], picks = [], soon = [], between = 0, now = new Date() }) {
  const past = workouts.filter((w) => localDay(w.at) < localDay(now)), at = (m) => lastOf(m, past)?.at ?? '';
  const strain = muscleStrain(events.filter((e) => localDay(e.at) < localDay(now)), past, now);
  const all = moves.filter((m) => m.light && inRotation(m, settings, place) && placesFor(m, settings).includes(place) && !mainMuscles(m).some((g) => strainOf(strain, g).state === 'tired'));
  const byTurn = (a, b) => starred(settings, b.id) - starred(settings, a.id) || at(a).localeCompare(at(b));
  const planned = {}, days = lastWeek(events, workouts, now);
  for (const t of tests) add(planned, t.muscles, 1);
  for (const m of picks) add(planned, m.muscles, m.sets);
  const short = (m) => Math.max(...mainMuscles(m).map((g) => HITS - (days[g] ?? 0) - ((planned[g] ?? 0) >= 1 ? 1 : 0)));
  const small = all.filter((m) => m.between && short(m) > 0 && !mainMuscles(m).some((g) => soon.includes(g))).sort((a, b) => short(b) - short(a) || byTurn(a, b));
  const out = all.filter((m) => !m.between).sort(byTurn).slice(0, 1);
  for (const m of small) if (out.filter((x) => x.between).length < between && !out.some((x) => x.system === m.system)) out.push(m);
  return out;
}

const waited = (at, now) => (at ? Math.min(MOST_WAIT, Math.floor((now - Date.parse(at)) / (WAIT_DAYS * 864e5))) : MOST_WAIT);

export const mainMuscles = (move) => Object.entries(musclesOf({ kinds: [move.kind ?? move.id] })).filter(([, n]) => n === 3).map(([g]) => g);

// Sets each muscle has had in the last WINDOW_DAYS (src/strain.js).
export const muscleSets = (events, workouts, now = new Date()) => setsIn(WINDOW_DAYS, events, workouts, now);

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
  if (move.hold) return last?.seconds ? suggestHold(move, last, now) : null;
  if (move.bodyweight) return last ? suggestBodyweight(move, last, now) : null;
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

// Josh, 2026-12-31: every exercise should be able to get heavier. At the top of its range a body weight move takes its first added
// weight, or a step more, and the reps or seconds drop back to the bottom. weightOn: where that weight goes. Without one (bands, an
// ab roller) only a harder version is left.
const heavier = (move, weight) => `Top of the range, so ${weight ? 'heavier' : 'time to add weight'}: ${weight + move.step} lb, ${move.weightOn}`;

// Holds and carries climb 5 seconds at a time, and only with 15 or more to spare.
function suggestHold(move, last, now) {
  const { seconds, seconds_in_reserve: left = 10, weight_lb: weight = 0 } = last, [low, high] = move.range;
  const out = (s, why, w = weight) => ({ sets: last.usual_sets ?? last.sets, reps: s, weight: w, why });
  const away = Math.floor((now - Date.parse(last.at)) / 864e5);
  if (LAYOFF.some(([days]) => away > days)) return out(Math.min(seconds, low), `${away} days since last time, so ease back in`);
  if (left === 0) return out(Math.max(5, seconds - 10), 'Nothing left last time, so shorter');
  if (left < 15 || away > NO_INCREASE_AFTER_DAYS) return out(seconds, 'The same again');
  if (seconds >= high && move.weightOn) return out(low, heavier(move, weight), weight + move.step);
  if (seconds >= high) return weight ? out(low, 'Long enough, so heavier', weight + move.step) : out(seconds, 'Long enough. Try a harder version when you like');
  return out(Math.min(high, seconds + 5), 'Plenty left last time, so 5 seconds more');
}

// Body weight moves climb in reps, then in added weight.
function suggestBodyweight(move, last, now) {
  const { reps, reps_in_reserve: left = 1, weight_lb: weight = 0 } = last, [low, high] = move.range;
  const out = (r, why, w = weight) => ({ sets: last.usual_sets ?? last.sets, reps: r, weight: w, why });
  const away = Math.floor((now - Date.parse(last.at)) / 864e5);
  if (LAYOFF.some(([days]) => away > days)) return out(Math.min(reps, low), `${away} days since last time, so ease back in`);
  if (left === 0) return weight >= move.step ? out(reps, 'Nothing left last time, so lighter', weight - move.step) : out(Math.max(1, reps - LEAVE), 'Nothing left last time, so fewer reps');
  if (left === 1 || away > NO_INCREASE_AFTER_DAYS) return out(reps, 'The same again');
  // Moves that leave you very sore (gentle) climb a rep at a time, and only with plenty left.
  if ((move.gentle || move.light) && left < MOST_LEFT) return out(reps, 'The same again until you have 4 or more left');
  if (reps >= high) return move.weightOn ? out(low, heavier(move, weight), weight + move.step) : out(reps, 'Top of the range. Try a harder version when you like');
  return out(Math.min(high, reps + (left >= MOST_LEFT && !move.gentle && !move.light ? 2 : 1)), `${left >= MOST_LEFT ? '4 or more' : left} left last time, so a little more`);
}

// Light moves stay light: fewer than 2 left is too heavy, 2 or 3 is the same again, and 4 or more adds a rep. The weight goes up a
// small step once the top of the range still leaves 4, as long as that should leave 4 again at LIGHT_FEWEST reps or more. Until it
// does, reps go on climbing, up to LIGHT_PAST beyond the range, since one step is a big jump for a small muscle.
const LIGHT_FEWEST = 8, LIGHT_PAST = 10;
function suggestLight(move, { reps, weight, left, high, away }, out) {
  if (left < 2) {
    return weight - move.step >= move.min ? out(Math.max(move.min, weight - (left ? 1 : 2) * move.step), reps, 'That was too heavy for light work, so lighter')
      : out(weight, Math.max(1, reps - (MOST_LEFT - left)), 'That was too heavy for light work, so fewer reps');
  }
  if (left < MOST_LEFT || away > NO_INCREASE_AFTER_DAYS) return out(weight, reps, 'The same again, to keep it light');
  const next = weight + move.step, fits = Math.floor(30 * (e1rm(weight, reps, left) / next - 1) + 1e-9) - MOST_LEFT;
  if (reps >= high && fits >= LIGHT_FEWEST) return out(next, Math.min(fits, move.range[0]), 'Top of the range with 4 or more left, so a small step heavier');
  if (reps < high + LIGHT_PAST) return out(weight, reps + 1, '4 or more left last time, so one more rep');
  return out(weight, reps, 'The next step is a big jump for a small muscle. Go up if you find a smaller one');
}

const USUAL_WARMUPS = 3;
const FEWEST_SETS = 2;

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
