// Questions to Claude, and what keeps them cheap: so many a day for each person, and so many dollars a month for everyone. Each one is
// written down before it is asked, in a single statement, so a burst of requests can't slip past either limit.
import Anthropic from '@anthropic-ai/sdk';

const MODEL = 'claude-sonnet-5-6'; // Josh: Haiku or Sonnet, no more (2026-12-06)
const IN = 2 / 1e6, OUT = 10 / 1e6; // dollars a token
const DAY = 864e5;
const LIMITS = { pick: 'PICKS_A_DAY', photo: 'PHOTOS_A_DAY' };
const GUESS = { pick: 0.05, photo: 0.03 }; // held until the real cost is known, and kept if it never is

export const monthStart = (now = new Date()) => Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);

export class Limit extends Error {}

export async function left(person, kind, env, now = Date.now()) {
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM ai WHERE person = ? AND kind = ? AND at > ?').bind(person, kind, now - DAY).first();
  return Math.max(0, Number(env[LIMITS[kind]]) - n);
}

// Claude's answer as an object that fits the schema. Throws Limit with a sentence to show, or any other error when there is no answer.
export async function askClaude({ person, kind, content, schema, effort, env }) {
  const now = Date.now(), id = crypto.randomUUID(), most = Number(env[LIMITS[kind]]);
  const held = await env.DB.prepare(`INSERT INTO ai (id, person, kind, at, dollars) SELECT ?1, ?2, ?3, ?4, ?5
    WHERE (SELECT COUNT(*) FROM ai WHERE person = ?2 AND kind = ?3 AND at > ?6) < ?7 AND (SELECT COALESCE(SUM(dollars), 0) FROM ai WHERE at >= ?8) + ?5 <= ?9`)
    .bind(id, person, kind, now, GUESS[kind], now - DAY, most, monthStart(new Date(now)), Number(env.DOLLARS_A_MONTH)).run();
  if (!held.meta.changes) {
    throw new Limit(await left(person, kind, env, now) ? 'Claude is used up for this month, for everyone.'
      : kind === 'pick' ? `That’s ${most} lists from Claude in a day, which is the limit.` : `That’s ${most} photos in a day, which is the limit.`);
  }
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined, timeout: 120e3, maxRetries: 0 });
  let r;
  try {
    r = await client.messages.create({ model: MODEL, max_tokens: 8000, output_config: { effort, format: { type: 'json_schema', schema } }, messages: [{ role: 'user', content }] });
  } catch (e) {
    // Refused before it ran, so it cost nothing and doesn't count.
    if (e instanceof Anthropic.APIError && e.status >= 400) await env.DB.prepare('DELETE FROM ai WHERE id = ?').bind(id).run();
    throw e;
  }
  const { input_tokens: i, output_tokens: o, cache_creation_input_tokens: w, cache_read_input_tokens: c } = r.usage;
  await env.DB.prepare('UPDATE ai SET dollars = ? WHERE id = ?').bind((i + (w ?? 0) * 1.25 + (c ?? 0) * 0.1) * IN + o * OUT, id).run();
  if (r.stop_reason !== 'end_turn') throw new Error(`no usable answer: ${r.stop_reason}`);
  return JSON.parse(r.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
}
