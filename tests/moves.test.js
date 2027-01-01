import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEADS, MOVES, TESTS, testById } from '../src/catalog.js';
import { FULL_SESSION, inRotation, freeLift, lastHere, lastOf, lightFor, liftsUsed, mainMuscles, movesFor, muscleSets, suggest, trimSets } from '../src/moves.js';
import { GROUPS, targets } from '../src/muscles.js';
import { prescribe } from '../src/prescribe.js';
import { isFree, isWorkout, labelOf, workoutEvent } from '../src/workouts.js';

const now = new Date('2026-12-28T18:00:00');
const did = (id, daysAgo) => workoutEvent({ kinds: [id], place: 'onelife', at: new Date(now - daysAgo * 864e5), details: { sets: 3, reps: 10, weight_lb: 30 } });
const pick = (workouts, tests = [], place = 'onelife') => movesFor({ moves: MOVES, workouts, settings: {}, place, tests: tests.map(testById), now }).map((m) => m.id);

test('moves name real muscles and never clash with a test id', () => {
  for (const m of MOVES) {
    for (const k of Object.keys(m.muscles)) assert.ok(GROUPS[k], k);
    assert.ok(!TESTS.some((t) => t.id === m.id) && m.aim && m.how);
  }
});

// That the 3D body has every part the app counts is checked in tests/body.test.js.
test('every test and move says its stance', () => {
  for (const x of [...TESTS, ...MOVES]) assert.ok(x.stance, x.id);
});

test('the angle decides which head gets the work', () => {
  const sets = (id) => muscleSets([], [did(id, 1)], now);
  assert.deepEqual([sets('db_curl').bicepsLong, sets('db_curl').bicepsShort], [3, 3]);
  assert.deepEqual([sets('incline_curl').bicepsLong, sets('incline_curl').bicepsShort], [3, 1.5]);
  assert.deepEqual([sets('preacher_curl').bicepsLong, sets('preacher_curl').bicepsShort], [1.5, 3]);
  assert.deepEqual([sets('seated_calf_raise').gastrocnemius, sets('seated_calf_raise').soleus], [0, 3]);
  // Flat benching leaves the triceps long head behind, so an overhead press still comes up.
  const bench = [{ test: 'db_bench_5', at: new Date(now - 864e5).toISOString(), inputs: { weight: 50, warmup_sets: 4 } }];
  assert.deepEqual([muscleSets(bench, [], now).tricepsLong, muscleSets(bench, [], now).tricepsLateral], [0, 1.5]);
});

test('moves leave tapped-out muscles alone and go to cold ones first', () => {
  const hard = (id, hoursAgo) => ({ ...did(id, 0), at: new Date(now - hoursAgo * 36e5).toISOString(), sets: 6, reps: 10, reps_in_reserve: 0 });
  const only = (ids, log) => movesFor({ moves: MOVES.filter((m) => ids.includes(m.id)), workouts: log, settings: {}, place: 'onelife', tests: [], now }).map((m) => m.id);
  assert.deepEqual(only(['db_curl', 'cable_crunch'], [hard('db_curl', 24)]), ['cable_crunch']);
  assert.deepEqual(only(['db_curl', 'cable_crunch', 'lateral_raise'], [hard('db_curl', 48)]), ['cable_crunch', 'lateral_raise', 'db_curl']);
  assert.deepEqual(only(['db_curl', 'cable_crunch'], [hard('db_curl', 48)]), ['cable_crunch', 'db_curl']); // yellow goes last
  assert.deepEqual(only(['db_curl', 'cable_crunch'], [hard('db_curl', 72)]), ['cable_crunch', 'db_curl']);
});

test('between ways of one lift, the head that is behind decides', () => {
  const only = (ids, log) => movesFor({ moves: MOVES.filter((m) => ids.includes(m.id)), workouts: log, settings: {}, place: 'onelife', tests: [], now }).map((m) => m.id);
  const curls = ['db_curl', 'incline_curl', 'preacher_curl'], all = (d) => curls.map((id) => did(id, d));
  assert.deepEqual(only(curls, [...all(9), did('preacher_curl', 2)]), ['incline_curl']);
  assert.deepEqual(only(curls, [...all(9), did('incline_curl', 2)]), ['preacher_curl']);
  const calves = ['standing_calf_raise', 'seated_calf_raise'];
  assert.deepEqual(only(calves, [...calves.map((id) => did(id, 9)), did('seated_calf_raise', 2)]), ['standing_calf_raise']);
});

