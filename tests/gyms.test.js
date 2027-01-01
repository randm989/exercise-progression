import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOVES, PLACES, TESTS } from '../src/catalog.js';
import { MACHINES } from '../src/endurance.js';
import { EQUIPMENT_IDS, canDo, needsOf, placesOf, withGym, withoutGym } from '../src/gyms.js';
import { FULL_SESSION, inRotation, movesFor } from '../src/moves.js';
import { placesFor } from '../src/rotation.js';

const at = (...has) => withGym({}, { id: 'g1', name: 'Gym', has });
const move = (id) => MOVES.find((m) => m.id === id);
const session = (settings) => movesFor({ moves: MOVES, workouts: [], settings, place: settings.place, tests: [], count: FULL_SESSION });

test('every test, exercise and machine says what it takes, from the known equipment', () => {
  for (const x of [...TESTS, ...MOVES, ...MACHINES]) {
    assert.ok(needsOf(x.id), x.id);
    for (const id of needsOf(x.id).flat()) assert.ok(id === 'never' || EQUIPMENT_IDS.includes(id), `${x.id}: ${id}`);
  }
  for (const id of EQUIPMENT_IDS) assert.ok([...TESTS, ...MOVES, ...MACHINES].some((x) => needsOf(x.id).flat().includes(id)), `${id} is used by nothing`);
});

test('without gyms of your own, places come from the catalog as before', () => {
  for (const x of [...TESTS, ...MOVES]) assert.deepEqual(placesFor(x, {}), x.places);
  assert.equal(placesOf({}, PLACES), PLACES);
});

test('a gym allows what its equipment does', () => {
  assert.ok(canDo(move('goblet_squat'), ['kettlebells']) && !canDo(move('db_bench'), ['dumbbells']));
  assert.ok(canDo(move('db_bench'), ['dumbbells', 'incline']) && canDo(move('face_pull'), ['cable_pair']) && !canDo(move('cable_fly'), ['cable']));
  assert.deepEqual(placesFor(move('db_curl'), at('dumbbells')), ['g1']);
  assert.deepEqual(placesFor(move('db_curl'), at()), []);
  assert.deepEqual(placesFor(move('pushup'), at()), ['g1']);
});

test('only what the gym allows is picked, and little equipment still makes a session', () => {
  for (const has of [[], ['dumbbells'], ['barbell', 'rack', 'bench'], ['bands', 'pullup'], EQUIPMENT_IDS]) {
    const s = at(...has), picks = session(s);
    assert.ok(picks.length >= 4, `${has}: ${picks.map((m) => m.id)}`);
    for (const m of picks) assert.ok(canDo(m, has) && !m.heavy, `${has}: ${m.id}`);
  }
  assert.ok(!inRotation(move('bb_bench'), {}, 'onelife'), 'the catalog gym keeps its own regulars');
});

test('gyms are added, changed and removed, and unknown equipment is dropped', () => {
  let s = withGym(at('dumbbells'), { id: 'g2', name: '  ', has: ['rower', 'spaceship'] });
  assert.deepEqual([s.place, s.myGyms[1]], ['g2', { id: 'g2', name: 'My gym', has: ['rower'] }]);
  s = withoutGym(s, 'g2');
  assert.deepEqual([s.place, s.myGyms.length], ['g1', 1]);
});
