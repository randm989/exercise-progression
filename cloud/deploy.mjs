// Puts the cloud copy online: makes the database the first time, sends the code and the secrets, and checks that it answers. Run by
// .github/workflows/cloud.yml with CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, ANTHROPIC_API_KEY and ADMIN_CODE set.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

process.chdir(new URL('./', import.meta.url).pathname);
const wrangler = (args, input) => execFileSync('npx', ['wrangler', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'] });
if (process.env.ADMIN_CODE.length < 16) throw new Error('ADMIN_CODE needs at least 16 characters');

const find = () => JSON.parse(wrangler(['d1', 'list', '--json'])).find((d) => d.name === 'exercise')?.uuid;
let id = find();
if (!id) { wrangler(['d1', 'create', 'exercise']); id = find(); }
if (!id) throw new Error('No database');
const config = 'wrangler.deploy.jsonc', text = readFileSync('wrangler.jsonc', 'utf8');
if (!text.includes('"database_id": "local"')) throw new Error('wrangler.jsonc has no database_id to fill in');
writeFileSync(config, text.replace('"database_id": "local"', `"database_id": "${id}"`));

await import('./build.mjs');
const said = wrangler(['deploy', '--config', config]);
wrangler(['secret', 'bulk', '--config', config], JSON.stringify({ ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY, ADMIN_CODE: process.env.ADMIN_CODE }));

const url = said.match(/https:\/\/\S+\.workers\.dev/)?.[0];
if (!url) throw new Error('Deployed, but wrangler gave no address');
// A new address can take a minute. Signed out, the server should say so, which also means the database works.
let status = 0;
for (let i = 0; i < 12 && status !== 401; i++) {
  if (i) await new Promise((r) => setTimeout(r, 5000));
  status = await fetch(`${url}/api/me`).then((r) => r.status, () => 0);
}
if (status !== 401) throw new Error(`${url} answered ${status}, not 401`);
console.log(`Online: ${url}`);
