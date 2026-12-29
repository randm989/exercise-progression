// Prints files.json for the iPhone app: this commit and the SHA-256 of every file it needs (docs/updates.md).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const files = Object.fromEntries(git('ls-files', '--', 'index.html', 'styles.css', 'src', 'icons').split('\n')
  .map((path) => [path, createHash('sha256').update(readFileSync(path)).digest('hex')]));
console.log(JSON.stringify({ commit: git('rev-parse', 'HEAD'), at: new Date(git('log', '-1', '--format=%cI')).toISOString(), files }, null, 1));
