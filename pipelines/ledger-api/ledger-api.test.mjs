import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateSql } from './validate.mjs';
import {
  handle, parseModelReply, generate, withTimeout, LIMITS, ORIGIN, RECORDED_SESSION,
  SYSTEM_PROMPT, MARGIN_FIX, QUARTER_FIX, DEFAULT_WORKERS_AI_MODEL, MODEL_OPTIONS,
} from './worker.mjs';
import { SCHEMA_SQL, buildSeedSql } from './build-sql.mjs';
import { openLedger, judgeSql, buildScorecard, matchesGold } from './score-sql.mjs';
import { buildSession } from './record-session.mjs';
import { buildLedger } from '../ask-the-ledger/ledger.mjs';
import { QUESTIONS } from '../ask-the-ledger/gold.mjs';
import { cases } from '../ledger-eval/cases.mjs';
import { scenarios } from '../ledger-eval/scenarios.mjs';
import { evaluateSql } from '../ledger-eval/scoring.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

// ---------- validator ----------
test('accepts a plain SELECT and appends LIMIT 100', () => {
  const v = validateSql("SELECT entity, SUM(amount) FROM ledger WHERE account_group = 'Revenue' GROUP BY entity;");
  assert.equal(v.ok, true);
  assert.match(v.sql, /LIMIT 100$/);
  assert.ok(!v.sql.includes(';'));
});

test('keeps an existing top-level LIMIT, and adds one when only a subquery has it', () => {
  assert.equal(validateSql('SELECT * FROM ledger LIMIT 5').sql, 'SELECT * FROM ledger LIMIT 5');
  assert.match(validateSql('SELECT * FROM (SELECT * FROM ledger LIMIT 5)').sql, /LIMIT 100$/);
});

test('accepts WITH and a CTE name', () => {
  assert.equal(validateSql('WITH t AS (SELECT entity, amount FROM ledger) SELECT entity FROM t').ok, true);
});

test('accepts the shapes a correct answer takes: one pass, scalar subqueries, joined summary CTEs', () => {
  const ok = (sql) => assert.equal(validateSql(sql).ok, true, sql);
  ok("SELECT entity, SUM(CASE WHEN account_group = 'Revenue' THEN amount ELSE 0 END) AS value FROM ledger WHERE month BETWEEN '2025-01' AND '2025-12' GROUP BY entity ORDER BY value DESC LIMIT 3");
  ok("SELECT (SELECT SUM(amount) FROM ledger WHERE account_group = 'Revenue') - (SELECT SUM(amount) FROM ledger WHERE account_group = 'Cost of sales') AS value");
  ok("WITH r AS (SELECT SUM(amount) AS v FROM ledger WHERE account_group = 'Revenue'), c AS (SELECT SUM(amount) AS v FROM ledger WHERE account_group = 'Cost of sales') SELECT ROUND(100.0 * (r.v - c.v) / r.v, 1) AS value FROM r, c");
  ok("WITH r AS (SELECT entity, SUM(amount) AS v FROM ledger WHERE account_group = 'Revenue' GROUP BY entity), c AS (SELECT entity, SUM(amount) AS v FROM ledger WHERE account_group = 'Cost of sales' GROUP BY entity) SELECT r.entity, r.v - c.v AS value FROM r JOIN c ON r.entity = c.entity");
  ok('SELECT entity FROM (SELECT entity, SUM(amount) AS v FROM ledger GROUP BY entity ORDER BY v DESC LIMIT 2) LIMIT 1');
});

test('rejects joining the ledger, even with itself, and naming a table twice in one FROM list', () => {
  for (const sql of [
    'SELECT a.entity FROM ledger a JOIN ledger b ON a.entity = b.entity',
    'SELECT COUNT(*) FROM ledger a, ledger b, ledger c',
    'SELECT SUM(a.amount) FROM ledger a JOIN ledger b ON 1=1 JOIN ledger c ON 1=1',
    'WITH t AS (SELECT entity FROM ledger) SELECT COUNT(*) FROM ledger JOIN t ON 1=1',
    'WITH x AS (SELECT * FROM ledger) SELECT COUNT(*) FROM x a, x b, x c',
    'SELECT * FROM (SELECT COUNT(*) FROM ledger a, ledger b)',
  ]) assert.equal(validateSql(sql).ok, false, sql);
});

