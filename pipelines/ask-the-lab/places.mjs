// Ask the Lab: the place a question is about, and the answers that need no model.
//
// The data stops at Brazil's 27 states and the grid's four regions, but people ask about the city they
// know. This module finds a city, state or region in a question, says which state and region a city is
// in, and answers a general question about a place ("How was Santa Catarina?") with the overview saved
// in overviews.json. A name shared by cities in several states is asked about, never guessed.

import CITIES from './cities.json' with { type: 'json' };
import OVERVIEWS from './overviews.json' with { type: 'json' };
import { PUBLISHED as P, sectionsFor } from './router.mjs';

const STATES = P.areas.state.values;
const GRID = P.areas.subsystem.values;
const LINKING = new Set(['de', 'do', 'da', 'dos', 'das', 'd', 'e', 'the']);
// What people call some places, beside their official names.
const ALSO = { rio: 'RJ', sampa: 'SP', floripa: 'Florianópolis/SC', bh: 'Belo Horizonte/MG', 'federal district': 'DF' };
const REGION_WORDS = {
  north: 'N', norte: 'N', northeast: 'NE', nordeste: 'NE', south: 'S', sul: 'S', southeast: 'SE', sudeste: 'SE',
  'southeast centre west': 'SE', 'southeast central west': 'SE', 'southeast center west': 'SE', 'centre west': 'SE', 'center west': 'SE', 'central west': 'SE',
};
// The words of a general question. One made only of these and a place gets the overview.
const GENERAL = new Set(`a about affected and any anything as at brazil brazilian brasil can city cities coronavirus covid 19 2020 did do does doing during
  for general generally give go going happen happened happening hit how i impact impacted in is it like lockdown lockdowns look me of on overall overview
  pandemic place please region show situation state states summary tell the there things time to town up was well went were what year you`.split(/\s+/));

/** Lower case, no accents, words only: "Balneário Camboriú?" gives [balneario, camboriu]. */
const wordsOf = (s) => (s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\d]+/gu) ?? []);
const key = (words) => words.map((w) => w.toLowerCase()).filter((w) => !LINKING.has(w)).join(' ');

const index = new Map(); // key: [{kind, state, name}]
const add = (name, entry) => {
  const k = key(wordsOf(name));
  if (!index.has(k)) index.set(k, []);
  index.get(k).push(entry);
};
for (const [state, name] of Object.entries(STATES)) add(name, { kind: 'state', state, name });
for (const [state, names] of Object.entries(CITIES)) for (const name of names) add(name, { kind: 'city', state, name });
for (const [word, to] of Object.entries(ALSO)) {
  const [name, state] = to.includes('/') ? to.split('/') : [null, to];
  add(word, name ? { kind: 'city', state, name } : { kind: 'state', state, name: STATES[state] });
}
for (const [word, region] of Object.entries(REGION_WORDS)) add(word, { kind: 'region', region, name: GRID[region] });
const LONGEST = Math.max(...[...index.keys()].map((k) => k.split(' ').length));

/** One letter added, dropped, changed or swapped with its neighbour. */
function oneSlip(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return a === b;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x, n) => x.slice(i + n);
  return rest(a, 1) === rest(b, 1) || rest(a, 1) === rest(b, 0) || rest(a, 0) === rest(b, 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, 2) === rest(b, 2));
}

const BEFORE = new Set(['in', 'about', 'for', 'at', 'was', 'did', 'is', 'near', 'em', 'around', 'to', 'like']);

/** Every place named in a question, longest names first and never overlapping. */
function mentions(question) {
  const words = wordsOf(question);
  const lower = words.map((w) => w.toLowerCase());
  const taken = words.map(() => false);
  const found = [];
  const free = (i, j) => !taken.slice(i, j).some(Boolean);
  const take = (i, j, entries) => {
    taken.fill(true, i, j);
    found.push({ at: i, entries });
  };
  const spans = [];
  for (let n = Math.min(words.length, LONGEST + 3); n > 0; n--) {
    for (let i = 0; i + n <= words.length; i++) if (!LINKING.has(lower[i]) && !LINKING.has(lower[i + n - 1])) spans.push([i, i + n]);
  }
  for (const [i, j] of spans) {
    if (!free(i, j)) continue;
    let entries = index.get(key(words.slice(i, j)));
    if (!entries) continue;
    // A one-word city can be an ordinary word (Central, Natal), so it needs a sign that it is a name:
    // a capital, or a word such as "in" before it, or nothing else in the question.
    if (j - i === 1 && entries.every((e) => e.kind === 'city')) {
      const named = (i > 0 && /^\p{Lu}/u.test(words[i])) || BEFORE.has(lower[i - 1]) || words.length === 1;
      if (!named || GENERAL.has(lower[i])) continue;
    }
    // A state or region wins over a city of the same name (São Paulo, Rio de Janeiro).
    const wider = entries.filter((e) => e.kind !== 'city');
    if (wider.length) entries = wider;
    take(i, j, entries);
  }
  if (!found.length) {
    // One slip in a long name still finds it, when only one name is that close.
    for (const [i, j] of spans) {
      const k = key(words.slice(i, j));
      if (k.length < 8 || !free(i, j)) continue;
      const near = [...index.keys()].filter((x) => x.length >= 8 && x[0] === k[0] && oneSlip(k, x));
      if (near.length === 1) take(i, j, index.get(near[0]));
    }
  }
  return { found: found.sort((a, b) => a.at - b.at), rest: lower.filter((w, i) => !taken[i] && !LINKING.has(w)) };
}

