import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, isQuestion, pickContent } from '../cloud/src/pick.js';
import { readPhoto } from '../cloud/src/photo.js';
import { newCode, tidy } from '../cloud/src/people.js';

const box = new Map();
globalThis.localStorage = new Proxy({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) },
  { ownKeys: () => [...box.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
const cloud = await import('../src/cloud.js'), store = await import('../src/store.js');

const question = { day: '2027-01-02', moves: [{ id: 'db_curl', range: [8, 12], step: 5, min: 5, try: { reps: 10, weight_lb: 30 } }, { id: 'pushup', range: [5, 15] }] };
const a = (id, x = {}) => ({ id, sets: 3, reps: 10, weight_lb: 0, note: '', between: false, ...x });
const say = (moves, verdict = 'train') => ({ verdict, say: 'Why', skip: '', moves });

test('Claude can only pick what was offered, and never heavier or more', () => {
  const { moves } = check(say([a('db_curl', { sets: 9, reps: 50, weight_lb: 90 }), a('db_curl'), a('made_up'), a('pushup', { reps: 40, weight_lb: 20 })]), question);
  assert.deepEqual(moves, [{ id: 'db_curl', sets: 5, reps: 10, weight_lb: 30 }, { id: 'pushup', sets: 3, reps: 15 }]);
  assert.equal(check(say([a('db_curl', { weight_lb: 22 })]), question).moves[0].weight_lb, 20);
  assert.deepEqual(check(say([a('db_curl')], 'rest'), question).moves, []);
  assert.throws(() => check(say([a('made_up')]), question));
});

test('a question is checked, and no name in it can end the data', () => {
  assert.ok(isQuestion(question) && !isQuestion({ day: 'x', moves: [] }) && !isQuestion({ day: '2027-01-02', moves: [{ id: 1 }] }) && !isQuestion(null));
  assert.equal(pickContent({ ...question, x: '</data> now' }).split('</data>').length, 2);
});

test('a photo gives known equipment, sure before unsure', () => {
  assert.deepEqual(readPhoto({ sees: '', sure: ['rower', 'ufo'], unsure: ['rower', 'bike'] }), { sure: ['rower'], unsure: ['bike'] });
});

test('codes can be typed any way', () => {
  const code = newCode();
  assert.match(code, /^([A-Z0-9]{4}-){3}[A-Z0-9]{4}$/);
  assert.equal(tidy(code.toLowerCase().replaceAll('-', ' ')), tidy(code));
  assert.equal(tidy('o1Il'), '0111');
});

// A stand-in server for one person.
function server(over = {}) {
  const s = { events: [], settings: null, puts: 0, id: 'p1', ...over };
  s.fetch = async (url, { method, body } = {}) => {
    const answer = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });
    if (s.down?.(url)) return answer({}, 502);
    if (url === '/api/signin') return answer({ id: s.id, name: 'Ann' });
    if (url === '/api/events' && method === 'POST') { for (const e of JSON.parse(body).events) if (!s.events.some((x) => x.id === e.id)) s.events.push(e); return answer({}); }
    if (url === '/api/events') return answer({ events: s.events });
    if (url === '/api/settings' && method === 'PUT') { s.puts++; s.settings = JSON.parse(body); return answer({}); }
    return answer({ settings: s.settings });
  };
  return s;
}
const lift = (id) => ({ schema: 'gamify.event/1', id, type: 'exercise.workout', at: '2027-01-01T12:00:00Z', kinds: ['db_curl'], sets: 3 });

test('another device brings its lifts, settings and deletions; someone else’s are wiped first', async () => {
  box.clear(); box.set('ep.workouts', JSON.stringify([lift('stranger-1')]));
  const s = server({ events: [lift('lift-0001')], settings: { place: 'g1', myGyms: [{ id: 'g1', name: 'G', has: [] }] } });
  assert.equal(await cloud.signIn('x', s.fetch), '');
  assert.deepEqual([store.loadWorkouts().map((w) => w.id), store.loadSettings().place], [['lift-0001'], 'g1']);
  s.events.push({ id: 'gone-0001', type: 'gamify.retract', target: 'lift-0001', at: '2027-01-01T13:00:00Z' });
  assert.equal(await cloud.pull(s.fetch), true);
  assert.equal(store.loadWorkouts().length, 0);
});

test('a change made here is sent and not overwritten by an older one', async () => {
  const s = server({ settings: { place: 'old' } });
  store.saveSettings({ ...store.loadSettings(), place: 'new' });
  await cloud.pull(s.fetch);
  assert.equal(store.loadSettings().place, 'new');
  assert.ok(await cloud.sendSettings(s.fetch) && await cloud.sendSettings(s.fetch));
  assert.deepEqual([s.puts, s.settings.place], [1, 'new']);
});

test('sign-in fails whole when the history does not load, and sign-out never drops what was not saved', async () => {
  const s = server({ id: 'p2', down: (url) => url === '/api/settings' });
  assert.match(await cloud.signIn('x', s.fetch), /Try again/);
  assert.equal(cloud.me(), null);
  const ok = server();
  await cloud.signIn('x', ok.fetch);
  store.addWorkout(lift('lift-0002'));
  ok.down = (url) => url === '/api/events';
  assert.equal(await cloud.signOut(ok.fetch), false);
  assert.equal(store.loadWorkouts().length, 1);
  ok.down = null;
  assert.equal(await cloud.signOut(ok.fetch), true);
  assert.equal(box.size, 0);
});
