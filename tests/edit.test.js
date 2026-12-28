import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testById as T } from '../src/catalog.js';
import { editFields, editedEvent } from '../src/edit.js';

const now = new Date('2026-12-23T17:00:00');
const at = new Date('2026-12-20T18:30:00').toISOString();
const row = { id: 'r', at, place: 'home', test: 'row_2k', value: 465.2, unit: 's', inputs: { extra: true }, note: 'windy' };
const lift = { id: 'l', at, place: 'gym', test: 'trapbar_5', value: 339.2, unit: 'lb', inputs: { weight_lb: 275, reps: 5, reps_in_reserve: 2, prescribed: true } };
const machine = { id: 'm', at, place: 'gym', test: 'leg_ext_5', value: 61.7, unit: 'kg', inputs: { machine: 'Technogym', weight: 50, weight_unit: 'kg', step: 5, setup: 'seat 4', reps: 5, reps_in_reserve: 2 } };
const again = (t, e, change = {}) => editedEvent(T(t), e, e, { ...editFields(T(t), e, e, now), ...change }, { now });

test('saving without changes gives the same result, time and place under a new id', () => {
  for (const [t, e] of [['row_2k', row], ['trapbar_5', lift], ['leg_ext_5', machine]]) {
    const out = again(t, e);
    assert.deepEqual([out.at, out.place, out.value, out.unit, out.inputs, out.note], [e.at, e.place, e.value, e.unit, e.inputs, e.note]);
    assert.notEqual(out.id, e.id);
  }
});

test('a different weight is no longer the prescribed one, and the estimate follows', () => {
  const out = again('trapbar_5', lift, { weight: '225', rir: '1' });
  assert.deepEqual(out.inputs, { weight_lb: 225, reps: 5, reps_in_reserve: 1 });
  assert.equal(out.value, 270);
});

test('a machine keeps its name and unit while its jump can be put right', () => {
  assert.deepEqual(again('leg_ext_5', machine, { step: '2.5' }).inputs, { ...machine.inputs, step: 2.5 });
});

test('moving to another day lands on that day; the future and nonsense are refused', () => {
  assert.equal(new Date(again('row_2k', row, { date: '2026-12-18' }).at).getDate(), 18);
  assert.equal(again('row_2k', row, { date: '2026-12-24' }), null);
  assert.equal(again('row_2k', row, { date: '' }), null);
  assert.equal(again('row_2k', row, { sec: '75' }), null);
  assert.equal(again('trapbar_5', lift, { rir: undefined }), null);
});

test('adding a forgotten result starts from the last one but asks how it went', () => {
  const f = editFields(T('leg_ext_5'), null, machine, now);
  assert.deepEqual([f.date, f.weight, f.rir], ['2026-12-23', 50, '']);
  const out = editedEvent(T('leg_ext_5'), null, machine, { ...f, date: '2026-12-21', rir: '1' }, { place: 'gym', now });
  assert.deepEqual([out.unit, out.inputs.machine, out.inputs.prescribed], ['kg', 'Technogym', undefined]);
});

test('warm-up sets survive a correction, can be put right, and are not copied to an added result', () => {
  const warmed = { ...machine, inputs: { ...machine.inputs, warmup_sets: 3 } };
  assert.equal(again('leg_ext_5', warmed).inputs.warmup_sets, 3);
  assert.equal(again('leg_ext_5', warmed, { warm: '4' }).inputs.warmup_sets, 4);
  const added = editedEvent(T('leg_ext_5'), null, warmed, { ...editFields(T('leg_ext_5'), null, warmed, now), rir: '1' }, { place: 'gym', now });
  assert.ok(!('warmup_sets' in added.inputs));
});