/**
 * The place a question names: {kind: 'city' | 'state' | 'region', name, state, region}, or
 * {kind: 'which', name, states} for a city name in several states, {kind: 'brazil'} when none is named,
 * or null when several are, or when the question is about the ledger ("How were sales?"; Sales is a city).
 */
export function findPlace(question) {
  if (sectionsFor(question).join() === 'ledger') return null;
  const { found, rest } = mentions(question);
  const cities = found.filter((f) => f.entries[0].kind === 'city');
  const states = found.filter((f) => f.entries[0].kind === 'state').map((f) => f.entries[0].state);
  const place = (e) => ({ kind: e.kind, name: e.name, state: e.state ?? null, region: e.region ?? OVERVIEWS.grid[e.state] });
  if (cities.length === 1 && found.length - 1 === states.length) {
    // "Bom Jesus, Piauí": the state named beside it settles which city.
    const { entries } = cities[0];
    const fits = states.length === 1 ? entries.filter((e) => e.state === states[0]) : entries;
    if (fits.length === 1) return { ...place(fits[0]), rest };
    if (!states.length) return { kind: 'which', name: entries[0].name, states: entries.map((e) => e.state), rest };
  }
  if (found.length === 1) return { ...place(found[0].entries[0]), rest };
  return found.length ? null : { kind: 'brazil', name: 'Brazil', state: null, region: null, rest };
}

const regionName = (r) => `the ${GRID[r]}`;

/** Where a city is and what stands in for it, or null for anywhere else. */
export function placeNote(place, request = null) {
  if (place?.kind !== 'city') return null;
  const state = OVERVIEWS.states[place.state].title.replace(/ in 2020$/, '').replace(/^The /, 'the ');
  const where = `${place.name} is a city in ${state}.`;
  const areas = [request, request?.with].filter(Boolean);
  const byState = areas.some((a) => a.state);
  const byRegion = areas.some((a) => a.subsystem);
  if (request && !byState && !byRegion) return `${where} This lab has no city figures, and this one is for Brazil as a whole.`;
  if (request && byRegion && !byState) return `${where} Power is published by grid region, not by city, so this is for ${regionName(place.region)}.`;
  return `${where} This lab's figures stop at the state, so this is about ${state}.`;
}

/** What the router's prompt says about a city: the state and grid region that stand in for it. */
export const placeHint = (place) => (place?.kind === 'city'
  ? `\n\nPLACE: ${place.name} is a city in ${STATES[place.state]}. There are no city figures: use state ${place.state} for restrictions and subsystem ${place.region} for electricity.` : '');

export function overviewOf(place) {
  const o = place?.kind === 'region' ? OVERVIEWS.regions[place.region] : place?.state ? OVERVIEWS.states[place.state] : OVERVIEWS.brazil;
  return { title: o.title, facts: o.facts, note: o.note, source: o.source };
}

const blank = { outcome: 'answer', value: null, rows: null, unit: null, definition: null, period: null, source: null, caveat: null, assumption: null, synthetic: false, request: null, build: P.build };

const same = (a, b) => key(wordsOf(a)) === key(wordsOf(b));

/**
 * The answer that needs no model: a starter question's, a general question's overview, or a question
 * back about a city name in several states. Null when the model is needed.
 */
export function withoutModel(question) {
  const starter = OVERVIEWS.starters.find((s) => same(s.question, question));
  if (starter) return { ...blank, text: starter.text, caveat: starter.note, source: starter.source };
  const place = findPlace(question);
  if (!place) return null;
  const general = place.rest.every((w) => GENERAL.has(w));
  if (place.kind === 'which') {
    const names = place.states.map((s) => STATES[s]).sort((a, b) => a.localeCompare(b, 'pt'));
    const suggestions = names.map((n) => (general ? `How was ${place.name}, ${n}?` : `In ${n}: ${question.trim()}`));
    return { ...blank, outcome: 'which', text: `${names.length} states have a city called ${place.name}. Which one do you mean?`, suggestions };
  }
  if (!general) return null;
  // With no place and nothing about the lab's subject ("How are you?"), leave it to the model.
  if (place.kind === 'brazil' && !place.rest.some((w) => /^(brazil|brasil|lockdown|pandemic|covid|coronavirus)/.test(w))) return null;
  const overview = overviewOf(place);
  return { ...blank, text: `${overview.title}, in short.`, note: placeNote(place), overview, period: '2020', source: overview.source };
}

/** Help for a question the lab could not answer: the overview of the place it named, or what to ask next. */
export function nextSteps(question) {
  const place = findPlace(question);
  if (place && !['brazil', 'which'].includes(place.kind)) return { overview: overviewOf(place), note: placeNote(place) };
  const named = place ? [] : mentions(question).found.flatMap((f) => (f.entries.length === 1 ? [f.entries[0]] : []));
  const about = named.slice(0, 3).map((e) => `How was ${e.kind === 'region' ? 'the ' : ''}${e.name}?`);
  return { suggestions: about.length ? about : ['How was Brazil in 2020?', ...OVERVIEWS.starters.slice(0, 2).map((s) => s.question)] };
}
