import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyArrival, fetchArrival, latestArrival, nextTestDay, planEvent } from '../src/shared.js';

const PLACES = { gym: 'Gym', home: 'Home' };
const now = new Date('2026-12-23T18:00:00Z');
const t = (id, places) => ({ id, places });
const day = (y, m, d) => new Date(y, m - 1, d);
const arrived = (place, at) => ({ source: 'game-nav', type: 'drive.arrived', place, at });
function memory() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}

const plan = [
  { date: day(2026, 12, 23), tests: [{ status: 'done', test: t('row', ['home', 'gym']) }] },
  { date: day(2026, 12, 25), tests: [{ status: 'due', test: t('trapbar_5', ['gym']) }, { status: 'due', test: t('hang', ['gym', 'home']) }] },
];

test('the plan names the next day with something left to do, and no test or result', () => {
  assert.deepEqual(nextTestDay(plan, {}), { next: '2026-12-25', places: ['gym', 'home'], tests: 2 });
  assert.deepEqual(nextTestDay(plan, { places: { hang: ['gym'] } }).places, ['gym']);
  assert.equal(nextTestDay([], {}), null);
});

test('a new plan event only when the plan changed', () => {
  const s = memory();
  const a = planEvent(plan, {}, now, s);
  assert.equal(a.type, 'exercise.plan');
  assert.equal(a.at, now.toISOString());
  assert.equal(planEvent(plan, {}, new Date(+now + 3600e3), s).id, a.id);
  const b = planEvent(plan.slice(1).map((d) => ({ ...d, date: day(2026, 12, 27) })), {}, now, s);
  assert.notEqual(b.id, a.id);
  assert.equal(b.next, '2026-12-27');
});

test('the newest arrival wins, and only a recent one at a known place counts', () => {
  const gym = arrived('gym', '2026-12-23T16:00:00Z');
  const home = arrived('home', '2026-12-23T17:30:00Z');
  assert.deepEqual(latestArrival([home, gym], PLACES, now), { place: 'home', at: home.at });
  assert.equal(latestArrival([gym, arrived('work', '2026-12-23T17:00:00Z')], PLACES, now), null);
  assert.equal(latestArrival([arrived('gym', '2026-12-23T14:59:00Z')], PLACES, now), null);
  assert.equal(latestArrival([arrived('gym', '2026-12-24T18:00:00Z')], PLACES, now), null);
  assert.equal(latestArrival([arrived('toString', '2026-12-23T17:00:00Z')], PLACES, now), null);
  assert.equal(latestArrival(undefined, PLACES, now), null);
});

test('no store, a refusal or a broken answer changes nothing', async () => {
  const ok = await fetchArrival('https://mac/events', PLACES, now, async (url) => {
    assert.match(url, /type=drive\.arrived&since=2026-12-23T15:00:00\.000Z$/);
    return { ok: true, json: async () => ({ events: [arrived('gym', '2026-12-23T17:00:00Z')] }) };
  });
  assert.equal(ok.place, 'gym');
  assert.equal(await fetchArrival('u', PLACES, now, async () => ({ ok: false })), null);
  assert.equal(await fetchArrival('u', PLACES, now, async () => { throw new Error('offline'); }), null);
});

test('an arrival sets the place once; a place picked by hand after it stays', () => {
  const a = { place: 'gym', at: '2026-12-23T17:00:00Z' };
  const s = applyArrival({ place: 'home' }, a);
  assert.deepEqual(s, { place: 'gym', arrivedAt: a.at });
  assert.equal(applyArrival(s, a), null);
  assert.equal(applyArrival({ place: 'home', placePickedAt: '2026-12-23T17:05:00Z' }, a), null);
  assert.equal(applyArrival({ place: 'home', placePickedAt: '2026-12-23T16:00:00Z' }, a).place, 'gym');
  assert.equal(applyArrival({ place: 'home' }, null), null);
});

test('an arrival that says which gym opens on that one, else on the name both share', () => {
  const two = { ...PLACES, onelife: 'Onelife' };
  const e = (which) => ({ ...arrived('gym', '2026-12-23T17:00:00Z'), which });
  assert.equal(latestArrival([e('onelife')], two, now).place, 'onelife');
  assert.equal(latestArrival([e('elsewhere')], two, now).place, 'gym');
  assert.equal(latestArrival([e(undefined)], two, now).place, 'gym');
  assert.equal(latestArrival([e('onelife')], PLACES, now).place, 'gym');
});
