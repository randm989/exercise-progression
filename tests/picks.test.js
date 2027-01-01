import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latestPick, readPick } from '../src/picks.js';

const pick = (o = {}) => ({ schema: 'gamify.event/1', id: 'p1', type: 'exercise.pick', at: '2027-01-01T16:50:00Z', day: '2027-01-01', verdict: 'train', say: 'Legs are still tired.',
  moves: [{ id: 'reverse_pec_deck', sets: 3, reps: 12 }, { id: 'cable_triceps_press', sets: 3, reps: 12, weight_lb: 37, note: 'Same as last time' }], ...o });

test('a pick keeps the order, sets and weights, and drops what the app does not know', () => {
  const p = readPick(pick({ moves: [...pick().moves, { id: 'nope', sets: 3, reps: 10 }, { id: 'db_curl', sets: 0, reps: 10 }, { id: 'db_curl', sets: 3, reps: 10, weight_lb: -5 }] }));
  assert.deepEqual(p.moves.map((m) => [m.id, m.sets, m.reps, m.weight]), [['reverse_pec_deck', 3, 12, null], ['cable_triceps_press', 3, 12, 37], ['db_curl', 3, 10, null]]);
});

test('a pick that makes no sense is no pick', () => {
  for (const bad of [null, pick({ verdict: 'maybe' }), pick({ day: 'today' }), pick({ say: '' }), pick({ moves: [] }), pick({ at: 'x' })]) assert.equal(readPick(bad), null);
  assert.equal(readPick(pick({ verdict: 'rest', moves: [] })).verdict, 'rest');
});

test('the newest pick for the day counts, never another day’s', () => {
  const list = [pick({ id: 'b', at: '2027-01-01T18:00:00Z' }), pick({ id: 'a' }), pick({ id: 'c', day: '2027-01-02', at: '2027-01-02T10:00:00Z' })];
  assert.equal(latestPick(list, '2027-01-01').id, 'b');
  assert.equal(latestPick(list, '2027-01-03'), null);
});