test('the card can name the head a move is for', () => {
  const at = (id, sets = {}) => targets(mainMuscles(MOVES.find((m) => m.id === id)), sets);
  assert.deepEqual(at('incline_curl', { bicepsLong: 1.5 }), [{ name: 'Biceps, long head', sets: 1.5, state: 'cold' }]);
  assert.deepEqual(at('db_curl', { bicepsLong: 3, bicepsShort: 1 }), [{ name: 'Biceps, both heads', sets: 1, state: 'cold' }]);
  assert.deepEqual(at('kb_swing').map((t) => t.name), ['Glutes', 'Hamstrings']);
  for (const m of MOVES.filter((x) => x.ways)) assert.ok(m.apart, m.id);
});

test('rotator cuff work is one light extra that takes turns and never uses a slot', () => {
  const extra = (log, place = 'onelife') => lightFor({ moves: MOVES, workouts: log, settings: {}, place, now }).map((m) => m.id);
  assert.ok(!pick([]).some((id) => MOVES.find((m) => m.id === id).light));
  assert.deepEqual(extra([]), ['cable_external_rotation']);
  assert.deepEqual(extra([did('cable_external_rotation', 2)]), ['face_pull']);
  assert.deepEqual(extra([did('cable_external_rotation', 2), did('face_pull', 0)]), ['face_pull']);
  assert.deepEqual(extra([], 'home'), []);
});

test('light moves add reps only with 4 or more left, and weight only when a small step fits', () => {
  const cuff = MOVES.find((m) => m.id === 'cable_external_rotation');
  const next = (reps, weight_lb, reps_in_reserve) => { const s = suggest(cuff, { at: new Date(now - 3 * 864e5).toISOString(), sets: 2, reps, weight_lb, reps_in_reserve }, now); return [s.sets, s.reps, s.weight]; };
  assert.deepEqual(next(15, 10, 4), [2, 16, 10]);
  assert.deepEqual(next(20, 10, 4), [2, 9, 12.5]); // 2.5 lb fits here
  assert.deepEqual(next(20, 5, 4), [2, 21, 5]); // from 5 it's too big a jump, so reps first
  assert.deepEqual(next(30, 5, 4), [2, 8, 7.5]);
  assert.deepEqual(next(15, 10, 2), [2, 15, 10]);
  assert.deepEqual(next(15, 10, 1), [2, 15, 7.5]);
  assert.deepEqual(next(15, 2.5, 0), [2, 11, 2.5]);
});

test('each angle of a lift keeps its own numbers', () => {
  const log = [did('db_curl', 2)];
  assert.equal(lastOf(MOVES.find((m) => m.id === 'incline_curl'), log), null);
  assert.ok(lastOf(MOVES.find((m) => m.id === 'db_curl'), log));
});

test('three a day, on the muscles with the least work, and logging one today brings up no other', () => {
  assert.deepEqual(pick([]), ['db_curl', 'cable_triceps_press', 'db_shoulder_press']);
  const log = [did('db_curl', 2), did('cable_triceps_press', 1), did('db_shoulder_press', 4), did('kb_swing', 3)];
  assert.deepEqual(pick(log), ['straight_arm_pulldown', 'standing_calf_raise', 'ghd_situp']);
  assert.deepEqual(pick([...log, did('straight_arm_pulldown', 0)]), ['straight_arm_pulldown', 'standing_calf_raise', 'ghd_situp']);
});

test('tests and their warm-ups count as work on their muscles', () => {
  const events = [{ test: 'machine_row_5', at: new Date(now - 2 * 864e5).toISOString(), inputs: { weight: 100, step: 10, warmup_sets: 4 } }];
  assert.deepEqual([muscleSets(events, [], now).lats, muscleSets(events, [], now).bicepsLong], [3, 1.5]);
  const got = movesFor({ moves: MOVES, workouts: [], events, settings: {}, place: 'onelife', tests: [], now }).map((m) => m.id);
  assert.ok(!got.includes('straight_arm_pulldown') && !got.includes('tbar_shrug'));
});