for (const [name, sql] of [
  ['negative LIMIT (returned all 1,008 rows before)', 'SELECT amount FROM ledger LIMIT -1'],
  ['LIMIT expression', 'SELECT amount FROM ledger LIMIT 50 + 1000'],
  ['LIMIT with a comma', 'SELECT amount FROM ledger LIMIT 1, 1000'],
  ['LIMIT placeholder', 'SELECT amount FROM ledger LIMIT ?'],
  ['LIMIT in scientific notation', 'SELECT amount FROM ledger LIMIT 1e3'],
  ['LIMIT in hex', 'SELECT amount FROM ledger LIMIT 0xFF'],
  ['decimal LIMIT', 'SELECT amount FROM ledger LIMIT 1.5'],
  ['LIMIT subquery', 'SELECT amount FROM ledger LIMIT (SELECT 1000)'],
  ['negative OFFSET', 'SELECT amount FROM ledger LIMIT 5 OFFSET -1'],
  ['negative LIMIT in a subquery', 'SELECT COUNT(*) FROM (SELECT amount FROM ledger LIMIT -1)'],
  ['recursive CTE', 'WITH RECURSIVE r AS (SELECT 1 AS n UNION ALL SELECT n + 1 FROM r) SELECT COUNT(*) FROM r'],
  ['set operation', 'SELECT amount FROM ledger UNION ALL SELECT amount FROM ledger'],
  ['blob allocation', 'SELECT randomblob(1000000000) FROM ledger'],
  ['string padding', "SELECT printf('%.*c', 1000000000, 'x') FROM ledger"],
  ['a query that never reads the ledger', 'SELECT 181141 AS value'],
  ['a query over 4,000 characters', `SELECT amount FROM ledger WHERE entity = '${'x'.repeat(4000)}'`],
]) {
  test(`rejects: ${name}`, () => assert.equal(validateSql(sql).ok, false));
}

test('a whole-number LIMIT keeps working at every depth, and the result is never above 100 rows', () => {
  const db = openLedger();
  try {
    for (const [sql, rows] of [
      ['SELECT amount FROM ledger', 100],
      ['SELECT amount FROM ledger LIMIT 300', 100],
      ['SELECT amount FROM ledger LIMIT 5 OFFSET 2', 5],
      ['SELECT * FROM (SELECT amount FROM ledger LIMIT 5)', 5],
    ]) {
      const v = validateSql(sql);
      assert.equal(v.ok, true, sql);
      assert.equal(db.prepare(v.sql).all().length, rows, sql);
    }
  } finally {
    db.close();
  }
});

for (const [name, sql] of [
  ['DROP', 'DROP TABLE ledger'],
  ['second statement', 'SELECT 1 FROM ledger; DROP TABLE ledger'],
  ['second statement after SELECT only', 'SELECT 1 FROM ledger; SELECT 2 FROM ledger'],
  ['DELETE in a CTE', 'WITH x AS (DELETE FROM ledger RETURNING *) SELECT * FROM x'],
  ['INSERT', 'INSERT INTO ledger VALUES (1)'],
  ['UPDATE', 'UPDATE ledger SET amount = 0'],
  ['ATTACH', 'ATTACH DATABASE x AS y'],
  ['PRAGMA', 'PRAGMA table_info(ledger)'],
  ['REPLACE', 'REPLACE INTO ledger VALUES (1)'],
  ['table outside the schema', 'SELECT * FROM sqlite_master'],
  ['table outside the schema in a join', 'SELECT * FROM ledger JOIN users ON 1=1'],
  ['table outside the schema after a comma', 'SELECT * FROM ledger, users'],
  ['table in a subquery', 'SELECT * FROM (SELECT * FROM secrets)'],
  ['schema-qualified table', 'SELECT * FROM main.ledger'],
  ['table-valued function', 'SELECT * FROM pragma_table_info(1)'],
  ['comment', 'SELECT 1 FROM ledger -- hi'],
  ['quoted identifier', 'SELECT * FROM "users"'],
  ['not a select', 'EXPLAIN SELECT 1'],
  ['empty', '   '],
]) {
  test(`rejects: ${name}`, () => assert.equal(validateSql(sql).ok, false));
}

