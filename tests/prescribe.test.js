import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prescribe } from '../src/prescribe.js';

const trap = { id: 'trapbar_5', kind: 'e1rm', load: { step: 5, min: 45 } };
const bench = { id: 'db_bench_5', kind: 'e1rm', perHand: true, load: { step: 5, min: 10 } };
const farmer = { id: 'farmer_hold', kind: 'hold' };
const pull = { id: 'pullups_strict', kind: 'reps' };
const now = new Date('2026-12-20T18:00:00Z');
const ago = (days) => new Date(now - days * 864e5).toISOString();
const set = (days, weight_lb, reps, reps_in_reserve) => ({ test: 'trapbar_5', at: ago(days), inputs: { weight_lb, reps, reps_in_reserve } });

test('nothing to prescribe without a baseline or a weight', () => {
  assert.equal(prescribe(trap, [], now), null);
  assert.equal(prescribe(pull, [{ test: 'pullups_strict', at: ago(3), value: 10, inputs: {} }], now), null);
});

test('progress by reps left last time', () => {
  assert.equal(prescribe(trap, [set(7, 275, 5, 2)], now).weight, 280);
  assert.equal(prescribe(trap, [set(7, 275, 5, 3)], now).weight, 285);
  assert.equal(prescribe(trap, [set(7, 275, 5, 1)], now).weight, 275);
  assert.equal(prescribe(trap, [set(7, 275, 5, 2)], now).reps, 5);
});

test('uses the latest set, not the best', () => {
  assert.equal(prescribe(trap, [set(7, 275, 5, 1), set(30, 315, 5, 1)], now).weight, 275);
});

test('a short set drops to the weight that leaves 2 in the tank', () => {
  // 300 x 3 with 1 left: e1RM 340, at 5 reps + 2 left -> 340 / (1 + 7/30) = 275.7 -> 275.
  assert.equal(prescribe(trap, [set(7, 300, 3, 1)], now).weight, 275);
});

test('time away holds then lowers the weight', () => {
  assert.equal(prescribe(trap, [set(18, 275, 5, 2)], now).weight, 275); // no increase, no cut
  assert.equal(prescribe(trap, [set(25, 300, 5, 2)], now).weight, 285); // -5%
  assert.equal(prescribe(trap, [set(50, 300, 5, 2)], now).weight, 270); // -10%
  assert.equal(prescribe(trap, [set(100, 300, 5, 2)], now).weight, 255); // -15%
  assert.match(prescribe(trap, [set(50, 300, 5, 2)], now).why, /50 days.*10% lighter/);
});

test('never below an empty bar, always a multiple of 5', () => {
  assert.equal(prescribe(trap, [set(100, 50, 5, 1)], now).weight, 45);
  assert.equal(prescribe(trap, [set(7, 137, 5, 2)], now).weight % 5, 0);
});

test('farmer hold keeps the first weight', () => {
  const h = (days, w) => ({ test: 'farmer_hold', at: ago(days), inputs: { weight_lb: w } });
  assert.equal(prescribe(farmer, [h(3, 80), h(20, 70)], now).weight, 70);
});

test('dumbbell bench steps one dumbbell size and floors at the lightest pair', () => {
  const b = (days, w, rir) => ({ test: 'db_bench_5', at: ago(days), inputs: { weight_lb: w, reps: 5, reps_in_reserve: rir } });
  // 5 lb on 60 is 8%, about 2 reps: it waits until 4 or more are left.
  assert.equal(prescribe(bench, [b(7, 60, 2)], now).weight, 60);
  assert.match(prescribe(bench, [b(7, 60, 2)], now).why, /big jump, so stay until this leaves 4 or more/);
  assert.equal(prescribe(bench, [b(7, 60, 4)], now).weight, 65);
  assert.equal(prescribe(bench, [b(7, 100, 3)], now).weight, 105);
  assert.equal(prescribe(bench, [b(100, 10, 2)], now).weight, 10);
});

// Machine tests: each machine is its own baseline, in its own unit and step.
const legExt = { id: 'leg_ext_5', kind: 'e1rm', machine: true };
const mset = (days, machine, weight, weight_unit, step, reps, reps_in_reserve, setup = '') =>
  ({ test: 'leg_ext_5', at: ago(days), inputs: { machine, weight, weight_unit, step, setup, reps, reps_in_reserve } });

test('machine: no baseline on a machine means no prescription there', () => {
  const h = [mset(7, 'Technogym', 50, 'kg', 5, 5, 2)];
  assert.equal(prescribe(legExt, h, now, 'Life Fitness'), null);
  assert.equal(prescribe(legExt, h, now, null), null);
});

test('machine: steps in the machine\'s own unit and plate size, keeps setup', () => {
  const rx = prescribe(legExt, [mset(7, 'Technogym', 50, 'kg', 5, 5, 4, 'seat 4')], now, 'Technogym');
  assert.deepEqual([rx.weight, rx.unit, rx.setup, rx.machine], [55, 'kg', 'seat 4', 'Technogym']);
  assert.match(rx.why, /50 kg left 4 or more/);
  assert.equal(prescribe(legExt, [mset(7, 'LF', 250, 'lb', 10, 5, 3)], now, 'LF').weight, 260);
});

test('machine: weights stay on a stack that starts off the step grid', () => {
  // A 15 lb top plate then 10s: 15, 25, 35 ... A short set must land on that grid, not on a multiple of 10.
  const rx = prescribe(legExt, [mset(7, 'Stack', 95, 'lb', 10, 3, 1)], now, 'Stack');
  assert.equal((rx.weight - 15) % 10, 0);
  assert.equal(prescribe(legExt, [mset(100, 'Stack', 15, 'lb', 10, 5, 1)], now, 'Stack').weight, 15);
});

test('machine: only that machine\'s sets set the weight; time away counts any machine', () => {
  const h = [mset(40, 'A', 100, 'lb', 10, 5, 4), mset(3, 'B', 60, 'kg', 5, 5, 4)];
  assert.equal(prescribe(legExt, h, now, 'A').weight, 110); // last on A was 40 days ago but the test was done 3 days ago
  assert.equal(prescribe(legExt, h, now, 'B').weight, 65);
});

test('nothing left at 5 reps, or a set cut short, always comes back lighter', () => {
  assert.equal(prescribe(trap, [set(7, 275, 5, 0)], now).weight, 260);
  assert.match(prescribe(trap, [set(7, 275, 5, 0)], now).why, /none in the tank, so lighter/);
  assert.equal(prescribe(trap, [set(7, 50, 4, 1)], now).weight, 45); // rounding alone would have kept 50
  assert.equal(prescribe(legExt, [mset(7, 'M', 40, 'kg', 5, 4, 1)], now, 'M').weight, 35);
});

test('a set stopped short with plenty left repeats, extra reps count as reps left', () => {
  assert.equal(prescribe(trap, [set(7, 275, 4, 3)], now).weight, 275);
  assert.equal(prescribe(trap, [set(7, 275, 6, 1)], now).weight, 280);
  assert.equal(prescribe(trap, [set(7, 275, 8, 1)], now).weight, 285);
});

test('the card says how much lighter the weight really is after time away', () => {
  const rx = prescribe(legExt, [mset(25, 'M', 100, 'lb', 10, 5, 1)], now, 'M');
  assert.equal(rx.weight, 100); // 5% is under one 10 lb plate
  assert.match(rx.why, /25 days.*no increase/);
});