test('a move that repeats a test of the day waits, and gym moves stay at the gym', () => {
  const got = pick([], ['db_bench_5', 'trapbar_5']);
  assert.ok(!got.includes('db_shoulder_press') && !got.includes('kb_swing') && got.length === 3);
  assert.deepEqual(pick([], [], 'home'), ['pushup', 'side_plank']);
});

test('over 6 weeks of test days every muscle a move targets gets its turn, calves both ways', () => {
  let log = [];
  for (let d = 42; d > 0; d -= 2) {
    const day = new Date(now - d * 864e5);
    const got = movesFor({ moves: MOVES, workouts: log, settings: {}, place: 'onelife', tests: [], now: day });
    assert.equal(new Set(got.map((m) => m.system)).size, 3);
    log = [...log, ...got.map((m) => workoutEvent({ kinds: [m.id], place: 'onelife', at: day, details: { sets: m.sets, reps: 10, weight_lb: 30 } }))];
  }
  const came = (m) => log.some((w) => w.kinds[0] === m.id), regular = MOVES.filter((x) => !x.light && inRotation(x, {}, 'onelife'));
  for (const m of regular.filter((x) => x.system !== 'abs')) assert.ok(came(m), m.id);
  assert.ok(regular.filter((x) => x.system === 'abs' && came(x)).length >= 4, 'abs and obliques share one slot a day, so not all of them come up');
});

test('moves are whole workout events, but swings never soften a deadlift cut', () => {
  const w = did('kb_swing', 20);
  assert.ok(isWorkout(w) && !isFree(w));
  assert.equal(w.weight_lb, 30);
  const set = { test: 'trapbar_5', at: new Date(now - 50 * 864e5).toISOString(), inputs: { weight_lb: 300, reps: 5, reps_in_reserve: 2 } };
  assert.equal(prescribe(testById('trapbar_5'), [set], now, null, [w]).weight, 270);
});

const curl = MOVES.find((m) => m.id === 'db_curl');
const set = (reps, weight_lb, reps_in_reserve, daysAgo = 3) => ({ kinds: ['db_curl'], at: new Date(now - daysAgo * 864e5).toISOString(), sets: 3, reps, weight_lb, reps_in_reserve });
const next = (...a) => { const s = suggest(curl, set(...a), now); return [s.reps, s.weight]; };

test('reps climb to the top of the range, then the weight goes up', () => {
  assert.equal(suggest(curl, null, now), null);
  assert.deepEqual(next(10, 50, 2), [11, 50]);
  assert.deepEqual(next(10, 50, 4), [12, 50]);
  assert.deepEqual(next(11, 50, 4), [12, 50]);
  assert.deepEqual(next(12, 50, 1), [12, 50]);
  assert.deepEqual(next(12, 50, 2), [8, 55]);
  assert.deepEqual(next(12, 20, 2), [12, 20]); // 25% jump: wait
  assert.deepEqual(next(12, 20, 4), [5, 25]);
});

test('nothing left means lighter, or fewer reps at the lightest weight', () => {
  assert.deepEqual(next(10, 30, 0), [12, 25]);
  assert.deepEqual(next(10, 5, 0), [8, 5]);
});

test('time away: no increase, then lighter, never heavier or below nothing', () => {
  assert.deepEqual(next(12, 50, 4, 15), [12, 50]);
  assert.deepEqual(next(12, 50, 4, 22), [10, 45]);
  assert.deepEqual(next(12, 100, 2, 90), [10, 85]);
  assert.deepEqual(next(12, 20, 2, 22), [10, 20]); // 5% of 20 is no dumbbell, so just fewer reps
  assert.deepEqual(next(12, 5, 2, 90), [10, 5]);
  assert.deepEqual(next(12, 3, 2, 90), [10, 3]);
});