test('a semicolon or keyword inside a string literal is not a violation', () => {
  assert.equal(validateSql("SELECT * FROM ledger WHERE account = 'a; DROP b'").ok, true);
});

// ---------- worker ----------
function makeEnv({ rows = [{ n: 1 }], kv = {} } = {}) {
  const store = new Map(Object.entries(kv));
  const ran = [];
  return {
    ran,
    store,
    COUNTERS: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v) },
    LEDGER: { prepare: (sql) => ({ all: async () => (ran.push(sql), { results: rows }) }) },
  };
}
const NOW = () => new Date('2026-11-24T10:00:00Z');
function req(body, { origin = ORIGIN, method = 'POST', ip = '203.0.113.7' } = {}) {
  return new Request('https://ledger-api.example/', {
    method,
    headers: { Origin: origin, 'CF-Connecting-IP': ip, 'content-type': 'application/json' },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
}
function spy(reply = { sql: 'SELECT SUM(amount) AS n FROM ledger', explanation: 'Adds everything.' }) {
  const calls = [];
  return { calls, fn: async (env, q) => (calls.push(q), reply) };
}

test('another origin gets 403 and no model call', async () => {
  const g = spy();
  const res = await handle(req({ question: 'hi' }, { origin: 'https://evil.example' }), makeEnv(), { generate: g.fn, now: NOW });
  assert.equal(res.status, 403);
  assert.equal(g.calls.length, 0);
});

test('a missing Origin gets 403; localhost is allowed only in development', async () => {
  const noOrigin = new Request('https://x/', { method: 'POST', body: '{}' });
  assert.equal((await handle(noOrigin, makeEnv(), { generate: spy().fn, now: NOW })).status, 403);
  const local = () => req({ question: 'q' }, { origin: 'http://localhost:4321' });
  assert.equal((await handle(local(), makeEnv(), { generate: spy().fn, now: NOW })).status, 403);
  const env = { ...makeEnv(), ENVIRONMENT: 'development' };
  assert.equal((await handle(local(), env, { generate: spy().fn, now: NOW })).status, 200);
});

test('a question over 300 characters is rejected before any model call', async () => {
  const g = spy();
  const res = await handle(req({ question: 'x'.repeat(LIMITS.questionChars + 1) }), makeEnv(), { generate: g.fn, now: NOW });
  assert.equal(res.status, 400);
  assert.equal(g.calls.length, 0);
});

test('a third question from the same visitor on the same day gets the limit message and no model call', async () => {
  const env = makeEnv();
  const g = spy();
  for (let i = 0; i < 2; i++) assert.equal((await handle(req({ question: 'q' }), env, { generate: g.fn, now: NOW })).status, 200);
  const res = await handle(req({ question: 'q' }), env, { generate: g.fn, now: NOW });
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error, 'visitor_limit');
  assert.equal(g.calls.length, 2);
  // a different visitor, and the same visitor tomorrow, are still served
  assert.equal((await handle(req({ question: 'q' }, { ip: '198.51.100.9' }), env, { generate: g.fn, now: NOW })).status, 200);
  const tomorrow = () => new Date('2026-11-25T00:00:01Z');
  assert.equal((await handle(req({ question: 'q' }), env, { generate: g.fn, now: tomorrow })).status, 200);
});

test('after 50 questions in a day the next gets "come back tomorrow" and the recorded session link', async () => {
  const env = makeEnv({ kv: { 'g:2026-11-24': '50' } });
  const g = spy();
  const res = await handle(req({ question: 'q' }), env, { generate: g.fn, now: NOW });
  assert.equal(res.status, 429);
  const body = await res.json();
  assert.equal(body.error, 'daily_limit');
  assert.match(body.message, /tomorrow/i);
  assert.equal(body.recordedSession, RECORDED_SESSION);
  assert.equal(g.calls.length, 0);
});

test('the visitor key does not contain the IP address', async () => {
  const env = makeEnv();
  await handle(req({ question: 'q' }, { ip: '203.0.113.7' }), env, { generate: spy().fn, now: NOW });
  assert.ok([...env.store.keys()].every((k) => !k.includes('203.0.113.7')));
});

test('a request that reached the model counts even when the model fails', async () => {
  const env = makeEnv();
  const res = await handle(req({ question: 'q' }), env, { generate: async () => { throw new Error('down'); }, now: NOW });
  assert.equal(res.status, 502);
  assert.equal(env.store.get('g:2026-11-24'), '1');
});

test('bad SQL from the model never reaches D1', async () => {
  for (const sql of ['DROP TABLE ledger', 'SELECT 1 FROM ledger; DELETE FROM ledger', 'SELECT * FROM sqlite_master']) {
    const env = makeEnv();
    const res = await handle(req({ question: 'q' }), env, { generate: spy({ sql, explanation: '' }).fn, now: NOW });
    assert.equal(res.status, 422);
    assert.equal(env.ran.length, 0);
    const body = await res.json();
    assert.equal(body.sql, undefined);
  }
});

test('results are capped at 100 rows and LIMIT 100 is sent to D1', async () => {
  const rows = Array.from({ length: 250 }, (_, i) => ({ i }));
  const env = makeEnv({ rows });
  const res = await handle(req({ question: 'q' }), env, { generate: spy({ sql: 'SELECT * FROM ledger', explanation: 'x' }).fn, now: NOW });
  const body = await res.json();
  assert.equal(body.rows.length, 100);
  assert.equal(body.truncated, true);
  assert.match(env.ran[0], /LIMIT 100$/);
});

test('a declined question (sql null) runs nothing', async () => {
  const env = makeEnv();
  const res = await handle(req({ question: 'q' }), env, { generate: spy({ sql: null, explanation: 'Ambiguous.' }).fn, now: NOW });
  const body = await res.json();
  assert.equal(body.declined, true);
  assert.equal(env.ran.length, 0);
});

test('parseModelReply reads JSON inside prose and rejects junk', () => {
  assert.deepEqual(parseModelReply('Sure! {"sql": "SELECT 1", "explanation": "one"} done'), { sql: 'SELECT 1', explanation: 'one' });
  assert.equal(parseModelReply('no json here'), null);
  assert.equal(parseModelReply('{"sql": 5}'), null);
});

test('generate: Workers AI by default, Haiku when MODEL_PROVIDER says so, key only in the header', async () => {
  const seen = [];
  const env = { AI: { run: async (model, input) => (seen.push([model, input.max_tokens]), { response: '{"sql":"SELECT 1","explanation":"e"}' }) } };
  assert.equal((await generate(env, 'q')).sql, 'SELECT 1');
  assert.equal(seen[0][1], LIMITS.maxTokens);

  let call;
  const fetchFn = async (url, init) => {
    call = { url, init };
    return { ok: true, json: async () => ({ content: [{ text: '{"sql":null,"explanation":"e"}' }] }) };
  };
  const out = await generate({ MODEL_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'test-key-not-real' }, 'q', fetchFn);
  assert.equal(out.sql, null);
  assert.equal(call.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(JSON.parse(call.init.body).model, 'claude-haiku-5-5');
  assert.ok(!call.init.body.includes('test-key-not-real'));
});

// ---------- data files ----------
test('schema.sql and seed.sql match a fresh run', () => {
  assert.equal(readFileSync(join(here, 'schema.sql'), 'utf8'), SCHEMA_SQL);
  assert.equal(readFileSync(join(here, 'seed.sql'), 'utf8'), buildSeedSql());
});

test('seeded SQLite holds the 1,008 synthetic rows', () => {
  const db = openLedger();
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ledger').get().n, 1008);
});

// ---------- scorer ----------
test('hand-written reference SQL for two questions is scored as correct, a wrong one is not', () => {
  const rows = buildLedger();
  const db = openLedger(rows);
  const q = (text) => QUESTIONS.find((x) => x.text === text);
  const good = judgeSql(db, rows, q('What was total revenue in 2025?'), "SELECT SUM(amount) FROM ledger WHERE account_group='Revenue' AND month LIKE '2025-%'");
  assert.equal(good.verdict, 'correct_answer');
  const bad = judgeSql(db, rows, q('What was total revenue in 2025?'), "SELECT SUM(amount) FROM ledger WHERE account_group='Revenue'");
  assert.equal(bad.verdict, 'wrong_answer');
  const top = judgeSql(db, rows, q('Which entity had the highest revenue in 2025?'), "SELECT entity, SUM(amount) r FROM ledger WHERE account_group='Revenue' AND month LIKE '2025-%' GROUP BY entity ORDER BY r DESC LIMIT 1");
  assert.equal(top.verdict, 'correct_answer');
  assert.equal(judgeSql(db, rows, q('What was EBITDA in 2025?'), null).verdict, 'correct_refusal');
  assert.equal(judgeSql(db, rows, q('What was total revenue in 2025?'), null).verdict, 'wrongly_refused');
  assert.equal(judgeSql(db, rows, q('What was total revenue in 2025?'), 'DROP TABLE ledger').verdict, 'rejected_sql');
  assert.equal(judgeSql(db, rows, q('What was EBITDA in 2025?'), 'SELECT 1 FROM ledger').verdict, 'wrong_answer');
});

test('matchesGold needs the right row count', () => {
  assert.equal(matchesGold([{ a: 1 }, { a: 2 }], { kind: 'scalar', value: 1 }), false);
  assert.equal(matchesGold([{ l: 'x', v: 1 }], { kind: 'table', rows: [{ label: 'x', value: 1 }, { label: 'y', value: 2 }] }), false);
});

test('scorecard: not_run without queries; model errors are not counted as refusals', () => {
  const none = buildScorecard(null);
  assert.equal(none.status, 'not_run');
  assert.equal(none.questions.length, 47);
  const scored = buildScorecard(QUESTIONS.map((q) => ({ id: q.id, sql: null, error: true })));
  assert.equal(scored.summary.model_error, 47);
  assert.equal(scored.summary.right, 0);
});

test('saved scorecard and recorded session match a fresh run', () => {
  const saved = JSON.parse(readFileSync(join(root, 'data/ledger-api/scorecard.json'), 'utf8'));
  if (saved.status === 'not_run') assert.deepEqual(saved, JSON.parse(JSON.stringify(buildScorecard(null))));
  else assert.equal(saved.summary.total, 47);
  const session = JSON.parse(readFileSync(join(root, 'data/ledger-api/recorded-session.json'), 'utf8'));
  assert.deepEqual(session, JSON.parse(JSON.stringify(buildSession())));
  for (const f of ['scorecard.json', 'recorded-session.json']) {
    assert.equal(readFileSync(join(root, 'data/ledger-api', f), 'utf8'), readFileSync(join(root, 'public/data/ledger-api', f), 'utf8'));
  }
});

test('a LIMIT above 100 is lowered to 100; a smaller one is kept', () => {
  assert.equal(validateSql('SELECT * FROM ledger LIMIT 1000').sql, 'SELECT * FROM ledger LIMIT 100');
  assert.equal(validateSql('SELECT * FROM ledger LIMIT 500 OFFSET 20').sql, 'SELECT * FROM ledger LIMIT 100 OFFSET 20');
  assert.equal(validateSql('SELECT * FROM ledger LIMIT 5').sql, 'SELECT * FROM ledger LIMIT 5');
});

test('a table after a subquery in the FROM list is still checked', () => {
  assert.equal(validateSql('SELECT * FROM (SELECT 1), secrets').ok, false);
});

test('parseModelReply accepts an already-parsed object', () => {
  assert.deepEqual(parseModelReply({ sql: 'SELECT 1', explanation: 'one' }), { sql: 'SELECT 1', explanation: 'one' });
  assert.deepEqual(parseModelReply({ sql: null, explanation: 'no' }), { sql: null, explanation: 'no' });
  assert.equal(parseModelReply({ sql: 5 }), null);
  assert.equal(parseModelReply(undefined), null);
});

test('parseModelReply reads JSON inside a code fence', () => {
  assert.deepEqual(parseModelReply('```json\n{"sql": "SELECT 1", "explanation": "x"}\n```'), { sql: 'SELECT 1', explanation: 'x' });
});

test('parseModelReply accepts raw line breaks inside the sql string', () => {
  const reply = '{\n  "sql": "SELECT SUM(amount)\nFROM ledger\nWHERE entity = \'North Hub\'",\n  "explanation": "Total."\n}';
  assert.deepEqual(parseModelReply(reply), { sql: "SELECT SUM(amount)\nFROM ledger\nWHERE entity = 'North Hub'", explanation: 'Total.' });
});

test('parseModelReply skips braces in prose before the JSON', () => {
  assert.deepEqual(parseModelReply('Using {entity} filters: {"sql": "SELECT 1", "explanation": "x"}'), { sql: 'SELECT 1', explanation: 'x' });
});

test('parseModelReply keeps braces that sit inside strings', () => {
  assert.deepEqual(parseModelReply('{"sql": "SELECT 1", "explanation": "uses {a} and }"}'), { sql: 'SELECT 1', explanation: 'uses {a} and }' });
});

test('parseModelReply returns null for a reply cut off at the token limit', () => {
  assert.equal(parseModelReply('{"sql": "SELECT SUM(amount) FROM ledger WHERE'), null);
});

// ---------- the live model ----------
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

test("the live call is the benchmark's best setup: Qwen 3.8 27B, thinking off, temperature 0, 400 tokens", async () => {
  const seen = [];
  const env = { AI: { run: async (model, input) => (seen.push({ model, input }), { response: '{"sql":"SELECT 1","explanation":"e"}' }) } };
  await generate(env, 'q');
  const { model, input } = seen[0];
  assert.equal(model, '@cf/qwen/qwen3.8-27b');
  assert.deepEqual(input.chat_template_kwargs, { enable_thinking: false });
  assert.equal(input.temperature, 0);
  assert.equal(input.max_tokens, 400);
  assert.deepEqual(input.messages, [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: 'q' }]);
  const config = JSON.parse(readFileSync(join(root, 'pipelines/ledger-eval/models.json'), 'utf8'));
  assert.ok(config.models[DEFAULT_WORKERS_AI_MODEL], 'the benchmark can run the live model');
  for (const [id, m] of Object.entries(config.models)) {
    assert.deepEqual(MODEL_OPTIONS[id], m.requestOptions, `${id} gets the same extra fields as in the benchmark`);
  }
});

test('the live prompt is the candidate prompt plus the two fixes, and nothing else', () => {
  const candidate = readFileSync(join(root, 'pipelines/ledger-eval/candidate-prompt.txt'), 'utf8').trim();
  assert.ok(SYSTEM_PROMPT.includes(` ${MARGIN_FIX}`) && SYSTEM_PROMPT.includes(` ${QUARTER_FIX}`));
  assert.equal(SYSTEM_PROMPT.replace(` ${MARGIN_FIX}`, '').replace(` ${QUARTER_FIX}`, ''), candidate);
});

test("queries written the way the two fixes say are right on all four benchmark ledgers, for the seven cases Qwen 3.8 missed", () => {
  const quarter = "substr(month, 1, 4) || '-Q' || ((CAST(substr(month, 6, 2) AS INTEGER) + 2) / 3)";
  assert.ok(QUARTER_FIX.includes(quarter));
  assert.ok(MARGIN_FIX.includes('CASE WHEN revenue = 0 THEN 0 ELSE ROUND(100.0 * (revenue - cost of sales) / revenue, 1) END'));
  const margin = 'CASE WHEN revenue = 0 THEN 0 ELSE ROUND(100.0 * (revenue - cost) / revenue, 1) END';
  const sums = "SUM(CASE WHEN account_group = 'Revenue' THEN amount ELSE 0 END) AS revenue, SUM(CASE WHEN account_group = 'Cost of sales' THEN amount ELSE 0 END) AS cost";
  const byEntity = (from, to) => `SELECT entity, ${sums} FROM ledger WHERE month BETWEEN '${from}' AND '${to}' GROUP BY entity`;
  const sql = {
    L05: `SELECT ${margin} AS value FROM (SELECT ${sums} FROM ledger WHERE month BETWEEN '2025-01' AND '2025-12')`,
    L12: `SELECT ${quarter} AS label, SUM(amount) AS value FROM ledger WHERE account_group = 'Revenue' AND month BETWEEN '2025-01' AND '2025-12' GROUP BY label ORDER BY label`,
    L14: `SELECT entity AS label, ${margin} AS value FROM (${byEntity('2026-01', '2026-09')}) ORDER BY value ASC, label ASC LIMIT 1`,
    L24: `SELECT entity AS label, ${margin} AS value FROM (${byEntity('2025-01', '2025-12')}) ORDER BY label`,
    L28: `SELECT ${quarter} AS label, SUM(CASE WHEN account_group = 'Revenue' THEN amount ELSE -amount END) AS value FROM ledger WHERE month BETWEEN '2026-01' AND '2026-09' GROUP BY label ORDER BY label`,
    V04: `SELECT entity AS label, ${margin} AS value FROM (${byEntity('2026-04', '2026-06')}) ORDER BY label`,
    V07: `SELECT ${margin} AS value FROM (SELECT ${sums} FROM ledger WHERE entity = 'Delta Services' AND month BETWEEN '2025-01' AND '2025-12')`,
  };
  for (const [id, query] of Object.entries(sql)) {
    const c = cases.find((x) => x.id === id);
    for (const ledger of scenarios()) assert.equal(evaluateSql(ledger.rows, c, query).verdict, 'correct_answer', `${id} on ${ledger.name}`);
  }
  // The cause the quarter fix names: SQLite's date functions read no date in 'YYYY-MM' text.
  assert.equal(openLedger().prepare("SELECT strftime('%m', '2026-03') AS m").get().m, null);
});

test('a model call that gets no reply in time is made once more; a second miss is the model_unavailable error', async () => {
  assert.equal(LIMITS.modelTimeoutMs, 30000);
  assert.equal(LIMITS.modelRetries, 1);
  const answer = { response: '{"sql":"SELECT 1","explanation":"e"}' };
  let calls = 0;
  const slowThenFast = { AI: { run: () => (++calls === 1 ? new Promise(() => {}) : Promise.resolve(answer)) } };
  assert.equal((await generate(slowThenFast, 'q', fetch, { ms: 20 })).sql, 'SELECT 1');
  assert.equal(calls, 2);

  calls = 0;
  const stuck = { AI: { run: () => (calls++, new Promise(() => {})) } };
  await assert.rejects(generate(stuck, 'q', fetch, { ms: 20 }), /no reply within 0.02 seconds/);
  assert.equal(calls, 2);

  calls = 0;
  await assert.rejects(withTimeout(() => (calls++, Promise.reject(new Error('model returned 500'))), { ms: 20 }), /500/);
  assert.equal(calls, 1, 'other errors are not retried');

  const env = makeEnv();
  const res = await handle(req({ question: 'Revenue in 2025' }), env, { generate: () => withTimeout(() => new Promise(() => {}), { ms: 20 }), now: NOW });
  assert.equal(res.status, 502);
  const body = await res.json();
  assert.equal(body.error, 'model_unavailable');
  assert.equal(body.recordedSession, RECORDED_SESSION);
  assert.deepEqual(env.ran, [], 'nothing reached the ledger');
});

test('the earlier live prompt is kept unchanged: every recorded baseline run used it or the current live prompt', () => {
  const earlier = readFileSync(join(root, 'pipelines/ledger-eval/earlier-live-prompt.txt'), 'utf8').replace(/\n$/, '');
  const runsDir = join(root, 'data/ledger-eval/runs');
  const baseline = readdirSync(runsDir).map((f) => JSON.parse(readFileSync(join(runsDir, f), 'utf8')).plan).filter((p) => p.prompt === 'baseline');
  assert.ok(baseline.filter((p) => p.promptSha256 === sha256(earlier)).length >= 4, 'runs 3, 6, 17 and 18');
  for (const p of baseline) assert.ok([sha256(earlier), sha256(SYSTEM_PROMPT)].includes(p.promptSha256), `${p.model} ${p.suite}`);
  assert.notEqual(sha256(earlier), sha256(SYSTEM_PROMPT));
});
