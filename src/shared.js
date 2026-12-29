// The shared event store (docs/data.md): what this app tells the other apps, and what it takes from them.
// Pure except for the fetch and storage passed in. Everything here is optional: no store, nothing changes.
import { SCHEMA, SOURCE } from './events.js';
import { localDay, placesFor } from './rotation.js';

const PLAN = 'ep.plan';
export const ARRIVAL_HOURS = 3; // an older arrival says nothing about where you are now

// The next day with a test still to do: { next: 'YYYY-MM-DD', places: ['onelife'], tests: 2 }, or null.
// Which tests, and every result, stay out of it.
export function nextTestDay(plan, settings) {
  for (const day of plan) {
    const todo = day.tests.filter((p) => p.status !== 'done');
    if (!todo.length) continue;
    const places = [...new Set(todo.flatMap((p) => placesFor(p.test, settings)))].sort();
    return { next: localDay(day.date), places, tests: todo.length };
  }
  return null;
}

// The exercise.plan event to send: a new one only when the next test day changed, else the one already made.
export function planEvent(plan, settings, now = new Date(), storage = localStorage) {
  let last = null;
  try { last = JSON.parse(storage.getItem(PLAN)); } catch { /* unreadable: make a new one */ }
  const next = nextTestDay(plan, settings);
  if (!next) return last;
  const same = last && last.next === next.next && last.tests === next.tests && String(last.places) === String(next.places);
  if (same) return last;
  const event = { schema: SCHEMA, id: crypto.randomUUID(), source: SOURCE, type: 'exercise.plan', at: new Date(now).toISOString(), ...next };
  storage.setItem(PLAN, JSON.stringify(event));
  return event;
}

// What Josh's trainer (Claude, reading the Mac's store) needs to plan with: scores, days of work per muscle, favorites, and the
// days he can come. A new event only when something in it changed, else null.
const STATUS = 'ep.status';
export function statusEvent(fields, now = new Date(), storage = localStorage) {
  const text = JSON.stringify(fields);
  if (storage.getItem(STATUS) === text) return null;
  storage.setItem(STATUS, text);
  return { schema: SCHEMA, id: crypto.randomUUID(), source: SOURCE, type: 'exercise.status', at: new Date(now).toISOString(), ...fields };
}

// What Josh told Claude instead of tapping here: type 'exercise.day' or 'exercise.star'. [] when the Mac can't be reached.
export async function fetchTold(url, type, fetchFn = fetch) {
  try {
    const res = await fetchFn(`${url}?type=${type}`, { signal: AbortSignal.timeout(8000) });
    return res.ok ? (await res.json()).events ?? [] : [];
  } catch { return []; }
}

export async function sendEvent(url, event, fetchFn = fetch) {
  try {
    await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events: [event] }),
      signal: AbortSignal.timeout(8000),
    });
  } catch { /* offline: it goes again next time, and the store keeps each id once */ }
}

// The newest arrival Game Nav recorded in the last ARRIVAL_HOURS, at a place this app knows, or null.
// The newest one wins even when it is somewhere else: home after the gym means you left the gym.
export function latestArrival(events, places, now = new Date()) {
  const since = +now - ARRIVAL_HOURS * 3600e3;
  const recent = (Array.isArray(events) ? events : [])
    .filter((e) => e?.source === 'game-nav' && e.type === 'drive.arrived' && Date.parse(e.at) >= since && Date.parse(e.at) <= +now + 60e3)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const last = recent.at(-1);
  // which: the gym, when the Mac was told. An arrival without it, or at one this app doesn't know, goes by place, and a plain
  // "gym" is Onelife, the only one Josh goes to.
  const place = [last?.which, last?.place === 'gym' ? 'onelife' : last?.place].find((p) => typeof p === 'string' && Object.hasOwn(places, p));
  return place ? { place, at: last.at } : null;
}

export async function fetchArrival(url, places, now = new Date(), fetchFn = fetch) {
  const since = new Date(+now - ARRIVAL_HOURS * 3600e3).toISOString();
  try {
    const res = await fetchFn(`${url}?source=game-nav&type=drive.arrived&since=${since}`, { signal: AbortSignal.timeout(8000) });
    return res.ok ? latestArrival((await res.json()).events, places, now) : null;
  } catch {
    return null; // offline, or Tailscale off
  }
}

// The settings after an arrival, or null when nothing changes. A place picked by hand after arriving wins.
export function applyArrival(settings, arrival) {
  if (!arrival || settings.arrivedAt === arrival.at) return null;
  if (settings.placePickedAt && Date.parse(settings.placePickedAt) >= Date.parse(arrival.at)) return null;
  return { ...settings, place: arrival.place, arrivedAt: arrival.at };
}