test('an entry from before reps left was asked repeats', () => assert.deepEqual(next(12, 30, undefined), [12, 30]));

test('free lifts are kept by name, whatever the capitals, latest first', () => {
  const lift = (name, d, kind = 'push') => workoutEvent({ kinds: [kind], place: 'onelife', at: new Date(now - d * 864e5), details: { lift: name, sets: 3, reps: 8, weight_lb: 40, reps_in_reserve: 2 } });
  const log = [lift('Cable fly', 9), lift('Lat pulldown', 5, 'pull'), lift('cable fly', 2), did('db_curl', 1)];
  assert.deepEqual(liftsUsed(log).map((m) => [m.name, m.kind]), [['cable fly', 'push'], ['Lat pulldown', 'pull']]);
  assert.equal(lastOf(freeLift('CABLE FLY', 'push'), log), log[2]);
  assert.ok(isFree(log[0]));
  assert.equal(labelOf(log[0]), 'Cable fly');
});

const bench = (inputs = {}, daysAgo = 0) => ({ test: 'db_bench_5', at: new Date(now - daysAgo * 864e5).toISOString(), inputs: { weight_lb: 60, reps: 5, reps_in_reserve: 2, ...inputs } });
const move = (id) => MOVES.find((m) => m.id === id);

test('a test and its warm-ups take sets off later work on the same muscles', () => {
  const press = move('cable_triceps_press');
  assert.deepEqual(trimSets(press, 3, [bench()], now).sets, 2); // no tap: the 3 suggested warm-ups count
  assert.equal(trimSets(press, 3, [bench({ warmup_sets: 0 })], now), null);
  assert.equal(trimSets(press, 5, [bench({ warmup_sets: 5 })], now).sets, 4);
  assert.equal(trimSets(freeLift('Cable fly', 'push'), 5, [bench({ warmup_sets: 5 })], now).sets, 2);
  assert.match(trimSets(press, 3, [bench()], now).why, /2 sets instead of 3.*dumbbell bench/);
});

test('other muscles, other days and short sessions are left alone', () => {
  assert.equal(trimSets(curl, 3, [bench({ warmup_sets: 5 })], now), null);
  assert.equal(trimSets(move('cable_triceps_press'), 3, [bench({}, 1)], now), null);
  assert.equal(trimSets(freeLift('Cable fly', 'push'), 1, [bench()], now), null);
  assert.equal(trimSets(freeLift('Leg press', 'legs'), 3, [{ test: 'row_2k', at: now.toISOString(), inputs: {} }], now), null);
});

test('a shortened day does not lower the usual sets', () => {
  assert.equal(suggest(curl, { ...set(10, 30, 2), sets: 2, usual_sets: 3 }, now).sets, 3);
});

test('a cable or machine starts fresh at each place, dumbbells carry over', () => {
  const log = [did('cable_crunch', 3), did('db_curl', 3)];
  assert.equal(lastHere(move('cable_crunch'), log, 'home'), null);
  assert.equal(lastHere(move('cable_crunch'), log, 'onelife'), log[0]);
  assert.equal(lastHere(move('db_curl'), log, 'onelife'), log[1]);
});

test('the reverse hyper is only picked where there is one, and never after the trap bar', () => {
  const only = (tests, place) => movesFor({ moves: MOVES.filter((m) => m.id === 'reverse_hyper'), workouts: [], settings: {}, place, tests: tests.map(testById), now }).length;
  assert.deepEqual([only([], 'onelife'), only([], 'home'), only(['trapbar_5'], 'onelife')], [1, 0, 0]);
});

test('a whole workout on any day is six moves for different lifts', () => {
  const got = movesFor({ moves: MOVES, workouts: [did('db_curl', 1)], settings: {}, place: 'onelife', tests: [], count: FULL_SESSION, now });
  assert.equal(new Set(got.map((m) => m.system)).size, 6);
  assert.ok(!got.some((m) => m.system === 'curl'));
});

