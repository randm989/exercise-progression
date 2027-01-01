// The exercise app for other people, on Cloudflare (docs/cloud.md): the pages come from public/, and this answers /api. Everything a person
// logs is stored under their own id, taken from their cookie and never from the request.
import { askClaude, left, Limit, monthStart } from './claude.js';
import { tables } from './db.js';
import { admin, forget, isAdmin, missed, personOf, signIn, signOut, tooManyMisses } from './people.js';
import { PHOTO_SCHEMA, photoContent, readPhoto } from './photo.js';
import { check, isQuestion, pickContent, PICK_SCHEMA } from './pick.js';

const TYPES = ['exercise.benchmark', 'exercise.workout', 'gamify.retract'], PICK = 'exercise.pick'; // docs/data.md
const MOST = { json: 1.5e6, question: 120e3, photo: 2e6, settings: 200e3, event: 4000, events: 20000 };

const json = (body, status = 200, headers = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body),
  { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
const no = (status, error) => json({ error }, status);

class Bad extends Error {}
async function body(req, most) {
  if (Number(req.headers.get('Content-Length') ?? 0) > most) throw new Bad('Too large');
  const bytes = await req.arrayBuffer();
  if (bytes.byteLength > most) throw new Bad('Too large');
  return bytes;
}
async function jsonBody(req, most = MOST.json) {
  const text = new TextDecoder().decode(await body(req, most));
  try { return JSON.parse(text); } catch { throw new Bad('Not JSON'); }
}

const isEvent = (e) => e && typeof e.id === 'string' && e.id.length >= 8 && e.id.length <= 64 && TYPES.includes(e.type) && Number.isFinite(Date.parse(e.at));

// Adds what isn't there yet, in one statement. An id counts once per person, so sending the whole log again is harmless.
async function addEvents(person, list, db) {
  const rows = list.map((e) => [e.id, e.type, e.at, JSON.stringify(e)]).filter(([, , , text]) => text.length <= MOST.event);
  if (!rows.length) return;
  await db.prepare(`INSERT OR IGNORE INTO events (person, id, type, at, body) SELECT ?1, json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'), json_extract(value, '$[3]')
    FROM json_each(?2) WHERE (SELECT COUNT(*) FROM events WHERE person = ?1) < ?3`).bind(person, JSON.stringify(rows), MOST.events).run();
}

async function signedIn(req, env, ctx, path) {
  const db = env.DB, person = await personOf(req, db);
  if (!person) return no(401, 'Sign in first');
  const what = `${req.method} ${path}`;
  if (what === 'GET /api/me') return json({ id: person.id, name: person.name, picks: await left(person.id, 'pick', env), photos: await left(person.id, 'photo', env) });
  if (what === 'DELETE /api/me') { await forget(person.id, db); return json({}, 200, { 'Set-Cookie': await signOut(req, db) }); }
  if (what === 'GET /api/events') {
    const type = new URL(req.url).searchParams.get('type');
    const { results } = await db.prepare(`SELECT body FROM events WHERE person = ?1 AND (?2 IS NULL OR type = ?2) ${type === PICK ? 'ORDER BY at DESC LIMIT 5' : ''}`).bind(person.id, type).all();
    return json(`{"events":[${results.map((r) => r.body).join(',')}]}`);
  }
  if (what === 'POST /api/events') {
    const { events } = await jsonBody(req);
    if (!Array.isArray(events)) return no(400, 'No events');
    await addEvents(person.id, events.filter(isEvent), db);
    return json({});
  }
  if (what === 'GET /api/settings') return json(`{"settings":${person.settings ?? 'null'}}`);
  if (what === 'PUT /api/settings') {
    const settings = await jsonBody(req, MOST.settings);
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return no(400, 'No settings');
    await db.prepare('UPDATE people SET settings = ? WHERE id = ?').bind(JSON.stringify(settings), person.id).run();
    return json({});
  }
  if (what === 'POST /api/coach') {
    const question = await jsonBody(req, MOST.question);
    if (!isQuestion(question)) return no(400, 'Not a question');
    // Runs on when the phone locks, for as long as Cloudflare allows: the list is stored, and shows when the app opens again.
    const work = (async () => {
      const answer = check(await askClaude({ person: person.id, kind: 'pick', content: pickContent(question), schema: PICK_SCHEMA, effort: 'medium', env }), question);
      const event = { schema: 'gamify.event/1', id: crypto.randomUUID(), source: 'exercise-progression', type: PICK, at: new Date().toISOString(), day: question.day, ...answer };
      await db.prepare('INSERT INTO events (person, id, type, at, body) VALUES (?, ?, ?, ?, ?)').bind(person.id, event.id, PICK, event.at, JSON.stringify(event)).run();
      return event;
    })();
    ctx.waitUntil(work.catch(() => {}));
    return json({ result: await work });
  }
  if (what === 'POST /api/photo') {
    const type = req.headers.get('Content-Type');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) return no(415, 'Not a photo');
    return json(readPhoto(await askClaude({ person: person.id, kind: 'photo', content: photoContent(await body(req, MOST.photo), type), schema: PHOTO_SCHEMA, effort: 'low', env })));
  }
  return no(404, 'Not here');
}

async function api(req, env, ctx) {
  const { pathname: path, origin } = new URL(req.url);
  // Another site can't make a signed-in phone do things.
  if (req.method !== 'GET' && req.headers.get('Origin') !== origin) return no(403, 'Not from here');
  await tables(env.DB);
  if (req.method === 'POST' && (path === '/api/signin' || path === '/api/admin')) {
    if (await tooManyMisses(req, env.DB)) return no(429, 'Too many wrong codes. Try again in an hour.');
    const asked = await jsonBody(req, 2000);
    if (path === '/api/admin') {
      if (!await isAdmin(asked?.code, env.ADMIN_CODE)) { await missed(req, env.DB); return no(401, 'That code isn’t right.'); }
      const done = await admin(asked, env.DB, monthStart());
      return done ? json({ ...done, cap: Number(env.DOLLARS_A_MONTH) }) : no(400, 'Nothing to do');
    }
    const got = await signIn(asked?.code, env.DB);
    if (!got) { await missed(req, env.DB); return no(401, 'That code isn’t right.'); }
    return json(got.person, 200, { 'Set-Cookie': got.cookie });
  }
  if (req.method === 'POST' && path === '/api/signout') return json({}, 200, { 'Set-Cookie': await signOut(req, env.DB) });
  return signedIn(req, env, ctx, path);
}

export default {
  async fetch(req, env, ctx) {
    try {
      return await api(req, env, ctx);
    } catch (e) {
      if (e instanceof Limit) return no(429, e.message);
      if (e instanceof Bad) return no(400, e.message);
      console.error(e.name, e.status ?? '', e.message); // never what someone logged
      return no(502, 'That didn’t work. Try again in a minute.');
    }
  },
};
