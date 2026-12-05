// Everything lives on the phone, in localStorage. Export makes a JSON backup; import merges by event id.
const EVENTS = 'ep.events';
const SETTINGS = 'ep.settings';

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function loadEvents() {
  return read(EVENTS, []);
}

export function saveEvents(events) {
  localStorage.setItem(EVENTS, JSON.stringify(events));
}

export function addEvent(event) {
  const events = loadEvents();
  events.push(event);
  saveEvents(events);
}

export function deleteEvent(id) {
  saveEvents(loadEvents().filter((e) => e.id !== id));
}

export function loadSettings() {
  return read(SETTINGS, { place: 'gym', places: {}, pins: {}, skips: {} });
}

export function saveSettings(settings) {
  localStorage.setItem(SETTINGS, JSON.stringify(settings));
}

export function mergeEvents(current, incoming) {
  const seen = new Set(current.map((e) => e.id));
  const added = incoming.filter((e) => e && e.id && e.schema && !seen.has(e.id));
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