test('body weight moves need no weight and climb in reps', () => {
  const crunch = MOVES.find((m) => m.id === 'ghd_situp');
  const next = (reps, reps_in_reserve, weight_lb) => { const s = suggest(crunch, { at: new Date(now - 3 * 864e5).toISOString(), sets: 2, reps, reps_in_reserve, weight_lb }, now); return [s.sets, s.reps, s.weight]; };
  assert.equal(suggest(crunch, null, now), null);
  assert.deepEqual(next(8, 4), [2, 9, 0]);
  assert.deepEqual(next(8, 2), [2, 8, 0]);
  assert.deepEqual(next(8, 0), [2, 6, 0]);
  assert.deepEqual(next(15, 4, 10), [2, 6, 15]);
});

test('GHD sit-ups come every other time abs come up, and the machine crunch only when asked for', () => {
  const abs = MOVES.filter((m) => m.system === 'abs' && mainMuscles(m).join() === 'abs');
  const next = (...log) => movesFor({ moves: abs, workouts: log, settings: {}, place: 'onelife', tests: [], now }).map((m) => m.id);
  assert.deepEqual(next(), ['ghd_situp']);
  assert.deepEqual(next(did('ghd_situp', 5)), ['cable_crunch']);
  assert.deepEqual(next(did('ghd_situp', 10), did('machine_crunch', 5)), ['ghd_situp']);
});

test('a light move taken to its limit drops to reps that leave 4', () => {
  const s = suggest(MOVES.find((m) => m.id === 'cable_external_rotation'), { at: new Date(now - 3 * 864e5).toISOString(), sets: 2, reps: 12, weight_lb: 2.5, reps_in_reserve: 0 }, now);
  assert.deepEqual([s.sets, s.reps, s.weight], [2, 8, 2.5]);
});

const star = (...ids) => ({ stars: Object.fromEntries(ids.map((id) => [id, { on: true, at: '2026-12-29T00:00:00Z' }])) });
test('the long list is only recommended from once an exercise is starred', () => {
  const many = (settings) => movesFor({ moves: MOVES, workouts: [], settings, place: 'onelife', tests: [], count: 12, now });
  assert.ok(MOVES.filter((m) => m.more).length > 100);
  assert.ok(many({}).every((m) => !m.more && !m.onRequest));
  assert.ok(many(star('one_arm_db_row')).some((m) => m.id === 'one_arm_db_row'));
  assert.ok(!inRotation(move('plank'), { stars: { plank: { on: false, at: 'x' } } }) && inRotation(move('plank'), star('plank')));
});

test('a star wins between moves for the same muscle, never over a tired one, and never leaves a main muscle out', () => {
  const go = (ids, settings, log = []) => movesFor({ moves: MOVES.filter((m) => ids.includes(m.id)), workouts: log, settings, place: 'onelife', tests: [], now }).map((m) => m.id);
  // GHD sit-ups every time once starred, even right after the last ones, as long as abs have recovered.
  assert.deepEqual(go(['ghd_situp', 'cable_crunch'], star('ghd_situp'), [did('ghd_situp', 5)]), ['ghd_situp']);
  assert.deepEqual(go(['ghd_situp', 'cable_crunch'], star('ghd_situp'), [{ ...did('ghd_situp', 0), at: new Date(now - 24 * 36e5).toISOString(), sets: 6, reps_in_reserve: 0 }]), []);
  // A hip thrust is for the glutes alone, so it can't stand in for the reverse hyper's lower back.
  assert.equal(go(['reverse_hyper', 'hip_thrust'], star('hip_thrust')).includes('reverse_hyper'), true);
  assert.deepEqual(go(['db_shrug', 'tbar_shrug'], star('db_shrug')), ['db_shrug']);
});

test('over 6 weeks with a dozen stars, every main muscle still gets work', () => {
  const settings = star('ghd_situp', 'hip_thrust', 'leg_extension', 'db_bench', 'one_arm_db_row', 'db_curl', 'machine_crunch', 'dip', 'plank', 'pullup', 'hack_squat', 'lat_pullover');
  let log = [];
  for (let d = 42; d > 0; d -= 2) {
    const day = new Date(now - d * 864e5);
    log = [...log, ...[...movesFor({ moves: MOVES, workouts: log, settings, place: 'onelife', tests: [], now: day }), ...lightFor({ moves: MOVES, workouts: log, settings, place: 'onelife', between: 1, now: day })].map((m) => workoutEvent({ kinds: [m.id], place: 'onelife', at: day, details: { sets: m.sets, reps: 10, reps_in_reserve: 3 } }))];
  }
  const worked = new Set(log.flatMap((w) => mainMuscles(MOVES.find((m) => m.id === w.kinds[0]))));
  for (const g of Object.keys(GROUPS)) assert.ok(worked.has(g), g);
});

