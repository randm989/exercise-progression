// Hands-free clocks. runTimer is for hangs and holds: a 5 second lead-in to get set, then a count big enough to read from the
// bar, with a beep every 10 seconds. Tap anywhere to stop. The seconds go in the form, where they can be changed. runIntervals counts hard and easy parts down.
import { phaseAt, roundsDone } from './endurance.js';
import { haptic, keepAwake } from './native.js';

const LEAD_IN = 5;

let audio = null;
function beep(hz, ms = 120) {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = hz; o.connect(g).connect(audio.destination);
  const t = audio.currentTime;
  g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
  o.start(t); o.stop(t + ms / 1000);
}

// The full-screen face both clocks use, with sound on and the screen kept awake until close().
function face(name, hintText) {
  // Sound needs a tap to start on iOS; this runs inside one.
  try { audio ??= new (window.AudioContext ?? window.webkitAudioContext)(); audio.resume(); } catch { audio = null; }
  let lock = null, over = false;
  navigator.wakeLock?.request('screen').then((l) => { if (over) l.release(); else lock = l; }).catch(() => {});

  keepAwake(true);

  const el = document.createElement('button');
  el.type = 'button'; el.className = 'timer';
  const part = (cls, text = '') => { const s = document.createElement('span'); s.className = cls; s.textContent = text; el.append(s); return s; };
  part('t-name', name);
  const fig = part('t-fig fig'), note = part('t-note'), hint = part('t-hint', hintText);
  document.body.append(el);
  el.focus();
  return { el, fig, note, hint, close() { over = true; lock?.release(); keepAwake(false); haptic('tap'); el.remove(); } };
}

// best: seconds to beat, or null. onDone(seconds | null): null when stopped before the count began.
export function runTimer({ name, best = null, onDone }) {
  const { el, fig, note, hint, close } = face(name, 'Tap anywhere to cancel');

  const start = Date.now() + LEAD_IN * 1000;
  let shown = null, passed = false;
  const tick = () => {
    const s = Math.floor((Date.now() - start) / 1000);
    if (s === shown) return;
    shown = s;
    if (s < 0) { fig.textContent = String(-s); note.textContent = 'Get set'; beep(440); return; }
    fig.textContent = String(s);
    if (s === 0) { hint.textContent = 'Tap anywhere when you let go'; el.classList.add('live'); beep(880, 350); }
    else if (s % 10 === 0) beep(660);
    if (best && s > best && !passed) { passed = true; beep(990, 350); }
    note.textContent = best ? (s > best ? `Past your best of ${Math.round(best)} s` : `Best ${Math.round(best)} s`) : 'Seconds';
  };
  const id = setInterval(tick, 100);
  tick();
  el.addEventListener('click', () => {
    clearInterval(id);
    close();
    const s = Math.floor((Date.now() - start) / 1000);
    onDone(s >= 1 ? s : null);
  });
}

// format: { rounds, work, easy } in seconds. onDone(rounds finished), once, at the end or when stopped.
// Stopping takes two taps, so a sweaty brush of the screen doesn't end a session.
export function runIntervals({ name, format, onDone }) {
  const HINT = 'Tap twice to stop';
  const { el, fig, note, hint, close } = face(name, HINT);
  const start = Date.now() + LEAD_IN * 1000;
  const secs = () => Math.floor((Date.now() - start) / 1000);
  let shown = null, part = '', armed = 0;
  const finish = (rounds) => { clearInterval(id); clearTimeout(armed); close(); onDone(rounds); };
  const tick = () => {
    const s = secs();
    if (s === shown) return;
    shown = s;
    if (s < 0) { fig.textContent = String(-s); note.textContent = 'Get set'; beep(440); return; }
    const p = phaseAt(format, s);
    if (!p) { beep(990, 600); haptic('success'); finish(format.rounds); return; }
    const now = `${p.round}${p.hard}`;
    if (now !== part) { part = now; beep(p.hard ? 880 : 520, 400); el.classList.toggle('live', p.hard); }
    else if (p.left <= 3) beep(660);
    fig.classList.toggle('clock', p.left >= 60);
    fig.textContent = p.left >= 60 ? `${Math.floor(p.left / 60)}:${String(p.left % 60).padStart(2, '0')}` : String(p.left);
    note.textContent = `${p.hard ? 'Hard' : 'Easy'}, round ${p.round} of ${format.rounds}`;
  };
  const id = setInterval(tick, 100);
  tick();
  el.addEventListener('click', () => {
    if (armed) { finish(roundsDone(format, secs())); return; }
    hint.textContent = 'Tap again to stop';
    armed = setTimeout(() => { armed = 0; hint.textContent = HINT; }, 3000);
  });
}
