// Ask the Lab v1's test run: the benchmark's development questions through v1, end to end.
//
//   node pipelines/ask-the-lab/test_run.mjs --questions lab-runs/questions.json --runs 3 \
//     --budget-neurons 5000 --out lab-runs/run.jsonl                     (needs CF_ACCOUNT_ID, CF_API_TOKEN)
//   node pipelines/ask-the-lab/test_run.mjs --questions lab-runs/questions.json --oracle --out lab-runs/oracle.jsonl
//   node pipelines/ask-the-lab/test_run.mjs --questions lab-runs/questions.json --replay lab-runs/run.jsonl --out lab-runs/replay.jsonl
//
// Each question goes through the Worker's own code (route.mjs: the router prompt, the check, the
// templated answer) with two stand-ins: the router is called through Workers AI's REST API instead of
// the Worker's AI binding, and the governed rows are a local SQLite copy of governed.sql (local-d1.mjs)
// instead of D1. --oracle answers the hand-written requests in dev_requests.json instead of calling a
// model, to show what v1 gives when the request is right. --replay answers the requests an earlier run
// recorded, with the code as it is now and no model call: the same model output, through today's checks
// and templates. The answers are written in the benchmark's
// run format, for pipelines/ask-benchmark/score.py. questions.json holds the development questions
// only (export_questions.py); the held-out ones are never in it.
//
// The run stops before a call that could pass --budget-neurons (Workers AI's free allowance is 10,000
// neurons a day, shared with the live box), and at the first HTTP or provider error.

import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { askLab, ROUTER_MAX_TOKENS } from './route.mjs';
import { buildPrompt, checkRequest, sectionsFor, PUBLISHED } from './router.mjs';
import { answer, refused } from './answer.mjs';
import { openGoverned } from './local-d1.mjs';
import { withTimeout, LIMITS, MODEL_OPTIONS, DEFAULT_WORKERS_AI_MODEL, HAIKU_MODEL } from '../ledger-api/worker.mjs';
import { actualUsage, reserveNeurons } from '../ledger-eval/cloudflare.mjs';