test('holds are logged in seconds and climb 5 at a time', () => {
  const next = (seconds, seconds_in_reserve, weight_lb) => { const s = suggest(move('plank'), { at: new Date(now - 3 * 864e5).toISOString(), sets: 3, seconds, seconds_in_reserve, weight_lb }, now); return [s.reps, s.weight]; };
  assert.deepEqual([next(30, 20), next(30, 10), next(30, 0), next(60, 20)], [[35, 0], [30, 0], [20, 0], [20, 5]]);
  assert.deepEqual(next(30, 15, 40), [35, 40]);
});

test('every muscle has an exercise mainly for it, and one the app picks by itself', () => {
  const part = (g) => Object.values(HEADS).find((p) => p.includes(g)) ?? [g];
  for (const g of Object.keys(GROUPS)) {
    assert.ok(MOVES.some((m) => mainMuscles(m).includes(g) && mainMuscles(m).every((x) => part(g).includes(x))), `${g} on its own`);
    assert.ok(MOVES.some((m) => inRotation(m, {}) && mainMuscles(m).includes(g)), `${g} by itself`);
  }
  for (const m of [...TESTS, ...MOVES]) for (const g of Object.keys(m.muscles)) assert.ok(g in GROUPS, `${m.id} ${g}`);
});

test('small muscles come between sets: never in a slot, never one the day already works, two at most', () => {
  const extras = (o = {}) => lightFor({ moves: MOVES, workouts: [], settings: {}, place: 'onelife', between: 2, now, ...o }).filter((m) => m.between);
  assert.equal(extras().length, 2);
  assert.equal(extras({ between: 0 }).length, 0);
  assert.ok(!pick([]).some((id) => move(id).between));
  const only = (id, o) => extras({ moves: [move(id)], ...o }).length;
  assert.equal(only('db_tib_raise', { workouts: [did('db_tib_raise', 2), did('db_tib_raise', 4)] }), 0); // two days already
  assert.equal(only('copenhagen_plank', { workouts: [did('copenhagen_plank', 2)], picks: [move('goblet_squat')] }), 0);
  assert.equal(only('copenhagen_plank', { workouts: [did('copenhagen_plank', 2)] }), 1);
});

test('old workouts count for the newly tracked muscles', () => {
  const sets = muscleSets([], [did('goblet_squat', 1), did('lat_pulldown', 1), did('db_shrug', 1)], now);
  assert.deepEqual([sets.adductors, sets.trapsLower, sets.trapsUpper], [1.5, 1.5, 3]);
});

test('everything the app picks at the gym can get heavier, and body weight moves take added weight at the top', () => {
  const stuck = MOVES.filter((m) => inRotation(m, {}, 'onelife') && m.bodyweight && !m.weightOn).map((m) => m.id);
  assert.deepEqual(stuck, ['ab_roller']);
  const next = (id, reps, reps_in_reserve, weight_lb) => { const s = suggest(move(id), { at: new Date(now - 3 * 864e5).toISOString(), sets: 2, reps, reps_in_reserve, weight_lb }, now); return [s.reps, s.weight]; };
  assert.deepEqual([next('pushup', 25, 2), next('pushup', 25, 2, 10), next('pushup', 10, 0, 10)], [[8, 5], [8, 15], [10, 5]]);
  assert.deepEqual([next('neck_curl', 20, 3), next('neck_curl', 20, 4), next('neck_curl', 12, 4, 2.5)], [[20, 0], [8, 2.5], [13, 2.5]]);
  assert.deepEqual(next('ab_roller', 12, 3), [12, 0]);
});
