import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

// A file missing from the service worker's list works at home and breaks at a gym with no signal.
test('every app file is in the offline cache list', () => {
  const root = new URL('../', import.meta.url);
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  const files = readdirSync(new URL('src', root), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.endsWith('.txt'))
    .map((f) => `${f.parentPath ?? f.path}/${f.name}`.replaceAll('\\', '/').replace(/^.*\/src\//, 'src/').replace(/\/+/g, '/'));
  assert.ok(files.length > 10);
  for (const f of files) assert.ok(sw.includes(`'${f}'`), `${f} is not in sw.js FILES`);
});

// Runs sw.js's fetch handler with a stand-in network and cache; the wait for a slow network is instant here.
async function serve(network) {
  const handlers = {}, stored = [];
  vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), {
    self: { addEventListener: (name, fn) => { handlers[name] = fn; } }, location: { origin: 'https://app' }, URL, Promise,
    setTimeout: (fn) => setTimeout(fn, 20), Response: { error: () => 'error' }, fetch: network,
    caches: { match: async () => 'saved', open: async () => ({ put: async (req, res) => stored.push(res) }) },
  });
  let answer; const after = [];
  handlers.fetch({ request: { method: 'GET', url: 'https://app/src/app.js' }, respondWith: (p) => { answer = p; }, waitUntil: (p) => after.push(p) });
  return { answer: await answer, stored, after: () => Promise.all(after) };
}
const page = (ok) => ({ ok, name: 'fresh', clone() { return 'copy'; } });

test('offline and one-bar signal both open the saved copy; a late answer is kept for next time', async () => {
  assert.equal((await serve(async () => { throw new Error('offline'); })).answer, 'saved');
  let arrive;
  const slow = await serve(() => new Promise((r) => { arrive = r; }));
  assert.equal(slow.answer, 'saved');
  arrive(page(true));
  await slow.after();
  assert.deepEqual(slow.stored, ['copy']);
});

test('online serves the network, and an error page is never saved', async () => {
  assert.equal((await serve(async () => page(true))).answer.name, 'fresh');
  const bad = await serve(async () => page(false));
  await bad.after();
  assert.deepEqual(bad.stored, []);
});
