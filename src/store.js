// Everything lives on the phone, in localStorage. Export makes a JSON backup; import merges by event id.
// The iPhone app also sends every event to the Mac's event store (sync below); the browser copy doesn't.
import { MOVES, TESTS } from './catalog.js';
import { SOURCE, retractEvent } from './events.js';
import { knowGyms, localDay } from './rotation.js';
import { mergeStars } from './trainer.js';
import { isWorkout } from './workouts.js';

const EVENTS = 'ep.events';
const WORKOUTS = 'ep.workouts';
const SETTINGS = 'ep.settings';
const RETRACTS = 'ep.retracts';
const SYNC = 'ep.sync';
const DRAFTS = 'ep.drafts';
const PICKS = 'ep.picks'; // Claude's list for today, as it came (src/picks.js)
const IGNORED = 'ep.ignored';
const HISTORY = 'ep.history';

function read(key, fallback) {
  const raw = localStorage.getItem(key);
  try {
    return JSON.parse(raw) ?? fallback;
  } catch {
    // The next save would write over the only copy, so set it aside: the first damaged one, not later wreckage.
    try { if (!localStorage.getItem(`${key}.damaged`)) localStorage.setItem(`${key}.damaged`, raw); } catch { /* no room */ }
    return fallback;
  }
}

export function loadEvents() {
  return read(EVENTS, []);
}

export function saveEvents(events) {
  localStorage.setItem(EVENTS, JSON.stringify(events));
}

// Free workouts sit apart from results, so nothing that reads results has to know about them.
export function loadWorkouts() {
  return read(WORKOUTS, []);
}

export function addWorkout(w) {
  localStorage.setItem(WORKOUTS, JSON.stringify([...loadWorkouts(), w]));
}

export function deleteWorkout(id) {
  localStorage.setItem(WORKOUTS, JSON.stringify(loadWorkouts().filter((w) => w.id !== id)));
  localStorage.setItem(RETRACTS, JSON.stringify([...read(RETRACTS, []), retractEvent(id)]));
}

// Adds results and workouts from a backup or the Mac, skipping what's here or was deleted here. Returns how many.
export function takeIn(incoming) {
  const gone = retractedIds();
  const { events, added } = mergeEvents(loadEvents(), incoming, gone);
  const have = new Set([...loadWorkouts().map((w) => w.id), ...gone]);
  const workouts = [];
  for (const w of incoming) if (isWorkout(w) && !have.has(w.id)) { have.add(w.id); workouts.push(w); }
  saveEvents(events);
  if (workouts.length) localStorage.setItem(WORKOUTS, JSON.stringify([...loadWorkouts(), ...workouts]));
  refileGyms();
  return added + workouts.length;
}

export function addEvent(event) {
  const events = loadEvents();
  events.push(event);
  saveEvents(events);
}

export function deleteEvent(id) {
  saveEvents(loadEvents().filter((e) => e.id !== id));
  localStorage.setItem(RETRACTS, JSON.stringify([...read(RETRACTS, []), retractEvent(id)]));
}

// Puts a corrected result in the old one's place in a single write, then withdraws the old id.
export function replaceEvent(id, event) {
  saveEvents(loadEvents().map((e) => (e.id === id ? event : e)));
  localStorage.setItem(RETRACTS, JSON.stringify([...read(RETRACTS, []), retractEvent(id)]));
}

// Before Onelife was its own place everything at a gym was logged as 'gym', and on these days Josh was at Onelife. Refiled
// as any correction is: a new event, and the old id withdrawn. Finds nothing once done, so it's safe to run again.
const ONELIFE_DAYS = ['2026-12-26', '2026-12-28'];
export function refileGyms() {
  const wrong = (e) => e.place === 'gym' && ONELIFE_DAYS.includes(localDay(e.at));
  const events = loadEvents(), workouts = loadWorkouts(), old = [...events, ...workouts].filter(wrong);
  if (!old.length) return 0;
  const fix = (e) => (wrong(e) ? { ...e, id: crypto.randomUUID(), place: 'onelife' } : e);
  // Withdrawn first: stopped halfway, the next run still finds them.
  localStorage.setItem(RETRACTS, JSON.stringify([...read(RETRACTS, []), ...old.map((e) => retractEvent(e.id))]));
  saveEvents(events.map(fix));
  localStorage.setItem(WORKOUTS, JSON.stringify(workouts.map(fix)));
  return old.length;
}

// Removes what was deleted on another device (src/cloud.js). Returns how many were here.
export function dropGone(ids) {
  const events = loadEvents(), workouts = loadWorkouts(), stay = (e) => !ids.has(e.id);
  const n = [...events, ...workouts].filter((e) => !stay(e)).length;
  if (n) { saveEvents(events.filter(stay)); localStorage.setItem(WORKOUTS, JSON.stringify(workouts.filter(stay))); }
  return n;
}

// Which of the Mac's results this phone lacks, leaving out ones deleted or turned down here.
export function missingHere(results) {
  const skip = new Set([...loadEvents().map((e) => e.id), ...loadWorkouts().map((e) => e.id), ...retractedIds(), ...read(IGNORED, [])]);
  return results.filter((e) => !skip.has(e.id));
}

