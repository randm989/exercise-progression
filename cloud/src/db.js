// The cloud's tables (D1). Made on the first request, so a deploy needs no separate step.
const TABLES = [
  // code: SHA-256 of the sign-in code. The code itself is shown once, to Josh, and never kept.
  'CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE, added INTEGER NOT NULL, settings TEXT)',
  'CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, person TEXT NOT NULL, at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS events (person TEXT NOT NULL, id TEXT NOT NULL, type TEXT NOT NULL, at TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (person, id)) WITHOUT ROWID',
  // One row per question to Claude. Kept when a person goes, without their id, so the month's total stays right.
  'CREATE TABLE IF NOT EXISTS ai (id TEXT PRIMARY KEY, person TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, dollars REAL NOT NULL)',
  'CREATE INDEX IF NOT EXISTS ai_at ON ai (at)',
  'CREATE TABLE IF NOT EXISTS misses (ip TEXT NOT NULL, at INTEGER NOT NULL)',
];
let ready = null;
export function tables(db) {
  ready ??= db.batch(TABLES.map((t) => db.prepare(t))).catch((e) => { ready = null; throw e; });
  return ready;
}

export async function sha256(text) {
  return Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toString('hex');
}
