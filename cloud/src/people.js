// Who may come in. Josh invites people on /admin with ADMIN_CODE; each gets a code to type once per device, which the server swaps
// for a cookie. Codes are random (80 bits), so a plain hash is enough to keep.
import { timingSafeEqual } from 'node:crypto';
import { sha256 } from './db.js';

const COOKIE = '__Host-exercise', YEAR = 365 * 86400;
const LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ0123456789'; // 32 of them, without I, L, O and U
const MISSES_AN_HOUR = 10;

export const newCode = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => LETTERS[b % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
// As typed on a phone: any case, with or without dashes, and the letters that look like digits.
export const tidy = (code) => String(code ?? '').toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0').replace(/[^A-Z0-9]/g, '');

const ipOf = (req) => req.headers.get('CF-Connecting-IP') ?? 'local';
export async function tooManyMisses(req, db, now = Date.now()) {
  const { n } = await db.prepare('SELECT COUNT(*) AS n FROM misses WHERE ip = ? AND at > ?').bind(ipOf(req), now - 3600e3).first();
  return n >= MISSES_AN_HOUR;
}
export const missed = (req, db, now = Date.now()) => db.batch([
  db.prepare('DELETE FROM misses WHERE at < ?').bind(now - 3600e3), db.prepare('INSERT INTO misses VALUES (?, ?)').bind(ipOf(req), now)]);

const tokenOf = (req) => (req.headers.get('Cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

export async function personOf(req, db) {
  const token = tokenOf(req);
  return token ? db.prepare('SELECT p.id, p.name, p.settings FROM sessions s JOIN people p ON p.id = s.person WHERE s.token = ?').bind(await sha256(token)).first() : null;
}

// The person and a cookie for this device, or null for a wrong code.
export async function signIn(code, db) {
  const person = await db.prepare('SELECT id, name FROM people WHERE code = ?').bind(await sha256(tidy(code))).first();
  if (!person) return null;
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');
  await db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(await sha256(token), person.id, Date.now()).run();
  return { person, cookie: cookie(token, YEAR) };
}
export async function signOut(req, db) {
  const token = tokenOf(req);
  if (token) await db.prepare('DELETE FROM sessions WHERE token = ?').bind(await sha256(token)).run();
  return cookie('', 0);
}

// Everything about a person. What their questions cost stays in the month's total, under no name.
export const forget = (id, db) => db.batch([
  ...['events', 'sessions'].map((t) => db.prepare(`DELETE FROM ${t} WHERE person = ?`).bind(id)),
  db.prepare("UPDATE ai SET person = '' WHERE person = ?").bind(id), db.prepare('DELETE FROM people WHERE id = ?').bind(id)]);

export async function isAdmin(given, real) {
  if (!real || real.length < 16) return false; // not set, or too easy to guess
  return timingSafeEqual(Buffer.from(await sha256(String(given ?? ''))), Buffer.from(await sha256(real)));
}

// What the admin page can do. Codes come back only from invite and recode.
export async function admin({ do: act, id, name }, db, monthStart) {
  if (act === 'invite' || act === 'recode') {
    const code = newCode(), hash = await sha256(tidy(code));
    if (act === 'recode') { // the old code and every device signed in with it stop working
      const [done] = await db.batch([db.prepare('UPDATE people SET code = ? WHERE id = ?').bind(hash, id), db.prepare('DELETE FROM sessions WHERE person = ?').bind(id)]);
      return done.meta.changes ? { code } : null;
    }
    const called = String(name ?? '').trim().slice(0, 40);
    if (!called) return null;
    await db.prepare('INSERT INTO people (id, name, code, added) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), called, hash, Date.now()).run();
    return { code };
  }
  if (act === 'remove') { await forget(id, db); return {}; }
  if (act !== 'list') return null;
  // Counts and dates only: what someone logged is theirs.
  const { results: people } = await db.prepare(`SELECT p.id, p.name, p.added, (SELECT COUNT(*) FROM sessions s WHERE s.person = p.id) AS devices,
    (SELECT MAX(at) FROM events e WHERE e.person = p.id AND e.type <> 'exercise.pick') AS last,
    (SELECT COUNT(*) FROM ai a WHERE a.person = p.id AND a.at >= ?1) AS questions, (SELECT COALESCE(SUM(dollars), 0) FROM ai a WHERE a.person = p.id AND a.at >= ?1) AS dollars FROM people p ORDER BY p.added`).bind(monthStart).all();
  const { dollars } = await db.prepare('SELECT COALESCE(SUM(dollars), 0) AS dollars FROM ai WHERE at >= ?').bind(monthStart).first();
  return { people, dollars };
}
