// The cloud copy for other people (docs/cloud.md): signing in, keeping results and settings on the server, and asking Claude there.
// The page sets window.EP_CLOUD (cloud/site/flag.js). In Josh's own app it isn't set and nothing here runs.
import { readPick } from './picks.js';
import * as store from './store.js';

export const inCloud = () => Boolean(globalThis.EP_CLOUD);
const ME = 'ep.me', SENT = 'ep.settings.sent', SETTINGS = 'ep.settings';
const ASK_MS = 150e3;

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
export const me = () => read(ME); // { id, name } of whoever is signed in on this device

// { ok, status, data }. status 0: no connection.
async function call(path, { method = 'GET', body, type = 'application/json', wait = 15e3 } = {}, fetchFn = fetch) {
  try {
    const res = await fetchFn(`/api/${path}`, { method, ...(body === undefined ? {} : { body, headers: { 'Content-Type': type } }), signal: AbortSignal.timeout(wait) });
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
  } catch { return { ok: false, status: 0, data: { error: 'No connection. Try again with a better signal.' } }; }
}

const wipe = () => { for (const k of Object.keys(localStorage)) if (k.startsWith('ep.')) localStorage.removeItem(k); };

// '' when it worked, else what to say. Anything left here by someone else is removed first.
export async function signIn(code, fetchFn = fetch) {
  const { ok, data } = await call('signin', { method: 'POST', body: JSON.stringify({ code }) }, fetchFn);
  if (!ok) return data.error ?? 'That didn’t work. Try again in a minute.';
  if (me()?.id !== data.id) wipe();
  localStorage.setItem(ME, JSON.stringify({ id: data.id, name: data.name }));
  // Without this person's settings from the server, new ones made here would be sent over them.
  if (await pull(fetchFn) === 'failed') { wipe(); return 'You’re signed in, but your history didn’t load. Try again.'; }
  return '';
}

// Sends what's here first, and stays signed in when that fails, so nothing is lost.
export async function signOut(fetchFn = fetch) {
  if (!(await store.sync('/api/events', fetchFn)).ok || !await sendSettings(fetchFn)) return false;
  if (!(await call('signout', { method: 'POST' }, fetchFn)).ok) return false;
  wipe();
  return true;
}
export async function deleteMe(fetchFn = fetch) {
  const { ok } = await call('me', { method: 'DELETE' }, fetchFn);
  if (ok) wipe();
  return ok;
}

// Settings go up when they changed here, and come down when they only changed somewhere else.
export async function sendSettings(fetchFn = fetch) {
  const now = localStorage.getItem(SETTINGS);
  if (!me() || !now || now === localStorage.getItem(SENT)) return true;
  const { ok } = await call('settings', { method: 'PUT', body: now }, fetchFn);
  if (ok) localStorage.setItem(SENT, now);
  return ok;
}

// Takes in what this person's other devices logged, changed or deleted. 'out' when this device is no longer signed in,
// 'failed' when not all of it came, else whether anything here changed.
export async function pull(fetchFn = fetch) {
  const got = await call('events', {}, fetchFn);
  if (got.status === 401) return 'out';
  const { ok, data } = await call('settings', {}, fetchFn);
  if (!got.ok || !ok || !Array.isArray(got.data.events)) return 'failed';
  const gone = new Set(got.data.events.filter((e) => e.type === 'gamify.retract').map((e) => e.target));
  const dropped = store.dropGone(gone), added = store.takeIn(got.data.events.filter((e) => !gone.has(e.id)));
  const here = localStorage.getItem(SETTINGS), theirs = data.settings ? JSON.stringify(data.settings) : null;
  const adopt = theirs && theirs !== here && (!here || here === localStorage.getItem(SENT));
  if (adopt) { localStorage.setItem(SETTINGS, theirs); localStorage.setItem(SENT, theirs); }
  return Boolean(dropped || added || adopt);
}

// Claude's list for today: { pick } as the server stored it, or { error }.
export async function askCloud(question, fetchFn = fetch) {
  const { ok, data } = await call('coach', { method: 'POST', body: JSON.stringify(question), wait: ASK_MS }, fetchFn);
  return ok && readPick(data.result) ? { pick: data.result } : { error: data.error ?? 'No answer from Claude.' };
}

// What one photo shows: { sure, unsure } equipment ids, or { error }.
export async function readPhoto(file, fetchFn = fetch) {
  let small;
  try { small = await shrink(file); } catch { return { error: 'That photo could not be opened.' }; }
  const { ok, data } = await call('photo', { method: 'POST', body: small, type: 'image/jpeg', wait: ASK_MS }, fetchFn);
  return ok ? data : { error: data.error ?? 'That didn’t work.' };
}

// As large as Claude looks at anyway. Drawing it again also leaves out where it was taken.
const LONG_SIDE = 1568;
async function shrink(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, LONG_SIDE / Math.max(img.width, img.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * scale), height: Math.round(img.height * scale) });
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('no photo'))), 'image/jpeg', 0.82));
}
