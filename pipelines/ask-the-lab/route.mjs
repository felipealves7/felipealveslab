// Ask the Lab v1: its route on the ledger-api Worker, POST /ask-the-lab with {"question": "..."}.
//
// The same origin check and the same 50 questions a day for everyone as the live Ask the Ledger box,
// with 5 per visitor, counted apart, under keys that start with "lab:". worker.mjs passes
// its own helpers in, so the live box's code is reused, not copied, and the two modules never import
// each other.
//
// How a question flows: one model call turns it into a JSON request (router.mjs writes the prompt
// from the published lists); the request is checked against those lists and refused, with the valid
// names, if it names anything else; answer.mjs reads the governed rows from D1, runs an approved
// calculation's SQL where one is asked for, and writes the answer from templates. The model never
// writes SQL and never supplies a number.
//
// Before that, places.mjs looks for a place. A general question about one is answered from the saved
// overviews, with no model call and nothing counted; a city's state and grid region go into the prompt,
// and an answer says when a state or a region stands in for the city.

import { buildPrompt, sectionsFor, readRequest, checkRequest, PUBLISHED } from './router.mjs';
import { answer, refused, loaded, NotLoaded } from './answer.mjs';
import { findPlace, placeHint, placeNote, withoutModel, nextSteps } from './places.mjs';

export const LAB_PATH = '/ask-the-lab';
export const ROUTER_MAX_TOKENS = 300;
// Questions a visitor may ask the model in a day; the day's total for everyone is the live box's.
export const LAB_PER_VISITOR = 5;
const PREFIX = 'lab:';

const json = (body, status, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

/** The router call: the model returns the request as text. The provider switches the way worker.mjs's does. */
export async function callRouter(env, question, system, { shared, fetchFn = fetch, timing = {} }) {
  const provider = env.MODEL_PROVIDER ?? 'workers-ai';
  if (provider === 'anthropic') {
    const res = await shared.withTimeout(() => fetchFn('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: shared.HAIKU_MODEL, max_tokens: ROUTER_MAX_TOKENS, system, messages: [{ role: 'user', content: question }] }),
    }), timing);
    if (!res.ok) throw new Error(`model returned ${res.status}`);
    const data = await res.json();
    return { reply: data.content?.[0]?.text ?? null, usage: data.usage ?? null, model: shared.HAIKU_MODEL };
  }
  const model = env.WORKERS_AI_MODEL ?? shared.DEFAULT_WORKERS_AI_MODEL;
  // The model's extra fields first, so they cannot change the messages, the cap or the temperature.
  const input = {
    ...(shared.MODEL_OPTIONS[model] ?? {}),
    messages: [{ role: 'system', content: system }, { role: 'user', content: question }],
    max_tokens: ROUTER_MAX_TOKENS,
    temperature: 0,
  };
  const out = await shared.withTimeout(() => env.AI.run(model, input), timing);
  return { reply: out?.response ?? out?.choices?.[0]?.message?.content ?? null, usage: out?.usage ?? null, model };
}

/**
 * One question through v1, without the HTTP layer: the model's request, the check, the governed answer.
 * `db` is D1, or a local SQLite copy of it in the test run. Returns {answer} or {unusable: true}.
 */
export async function askLab(question, { env, db, shared, fetchFn, timing }) {
  const place = findPlace(question);
  let sections = sectionsFor(question);
  if (place?.kind === 'city' && sections.length > 1) sections = ['power']; // the ledger has no cities
  const aboutBrazil = sections.includes('power');
  const call = await callRouter(env, question, buildPrompt(sections) + (aboutBrazil ? placeHint(place) : ''), { shared, fetchFn, timing });
  const request = readRequest(call.reply);
  if (!request) return { unusable: true, call, sections };
  const checked = checkRequest(request);
  const body = checked.ok ? await answer(db, checked.plan, request, question) : refused(checked.message, request);
  if (aboutBrazil) {
    if (body.outcome === 'answer') body.note = placeNote(place, request);
    else Object.assign(body, nextSteps(question));
  }
  return { answer: body, call, sections, request };
}

/** The route's handler, built with the live box's helpers. */
export function makeLabHandler(shared) {
  const { allowedOrigin, visitorKey, readCount, bump, LIMITS } = shared;
  return async function handleLab(request, env, deps = {}) {
    const day = (deps.now ? deps.now() : new Date()).toISOString().slice(0, 10);
    const origin = request.headers.get('Origin');

    // 1. Origin, method and question, as the live box checks them
    if (!allowedOrigin(origin, env)) return json({ error: 'forbidden' }, 403);
    const cors = { 'access-control-allow-origin': origin, vary: 'Origin' };
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' } });
    }
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, cors);
    let question;
    try {
      question = (await request.json()).question;
    } catch {
      return json({ error: 'bad_request', message: 'Send JSON like {"question": "..."}.' }, 400, cors);
    }
    if (typeof question !== 'string' || !question.trim()) return json({ error: 'bad_request', message: 'Ask a question first.' }, 400, cors);
    if (question.length > LIMITS.questionChars) {
      return json({ error: 'too_long', message: `Keep the question under ${LIMITS.questionChars} characters.` }, 400, cors);
    }

    // A general question about a place needs no model, so it is answered here and not counted.
    const known = withoutModel(question);
    if (known) return json(known, 200, cors);

    // 2. The caps, on v1's own counters
    const vKey = PREFIX + (await visitorKey(request, day));
    if ((await readCount(env.COUNTERS, vKey)) >= LAB_PER_VISITOR) {
      return json({ error: 'visitor_limit', message: `That is ${LAB_PER_VISITOR} questions today. Come back tomorrow.` }, 429, cors);
    }
    const gKey = `${PREFIX}g:${day}`;
    if ((await readCount(env.COUNTERS, gKey)) >= LIMITS.perDay) {
      return json({ error: 'daily_limit', message: 'The daily question budget is used up. Come back tomorrow.' }, 429, cors);
    }

    // 3. The governed rows this Worker was built with must be in D1; until they are, nothing is asked.
    const notLoaded = () => json({ error: 'not_loaded', message: "Ask the Lab's figures are being updated. Try again in a few minutes.", build: PUBLISHED.build }, 503, cors);
    let ready;
    try {
      ready = await loaded(env.LEDGER);
    } catch (err) {
      console.error('ask-the-lab database check failed:', String(err?.message ?? err).slice(0, 300));
      return json({ error: 'unavailable', message: 'Ask the Lab cannot reach its figures just now. Try again later.' }, 503, cors);
    }
    if (!ready) return notLoaded();

    // 4. Ask. From here the request counts, even if it fails.
    let result;
    try {
      result = await (deps.askLab ?? askLab)(question, { env, db: env.LEDGER, shared, fetchFn: deps.fetchFn, timing: deps.timing });
    } catch (err) {
      console.error('ask-the-lab failed:', String(err?.message ?? err).slice(0, 300));
      result = { failed: true, notLoaded: err instanceof NotLoaded };
    } finally {
      await bump(env.COUNTERS, vKey);
      await bump(env.COUNTERS, gKey);
    }
    if (result.notLoaded) return notLoaded();
    if (result.failed) return json({ error: 'unavailable', message: 'Ask the Lab could not answer just now. Try again later.' }, 502, cors);
    if (result.unusable) return json({ error: 'unusable_reply', message: 'The model reply could not be read as a request, so nothing was looked up.' }, 502, cors);
    return json(result.answer, 200, cors);
  };
}
