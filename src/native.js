// What the iPhone app (ios/) can do that a web page can't: reminders, a tap you feel, a screen that stays on, and the
// share sheet. In a browser there's no bridge and every call here does nothing.
import { localDay } from './rotation.js';

const port = () => globalThis.webkit?.messageHandlers?.native;
export const hasNative = () => Boolean(port());

// Resolves to the app's answer, or null in a browser or an older build of the app.
async function call(message) {
  try { return (await port()?.postMessage(message)) ?? null; } catch { return null; }
}

export const haptic = (kind) => call({ do: 'haptic', kind }); // 'success', 'tap', or 'tick' for one notch of a dial
// Hold to talk. listen answers 'on', 'denied' or 'failed'; heard ends it and answers { type, seconds, audio (base64) } or null.
// If the button was let go before listen answered (the first time, iOS asks), call stopListening. 60 seconds at most.
export const listen = () => call({ do: 'listen' });
export const heard = () => call({ do: 'heard' });
export const stopListening = () => call({ do: 'stopListening' });
export const keepAwake = (on) => call({ do: 'awake', on });
export const shareFile = (name, text) => call({ do: 'share', name, text });
export const askToRemind = () => call({ do: 'askToRemind' }); // true once iOS allows notifications
export const setReminders = (items) => call({ do: 'remind', items }); // replaces every reminder set before

// Updates without a reinstall (docs/updates.md). An older build of the app answers null to all of these.
export const pageStarted = () => call({ do: 'started' }); // the results this version last kept, as text
export const keepResults = (text) => call({ do: 'keep', text });
export const appVersion = () => call({ do: 'version' }); // { at, commit, ready, canGoBack }; at is '' for the installed copy
export const checkForUpdate = () => call({ do: 'checkForUpdate' }); // 'current', 'ready', 'skipped' or 'failed'
export const useUpdate = () => call({ do: 'useUpdate' });
export const goBack = () => call({ do: 'goBack' });

const MORNING = 8;
const REMIND_DAYS = 14; // the plan further out will have moved by then

// The reminders a plan calls for: the morning of each test day, and 2 days ahead of an all-out test, so there's time
// to come in rested. { id, day: 'YYYY-MM-DD', hour, title, body }, soonest first.
export function remindersFor(plan, now = new Date()) {
  const out = [];
  const add = (r, date) => {
    const at = new Date(date);
    at.setHours(MORNING, 0, 0, 0);
    if (at > now) out.push({ ...r, day: localDay(at), hour: MORNING });
  };
  for (const { date, tests } of plan) {
    if (date - now > REMIND_DAYS * 864e5) break;
    const todo = tests.filter((p) => p.status !== 'done');
    if (!todo.length) continue;
    const max = todo.find((p) => p.test.effort === 'max');
    if (max) {
      const before = new Date(date);
      before.setDate(before.getDate() - 2);
      add({ id: `rest-${localDay(date)}`, title: `${max.test.name} in 2 days`, body: 'All-out test. No hard training until then.' }, before);
    }
    add({ id: `test-${localDay(date)}`, title: 'Test day', body: todo.map((p) => p.test.name).join(' · ') }, date);
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
