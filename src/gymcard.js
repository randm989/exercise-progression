// The card that says what a gym has: photos read by Claude, then a list to put right by hand. The ticks are what count, so it works
// without any photo. h: app.js's element maker.
import { MOVES } from './catalog.js';
import { readPhoto } from './cloud.js';
import { EQUIPMENT, canDo, equipmentName } from './gyms.js';

const MOST_PHOTOS = 10;
const list = (ids) => ids.map((id) => equipmentName(id).toLowerCase()).join(', ');

// gym: one to change, or null for a new one. onSave({ id, name, has }), onCancel, onRemove: the last two only where they make sense.
export function gymCard(h, { gym = null, onSave, onCancel = null, onRemove = null }) {
  const has = new Set(gym?.has ?? []), boxes = new Map();
  const name = h('input', { type: 'text', maxlength: '30', placeholder: 'e.g. Downtown gym, Home', value: gym?.name ?? '', autocomplete: 'off' });
  const said = h('p', { class: 'note', role: 'status' }), count = h('p', { class: 'note' });
  const groups = EQUIPMENT.map(({ group, items }) => {
    const n = h('small', {});
    const el = h('details', { class: 'how group-of', open: false }, h('summary', {}, h('span', {}, group), n), h('div', { class: 'kinds' }, items.map((x) => {
      const box = h('input', { type: 'checkbox', checked: has.has(x.id), onchange: () => { has[box.checked ? 'add' : 'delete'](x.id); box.parentElement.classList.remove('maybe'); tally(); } });
      boxes.set(x.id, box);
      return h('label', { class: 'chip' }, box, x.label);
    })));
    return { items, n, el };
  });
  function tally() {
    for (const g of groups) { const k = g.items.filter((x) => has.has(x.id)).length; g.n.textContent = k ? `${k} here` : ''; }
    count.textContent = `${MOVES.filter((m) => canDo(m, [...has])).length} of ${MOVES.length} exercises are possible here`;
  }
  const pick = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'hidden-file', onchange: async () => {
    const files = [...pick.files].slice(0, MOST_PHOTOS), found = new Set(), unsure = new Set();
    pick.value = ''; pick.disabled = true; save.disabled = true;
    let failed = '';
    for (const [i, f] of files.entries()) {
      said.textContent = files.length > 1 ? `Claude is reading photo ${i + 1} of ${files.length}` : 'Claude is reading the photo';
      const got = await readPhoto(f);
      if (got.error) { failed = got.error; break; }
      got.sure.forEach((id) => found.add(id)); got.unsure.forEach((id) => unsure.add(id));
    }
    for (const id of found) { has.add(id); boxes.get(id).checked = true; boxes.get(id).parentElement.classList.remove('maybe'); }
    const ask = [...unsure].filter((id) => !has.has(id));
    for (const id of ask) boxes.get(id).parentElement.classList.add('maybe');
    for (const g of groups) if (g.items.some((x) => found.has(x.id) || ask.includes(x.id))) g.el.open = true;
    said.textContent = [failed, found.size ? `Found: ${list([...found])}.` : failed ? '' : 'Nothing found for certain.', ask.length ? `Not sure about: ${list(ask)}. Tick the ones that are there.` : '', found.size ? 'Check the list, since a photo can miss things.' : ''].filter(Boolean).join(' ');
    pick.disabled = false; save.disabled = false; tally();
  } });
  const save = h('button', { class: 'primary', type: 'button', onclick: () => onSave({ id: gym?.id ?? `gym-${crypto.randomUUID().slice(0, 8)}`, name: name.value, has: [...has] }) }, 'Save');
  tally();
  let sure = false;
  const remove = onRemove && h('button', { type: 'button', onclick: () => { if (sure) onRemove(); else { sure = true; remove.textContent = 'Tap again to remove it'; } } }, 'Remove this place');
  return h('section', { class: 'card workout gym-card' }, h('label', { class: 'f' }, 'Name', name),
    h('label', { class: 'secondary', role: 'button' }, 'Add photos of the equipment', pick),
    h('p', { class: 'note' }, 'A few wide shots work best. Claude reads them, and the app doesn’t keep them. Try to leave other people out.'), said,
    h('div', { class: 'all-moves' }, groups.map((g) => g.el)), count, save,
    remove || onCancel ? h('div', { class: 'links' }, remove || h('span'), onCancel ? h('button', { type: 'button', onclick: onCancel }, 'Cancel') : h('span')) : '');
}