export function ignoreBackup(results) {
  localStorage.setItem(IGNORED, JSON.stringify([...read(IGNORED, []), ...results.map((e) => e.id)]));
}

// Every result and workout, for the iPhone app to keep a copy of outside the web view (docs/updates.md).
export function snapshot() {
  return JSON.stringify([...loadEvents(), ...loadWorkouts()]);
}

// Puts back what a copy has and this phone lost. Returns how many.
export function takeBack(text) {
  try {
    const kept = JSON.parse(text);
    return missingHere(kept).length ? takeIn(kept) : 0;
  } catch {
    return 0;
  }
}

// Sends every event and retraction; the store keeps each id once, so resending is harmless.
// shortcut: sends the whole log each time, fine for hundreds of results; send only unsent ones if it grows large.
export async function sync(url, fetchFn = fetch) {
  let ok = false;
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events: [...loadEvents(), ...loadWorkouts(), ...read(RETRACTS, [])] }),
      signal: AbortSignal.timeout(15000),
    });
    ok = res.ok;
  } catch { /* offline or Tailscale off: try again next time */ }
  const status = { at: new Date().toISOString(), ok };
  localStorage.setItem(SYNC, JSON.stringify(status));
  return status;
}

// This app's results on the Mac, for a phone that lost them (a reinstall or a new phone). Deleted ones stay out.
// [] when the Mac can't be reached. Asks for everything and filters here, so an older store answers too.
export async function fetchBackup(url, fetchFn = fetch) {
  try {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(15000) });
    const events = res.ok ? (await res.json()).events : null;
    if (!Array.isArray(events)) return [];
    const gone = new Set(events.filter((e) => e?.type === 'gamify.retract').map((e) => e.target));
    return events.filter((e) => e?.source === SOURCE && (isResult(e) || isWorkout(e)) && !gone.has(e.id));
  } catch {
    return [];
  }
}

export function syncStatus() {
  return read(SYNC, null);
}

export function loadSettings() {
  return knowGyms(read(SETTINGS, { place: 'onelife', places: {}, pins: {}, skips: {} }), [...TESTS, ...MOVES]);
}

// Whether this copy was told where its history comes from: an import, or a choice to start without one.
export const historySettled = () => Boolean(localStorage.getItem(HISTORY));
export const settleHistory = () => localStorage.setItem(HISTORY, 'yes');

// Settings from a backup, only when this phone has none of its own; replace: over the ones here.
// Stars come along either way: for each exercise the latest tap wins, whichever copy it was on.
export function adoptSettings(settings, { replace = false } = {}) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return false;
  const keep = !replace && localStorage.getItem(SETTINGS), mine = read(SETTINGS, {});
  const stars = mergeStars(mine.stars, settings.stars);
  if (keep && !Object.keys(stars).length) return false;
  saveSettings({ ...(keep ? mine : settings), ...(Object.keys(stars).length ? { stars } : {}) });
  return !keep;
}

export function setStar(id, on) {
  const s = loadSettings();
  saveSettings({ ...s, stars: { ...s.stars, [id]: { on, at: new Date().toISOString() } } });
}

export function saveSettings(settings) {
  localStorage.setItem(SETTINGS, JSON.stringify(settings));
  globalThis.dispatchEvent?.(new Event('settings-saved')); // the cloud copy sends them on (src/app.js)
}

// What's typed but not logged yet, by card, for one day. Kept so a re-render, or iOS dropping the page while you're
// lifting, doesn't lose it.
export function loadDraft(key, day) {
  const d = read(DRAFTS, null);
  return d?.day === day ? d.cards[key] ?? null : null;
}

export function loadPicks() {
  try { const l = JSON.parse(localStorage.getItem(PICKS)); return Array.isArray(l) ? l : []; } catch { return []; }
}
export function savePicks(list) {
  try { localStorage.setItem(PICKS, JSON.stringify(list)); } catch { /* no room: it's fetched again next time */ }
}

export function saveDraft(key, day, values) {
  const d = read(DRAFTS, null);
  const cards = d?.day === day ? d.cards : {};
  if (values) cards[key] = values; else delete cards[key];
  try { localStorage.setItem(DRAFTS, JSON.stringify({ day, cards })); } catch { /* no room: the form still works */ }
}

export function retractedIds() {
  return new Set(read(RETRACTS, []).map((r) => r.target));
}

// A result this app can show: another app's events, or a damaged one, would break the plan and the charts.
export function isResult(e) {
  return Boolean(e && e.id && e.schema && e.type === 'exercise.benchmark' && typeof e.test === 'string'
    && Number.isFinite(e.value) && Number.isFinite(Date.parse(e.at)));
}

// Adds the results not on file yet. Ones deleted here stay deleted.
export function mergeEvents(current, incoming, deleted = new Set()) {
  const seen = new Set([...current.map((e) => e.id), ...deleted]);
  const added = [];
  for (const e of incoming) if (isResult(e) && !seen.has(e.id)) { seen.add(e.id); added.push(e); }
  return { events: [...current, ...added], added: added.length };
}

// Ask iOS not to evict our storage. Home-screen apps usually get it; harmless if refused.
export async function askPersist() {
  if (navigator.storage?.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}
