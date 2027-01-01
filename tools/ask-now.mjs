// What the app would ask Claude right now, built from the results in the Mac's store, to try mac/events/coach.py (game-nav) without the phone:
//   node tools/ask-now.mjs [http://127.0.0.1:8397/events] > /tmp/question.json
// The phone's own settings (pins, pauses) aren't in the store, so the test days can differ a little from what it shows. Reads only.
import { MOVES, TESTS } from '../src/catalog.js';
import { weekOf } from '../src/endurance.js';
import { question } from '../src/ask.js';
import { FULL_SESSION, HEAVY_TEST, lightFor, movesFor, soonFor } from '../src/moves.js';
import { localDay, planSchedule } from '../src/rotation.js';
import { liftingDays, mergeDays, strengthScore } from '../src/trainer.js';

const all = (await (await fetch(process.argv[2] ?? 'http://127.0.0.1:8397/events')).json()).events, gone = new Set(all.filter((e) => e.type === 'gamify.retract').map((e) => e.target));
const of = (type) => all.filter((e) => e.type === type && !gone.has(e.id)), now = new Date(), day = localDay(now), place = 'onelife';
const events = of('exercise.benchmark'), workouts = of('exercise.workout'), status = of('exercise.status').at(-1);
const settings = { place, stars: Object.fromEntries((status?.favorites ?? []).map((id) => [id, { on: true, at: status.at }])), days: mergeDays({}, of('exercise.day')) };
const plan = planSchedule({ tests: TESTS, events, settings, now, place, workouts }), [today, ...ahead] = plan;
const until = (d) => Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 864e5);
const soon = soonFor(ahead.filter((d) => until(d.date) === 1).flatMap((d) => d.tests).map((p) => p.test)), heavySoon = ahead.some((d) => until(d.date) <= 2 && d.tests.some((p) => p.test.id === HEAVY_TEST));
const own = { moves: MOVES, workouts, events, settings, place, tests: today.tests.map((p) => p.test), soon, now }, picks = movesFor({ ...own, heavySoon, count: FULL_SESSION });
const days = liftingDays(events, workouts);
console.log(JSON.stringify(question({ events, workouts, settings, place, plan, tests: TESTS, own: [...picks, ...lightFor({ ...own, picks, between: 2 })], soon, heavySoon, now,
  strength: strengthScore(days, {}, now)?.score, endurance: status?.endurance?.score, lifted: days.filter((d) => d >= weekOf(day)) })));
