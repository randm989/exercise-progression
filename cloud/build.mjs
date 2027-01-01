// Puts the pages to serve in public/: the app's own files, exactly those it keeps for offline use (sw.js), and this folder's site/.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url), here = new URL('./', import.meta.url), out = new URL('public/', here);
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const files = vm.runInNewContext(`${sw.match(/const FILES = \[[\s\S]*?\];/)[0]} FILES`).filter((f) => f !== './');
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of files) cpSync(new URL(f, root), new URL(f, out));
cpSync(new URL('site/', here), out, { recursive: true });

const once = (text, a, b) => { if (text.split(a).length !== 2) throw new Error(`expected once: ${a}`); return text.replace(a, b); };
writeFileSync(new URL('index.html', out), once(readFileSync(new URL('index.html', root), 'utf8'), '  <script type="module"', '  <script src="flag.js"></script>\n  <script type="module"'));
writeFileSync(new URL('sw.js', out), once(sw, "'index.html',", "'index.html', 'flag.js',"));
