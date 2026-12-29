// The body model must hold every muscle group the app tracks, on both sides, as its own piece with a way to lift.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GROUPS } from '../src/muscles.js';

const buf = readFileSync(new URL('../src/models/body.glb', import.meta.url));
const gltf = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString());
const parts = gltf.nodes.map((n) => n.extras);

test('every tracked muscle group has a left and a right piece that lifts', () => {
  for (const g of Object.keys(GROUPS)) {
    const sides = parts.filter((p) => p.group === g);
    assert.deepEqual(sides.map((p) => p.side).sort(), [-1, 1], g);
    for (const p of sides) assert.equal(Math.sign(p.dir[0]), p.side, `${g} lifts away from the middle`);
  }
});

test('nothing in the model is a group the app does not know', () => {
  for (const p of parts) assert.ok(p.group in GROUPS || p.group === 'bone' || p.group === 'other', p.group);
});

test('the model stays light enough for a phone and carries its credit', () => {
  assert.ok(buf.length < 1.5e6, `${buf.length} bytes`);
  assert.match(gltf.asset.copyright, /BodyParts3D/);
});

test('the skull is bare bone: the nose cartilage is not in it', () => {
  const bone = parts.find((p) => p.group === 'bone').parts;
  assert.ok(bone.includes('nasal bone') && !bone.some((n) => /nasal cartilage/.test(n)));
});
