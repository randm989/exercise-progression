import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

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
