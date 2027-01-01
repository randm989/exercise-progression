// Signing in to the cloud copy. An invite link carries the code after '#', which never reaches a server's log. On an iPhone the app on
// the Home Screen doesn't share Safari's sign-in, so Safari first says how to put it there, with the code to copy.
import { signIn } from './cloud.js';

const invited = () => decodeURIComponent(location.hash.match(/^#join=(.+)$/)?.[1] ?? '');
const onHomeScreen = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
let here = false; // he chose to stay in Safari

export function welcome(h, onIn) {
  const code = invited(), again = () => { const el = welcome(h, onIn); box.replaceWith(el); };
  const box = h('div', { class: 'welcome' }, h('h1', {}, 'Your workouts, picked for you'),
    h('p', { class: 'note' }, 'It learns from what you log, knows what your gym has, and suggests what to do next.'));
  if (isPhone() && !onHomeScreen() && !here) {
    const copy = h('button', { class: 'secondary', onclick: async () => { try { await navigator.clipboard.writeText(code); copy.textContent = 'Copied'; } catch { copy.textContent = 'Press and hold the code to copy it'; } } }, 'Copy the code');
    box.append(h('section', { class: 'card workout' }, h('div', { class: 'test-name' }, 'Put it on your Home Screen first'),
      h('ol', {}, code ? h('li', {}, 'Copy your code: ', h('b', { class: 'code' }, code)) : '', h('li', {}, 'Tap Share, then Add to Home Screen'), h('li', {}, 'Open Progress from there, and sign in with the code')), code ? copy : ''),
    h('div', { class: 'links' }, h('span'), h('button', { onclick: () => { here = true; again(); } }, 'Use it in Safari instead')));
    return box;
  }
  const field = h('input', { type: 'text', value: code, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'XXXX-XXXX-XXXX-XXXX' });
  const msg = h('p', { class: 'note', role: 'status' }), go = h('button', { class: 'primary', type: 'submit' }, 'Sign in');
  box.append(h('form', { class: 'card workout', onsubmit: async (e) => {
    e.preventDefault();
    go.disabled = true; msg.textContent = '';
    msg.textContent = await signIn(field.value);
    go.disabled = false;
    if (msg.textContent) return;
    history.replaceState(null, '', location.pathname);
    onIn();
  } }, h('label', { class: 'f' }, 'Your code', field), go, msg));
  return box;
}