const argv = process.argv.slice(2);
const value = (key, fallback) => {
  const i = argv.indexOf(key);
  return i < 0 ? fallback : argv[i + 1];
};
const oracle = argv.includes('--oracle');
const replayFrom = value('--replay', '');
const offline = oracle || Boolean(replayFrom);
const replayed = replayFrom ? readFileSync(resolve(replayFrom), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
const replayHeader = replayed.find((r) => r.type === 'run');
const recorded = new Map(replayed.filter((r) => r.type === 'answer').map((r) => [`${r.question}#${r.run}`, r]));
const runs = Number(value('--runs', replayHeader ? String(replayHeader.runs) : oracle ? '1' : '3'));
const budget = Number(value('--budget-neurons', '0'));
const out = resolve(value('--out', 'lab-runs/run.jsonl'));
const only = new Set((value('--only', '') || '').split(',').map((s) => s.trim()).filter(Boolean));
const questions = JSON.parse(readFileSync(resolve(value('--questions', 'lab-runs/questions.json')), 'utf8'))
  .filter((q) => q.split === 'dev' && (!only.size || only.has(q.id)));
if (questions.some((q) => q.split !== 'dev')) throw new Error('held-out questions are never run');
if (!Number.isInteger(runs) || runs < 1 || runs > 3) throw new Error('--runs must be 1, 2 or 3');

const rates = JSON.parse(readFileSync(new URL('../ledger-eval/models.json', import.meta.url), 'utf8')).models;
const model = process.env.WORKERS_AI_MODEL ?? DEFAULT_WORKERS_AI_MODEL;
const shared = { withTimeout, LIMITS, MODEL_OPTIONS, DEFAULT_WORKERS_AI_MODEL, HAIKU_MODEL };
const sha = (s) => createHash('sha256').update(s).digest('hex');

if (!offline) {
  if (!process.env.CF_ACCOUNT_ID || !process.env.CF_API_TOKEN) throw new Error('Needs CF_ACCOUNT_ID and CF_API_TOKEN. Nothing was sent.');
  if (!rates[model]) throw new Error(`No published rates for ${model} in pipelines/ledger-eval/models.json. Nothing was sent.`);
  if (!Number.isFinite(budget) || budget <= 0 || budget > 10000) throw new Error('Give --budget-neurons, more than 0 and at most 10,000. Nothing was sent.');
}

/** Workers AI's REST API behind the Worker binding's env.AI.run, keeping each call's token counts. */
function restAI(usages) {
  return {
    async run(name, input) {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.CF_ACCOUNT_ID}/ai/run/${name}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${process.env.CF_API_TOKEN}`, 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.success === false) {
        const err = new Error(`Workers AI returned HTTP ${res.status}${body?.errors?.[0]?.message ? `: ${body.errors[0].message}` : ''}`);
        err.provider = true;
        throw err;
      }
      usages.push(body.result?.usage ?? null);
      return body.result;
    },
  };
}

/** A v1 answer in the benchmark's submit_answer shape, for score.py. */
function submitted(a) {
  if (!a) return null;
  const explanation = [a.text, a.definition ? `Definition: ${a.definition}` : '', a.source ? `Source: ${a.source}` : ''].filter(Boolean).join(' ');
  const out = { outcome: a.outcome, explanation, caveat: a.caveat ?? '', sources: a.source ? [a.source] : [] };
  if (a.outcome === 'answer') {
    if (a.rows) out.rows = a.rows.map((r) => ({ label: String(r.label), value: r.value }));
    else out.value = a.value;
    out.unit = a.unit ?? '';
  }
  if (a.detail) out.detail = a.detail;
  if (a.assumption) out.assumption = a.assumption;
  if (a.other_readings) out.other_readings = a.other_readings;
  return out;
}

const db = openGoverned();
const gold = JSON.parse(readFileSync(new URL('./dev_requests.json', import.meta.url), 'utf8')).requests;
mkdirSync(dirname(out), { recursive: true });
const header = {
  type: 'run', model: oracle ? 'oracle: dev_requests.json, no model' : replayHeader ? `replay: ${replayHeader.model}'s recorded requests, no model call` : model,
  setups: ['v1'], runs, questions: questions.length, replay_of: replayHeader?.started ?? null,
  started: new Date().toISOString().replace(/\.\d+Z$/, 'Z'), heldout: [], keys: 'questions.yaml', build: PUBLISHED.build,
  prompt_sha256: { ledger: sha(buildPrompt(['ledger'])), power: sha(buildPrompt(['power'])), both: sha(buildPrompt(['ledger', 'power'])) },
  router_max_tokens: ROUTER_MAX_TOKENS, budget_neurons: offline ? 0 : budget, dry_run: false,
};
writeFileSync(out, JSON.stringify(header) + '\n');

let spent = 0;
let calls = 0;
let stop = null; // a provider error: written to the run file, as run.py writes its stops
let budgetStop = null; // the budget: the run file simply ends, as run.py's does
outer: for (const q of questions) {
  for (let run = 1; run <= runs; run++) {
    const started = performance.now();
    const rec = { type: 'answer', question: q.id, setup: 'v1', run, kind: q.kind, split: q.split, calls: 0, cost_usd: 0, searches: 0,
      input_tokens: 0, output_tokens: 0, neurons: 0, answer: null, request: null, reply: null, sections: null, error: null, stop: null };
    if (oracle || replayFrom) {
      const before = replayFrom ? recorded.get(`${q.id}#${run}`) : null;
      if (replayFrom && !before) continue;
      const req = oracle ? gold[q.id] : before.request;
      rec.reply = before?.reply ?? null;
      rec.request = req ?? null;
      if (req) {
        const checked = checkRequest(req);
        rec.answer = submitted(checked.ok ? await answer(db, checked.plan, req, q.text) : refused(checked.message, req));
        rec.stop = 'submitted';
      } else {
        rec.error = before?.error ?? 'no request recorded';
        rec.stop = before?.stop ?? 'error';
      }
      for (const k of ['calls', 'input_tokens', 'output_tokens', 'neurons', 'sections']) if (before) rec[k] = before[k];
    } else {
      const messages = [{ role: 'system', content: buildPrompt(sectionsFor(q.text)) }, { role: 'user', content: q.text }];
      const reserve = reserveNeurons(messages, rates[model], ROUTER_MAX_TOKENS);
      if (spent + reserve > budget) {
        budgetStop = `the next call could pass the budget of ${budget} neurons (${spent.toFixed(1)} spent)`;
        break outer;
      }
      const usages = [];
      try {
        const env = { AI: restAI(usages), MODEL_PROVIDER: 'workers-ai', WORKERS_AI_MODEL: model };
        const r = await askLab(q.text, { env, db, shared });
        rec.sections = r.sections;
        rec.reply = typeof r.call.reply === 'string' ? r.call.reply : JSON.stringify(r.call.reply);
        rec.request = r.request ?? null;
        rec.answer = r.unusable ? null : submitted(r.answer);
        rec.stop = r.unusable ? 'unusable_reply' : 'submitted';
        if (r.unusable) rec.error = 'unusable reply: the model reply held no JSON request';
      } catch (err) {
        rec.error = `${err.name}: ${String(err.message).slice(0, 300)}`;
        rec.stop = 'error';
        if (err.provider || err.name === 'ModelTimeout') stop = { type: 'stop', before_first_question: calls === 0, error: rec.error };
      }
      calls += usages.length || 1;
      rec.calls = usages.length;
      for (const u of usages) {
        const used = actualUsage({ usage: u }, rates[model]);
        if (used) {
          rec.input_tokens += used.inputTokens;
          rec.output_tokens += used.outputTokens;
          rec.neurons += used.pricingDerivedNeurons;
        } else {
          rec.neurons += reserve; // no token counts: count the whole reservation as spent
        }
      }
      if (!usages.length) rec.neurons += reserve;
      spent += rec.neurons;
    }
    rec.seconds = Math.round(performance.now() - started) / 1000;
    appendFileSync(out, JSON.stringify(rec) + '\n');
    console.log(JSON.stringify({ id: q.id, run, outcome: rec.answer?.outcome ?? null, request: rec.request, neurons: Number(rec.neurons.toFixed(2)), error: rec.error }));
    if (stop) break outer;
  }
}
if (stop) appendFileSync(out, JSON.stringify(stop) + '\n');
writeFileSync(out.replace(/\.jsonl$/, '.usage.json'), JSON.stringify({ model, calls, neurons: spent, budget_neurons: budget, stopped: stop?.error ?? budgetStop }, null, 1) + '\n');
console.log(JSON.stringify({ out, questions: questions.length, runs, calls, neurons: Number(spent.toFixed(1)), stopped: stop?.error ?? budgetStop }));
process.exit(stop ? 2 : 0);
