// Josh's page: invite people, give someone a new code, remove them, and see what Claude has cost. The admin code is asked for each time
// and kept only in this page's memory.
const view = document.getElementById('view');
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
  el.append(...kids.flat().filter((k) => k !== null));
  return el;
}
let code = '';
async function send(body) {
  try {
    const res = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, ...body }) });
    return await res.json();
  } catch { return { error: 'No connection.' }; }
}
const day = (at) => (at ? new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'nothing yet');

function signIn(error = '') {
  const field = h('input', { type: 'password', autocomplete: 'current-password' });
  view.replaceChildren(h('h1', {}, 'People'), h('form', { class: 'card workout', onsubmit: (e) => { e.preventDefault(); code = field.value; list(); } },
    h('label', { class: 'f' }, 'Admin code', field), h('button', { class: 'primary' }, 'Open'), h('p', { class: 'note', role: 'status' }, error)));
}

// fresh: { name, code } just made, which can't be shown again.
async function list(fresh = null) {
  const got = await send({ do: 'list' });
  if (got.error) { signIn(got.error); return; }
  const name = h('input', { type: 'text', maxlength: '40', placeholder: 'First name', autocomplete: 'off' });
  const act = async (body, who) => { const done = await send(body); if (done.error) msg.textContent = done.error; else list(done.code ? { name: who, code: done.code } : null); };
  const msg = h('p', { class: 'note', role: 'status' });
  const twice = (label, run) => { let sure = false; const b = h('button', { class: 'link', onclick: () => { if (sure) run(); else { sure = true; b.textContent = 'Tap again'; } } }, label); return b; };
  const link = fresh && `${location.origin}/#join=${fresh.code}`;
  view.replaceChildren(h('h1', {}, 'People'),
    fresh ? h('section', { class: 'card workout' }, h('div', { class: 'test-name' }, `Send this to ${fresh.name}`), h('p', {}, link), h('p', { class: 'note' }, 'Anyone with this link can sign in as them, so send it only to them. It isn’t shown again.'),
      h('button', { class: 'primary', onclick: async (e) => { const b = e.currentTarget; try { await navigator.clipboard.writeText(link); b.textContent = 'Copied'; } catch { b.textContent = 'Press and hold the link to copy it'; } } }, 'Copy the link')) : null,
    h('p', { class: 'note' }, `Claude this month: $${got.dollars.toFixed(2)} of $${got.cap}. It stops at the limit.`),
    got.people.length ? h('div', { class: 'group' }, got.people.map((p) => h('div', { class: 'set' }, h('span', { class: 'name' }, p.name, h('br'), h('small', {}, `Last logged: ${day(p.last)} · ${p.devices} device${p.devices === 1 ? '' : 's'} · $${p.dollars.toFixed(2)}`)),
      h('span', { class: 'links' }, twice('New code', () => act({ do: 'recode', id: p.id }, p.name)), twice('Remove', () => act({ do: 'remove', id: p.id })))))) : null,
    h('form', { class: 'card workout', onsubmit: (e) => { e.preventDefault(); if (name.value.trim()) act({ do: 'invite', name: name.value }, name.value.trim()); } }, h('label', { class: 'f' }, 'Invite someone', name), h('button', { class: 'primary' }, 'Make a link'), msg));
}
signIn();
