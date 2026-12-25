// The Lab's bench at /lab: which piece leads, the order and size of the others, the line of facts
// above each piece, and the artifact each card shows, read from the piece's saved results; and the
// four pieces the home page shows. The cards themselves come from src/lib/records.mjs. No network and
// no figure typed in: every number here is read from the files the page passes in.
import { LAB_KINDS } from '../records.mjs';
import { MODEL_NAMES } from './charts.mjs';
import { publicScore } from '../pictures/exam.mjs';
import { card as powerCard } from '../stories/power.mjs';
import { card as weekendCard } from '../stories/weekend.mjs';

/** The piece that leads the bench, on the Lab orange with its chart. */
export const LEAD = 'spring-clock-change-road-deaths';

const time = (c) => c.published?.getTime() ?? 0;
const newestFirst = (a, b) => time(b) - time(a) || a.slug.localeCompare(b.slug);

/** The bench: the lead first, then the experiments newest first, then the ventures newest first. */
export function benchOrder(labCards, lead = LEAD) {
  const first = labCards.find((c) => c.slug === lead);
  if (!first) throw new Error(`The Lab's lead piece "${lead}" is not among the Lab cards`);
  const rest = labCards.filter((c) => c !== first);
  const ventures = rest.filter((c) => c.kind === 'Venture').sort(newestFirst);
  const experiments = rest.filter((c) => c.kind !== 'Venture').sort(newestFirst);
  return [first, ...experiments, ...ventures];
}

/** How many pieces the home page shows under the Lab's lead. */
export const HOME_PIECES = 3;

/**
 * The Lab on the home page: the bench's lead, then the next live pieces on the bench, one per field the
 * page does not show yet (the lead's included), so the home page shows the Lab's range rather than one
 * field twice. Pieces still building, stopped or retired wait for /lab.
 */
export function homePieces(labCards, { lead = LEAD, count = HOME_PIECES } = {}) {
  const [first, ...rest] = benchOrder(labCards, lead);
  const fields = new Set([first.field]);
  const pieces = [];
  for (const c of rest) {
    if (pieces.length === count) break;
    if (c.status !== 'Live' || fields.has(c.field)) continue;
    fields.add(c.field);
    pieces.push(c);
  }
  return [first, ...pieces];
}

/**
 * Sizes for the pieces after the lead, on the desktop grid of twelve columns. The first sits beside
 * the lead on the Lab tint; the others go three to a row, and the last row shares its twelve columns
 * between the pieces left: one takes them all, two take seven and five.
 * @param {number} count
 * @returns {{ size: 'small' | 'standard', span: number }[]}
 */
export function benchSizes(count) {
  if (!Number.isInteger(count) || count < 0) throw new Error('A count of pieces is a whole number');
  if (count === 0) return [];
  /** @type {{ size: 'small' | 'standard', span: number }[]} */
  const sizes = [{ size: 'small', span: 4 }];
  const rest = count - 1;
  const full = rest - (rest % 3);
  for (let i = 0; i < rest; i += 1) {
    const last = rest % 3;
    const span = i < full ? 4 : last === 1 ? 12 : i === full ? 7 : 5;
    sizes.push({ size: 'standard', span });
  }
  return sizes;
}

/**
 * The line of facts above a piece: its kind, field, month, status, series and whether its data is
 * synthetic. `wide` marks what a phone leaves out on a card: the series, the status when it is Live
 * (except on the lead), and the month when a status other than Live or synthetic data is shown.
 */
export function metaParts(card, { lead = false } = {}) {
  const live = card.status === 'Live';
  const flagged = !live || card.synthetic;
  return [
    { key: 'kind', text: card.kind },
    { key: 'field', text: card.field },
    card.date && { key: 'date', text: card.date, wide: flagged },
    card.status && { key: 'status', text: card.status, wide: live && !lead },
    card.series && { key: 'series', text: card.series, wide: true },
    card.synthetic && { key: 'synthetic', text: 'Synthetic data' },
  ].filter(Boolean).map((p) => ({ wide: false, ...p }));
}

/** The line in words, as a page header shows it: "Research · Roads · Nov 2026 · Live · The Human Variable". */
export const metaText = (card) => metaParts(card).map((p) => p.text).join(' · ');

/** A title of the form "Name: question?" as its name and the question, capitalised. Any other title is its own headline. */
export function splitTitle(title) {
  const m = /^([^:?]{2,40}): (.+\?)$/.exec(title);
  if (!m) return { name: null, headline: title };
  return { name: m[1], headline: `${m[2][0].toUpperCase()}${m[2].slice(1)}` };
}

/** The first sentence of a text, without its full stop: "US$0 a month. The page reads saved files." gives "US$0 a month". */
export function firstSentence(text) {
  const m = /^(.+?[.!?])(?=\s+[A-Z(])/.exec(text.trim());
  return (m ? m[1] : text.trim()).replace(/\.$/, '');
}

/** The number of a pull request from its address: ".../pull/57" gives 57. */
export function pullNumber(url) {
  const m = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/(\d+)$/.exec(url ?? '');
  if (!m) throw new Error(`Not a pull request address: ${url}`);
  return Number(m[1]);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "29 Oct 2026", from a date or a YYYY-MM-DD string, in UTC. */
export function dayLabel(value) {
  const d = value instanceof Date ? value : new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`Not a date: ${value}`);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

// ---------------------------------------------------------------------------------------------
// The artifact on each card, from the piece's saved results.

/** Brazil power price: one square per check of the contract in the latest real run, in contract order. */
export function pldChecks(results) {
  const run = [...(results?.runs ?? [])].reverse().find((r) => r.kind === 'real');
  if (!run || !Array.isArray(run.checks) || run.checks.length === 0) throw new Error('No saved real run with checks in the PLD results');
  if (run.checks.length !== results.contract?.length) throw new Error('The PLD run does not check every rule of the contract');
  const cells = run.checks.map((c) => ({ id: String(c.id), status: c.status === 'pass' ? 'pass' : 'fail' }));
  return { passed: cells.filter((c) => c.status === 'pass').length, total: cells.length, cells };
}

/** Airport contract: the runs saved with the page that were not rehearsals, oldest first, and whether a rehearsed failure was saved. */
export function airportRuns(results) {
  if (!Array.isArray(results?.runs)) throw new Error('The airport results have no runs');
  const runs = results.runs
    .filter((r) => r.deliberate === false)
    .map((r) => ({ date: dayLabel(r.runDate), status: r.status === 'pass' ? 'passed' : 'failed' }));
  if (runs.length === 0) throw new Error('No saved airport run that was not a rehearsal');
  return { runs, rehearsed: results.runs.some((r) => r.deliberate === true && r.status === 'fail') };
}

/** Ask the Ledger: the page's questions right with the model and prompt behind the live box, and with the keyword rules. */
export function ledgerScores(evalResults, keywordResults, suite = 'legacy47') {
  const live = (evalResults?.runs ?? []).filter((r) => r.suite === suite && r.promptName === 'live' && r.status === 'complete');
  if (live.length !== 1) throw new Error(`Expected one complete run of the live prompt on ${suite}`);
  const [run] = live;
  const s = keywordResults?.summary;
  const keyword = s ? s.correct_answer + s.correct_refusal : NaN;
  if (!Number.isSafeInteger(keyword) || s.total !== run.questions) throw new Error('The keyword rules and the live model were not scored on the same questions');
  if (!MODEL_NAMES[run.model]) throw new Error(`Unknown model ${run.model}`);
  return {
    total: run.questions,
    model: { name: MODEL_NAMES[run.model], id: run.model, right: run.rightOnAllFour },
    keyword: { right: keyword },
  };
}

/**
 * What each card shows under its answer, by piece. The lead shows its chart instead. A piece with no
 * entry here shows no artifact, and scripts/lab-bench.test.mjs asks for one.
 * - squares: one square per check, with a line on what a square is
 * - bars: scores out of the same total, with a link to the live piece
 * - links: the piece's artifacts on other platforms
 * - lines: short lines of record
 * - note: the piece's main artifact, in one line at the foot of a small card
 * - drawing: a story's own picture, drawn at build time
 */
/**
 * @param {{ pld: any, airport: any, benchmark: any, aviationExternal: any, power: any, weekend: any, records?: readonly any[] }} saved
 * @returns {Record<string, any>}
 */
export function benchArtifacts({ pld, airport, benchmark, aviationExternal, power, weekend, records = [] }) {
  const checks = pldChecks(pld);
  const runs = airportRuns(airport);
  // The 60 answers on public numbers, with the whole web and with the five files, as the page's picture shows them.
  const [web, files] = [publicScore(benchmark, 'B'), publicScore(benchmark, 'D')];
  const ext = aviationExternal;
  if (!ext?.tableau?.url || !ext?.kaggle?.notebook?.url) throw new Error('The flight-reliability check record has no platform addresses');
  /** @type {Record<string, any>} */
  const artifacts = {
    'brazil-power-price-contract': {
      type: 'squares',
      cells: checks.cells,
      caption: 'One square per check in the contract',
      text: `${checks.passed} of ${checks.total} checks passed`,
    },
    'aviation-reliability': {
      type: 'links',
      links: [
        { href: ext.tableau.url, text: 'Tableau Public dashboard' },
        { href: ext.kaggle.notebook.url, text: 'Kaggle notebook and dataset' },
      ],
    },
    'airport-data-contract': {
      type: 'lines',
      lines: [
        ...runs.runs.slice(-2).map((r) => `${r.date} · ${r.status}`),
        ...(runs.rehearsed ? ['A failure staged on purpose turns the gate red'] : []),
      ],
    },
    'ask-the-ledger': {
      type: 'bars',
      total: web.of,
      rows: [
        { key: 'web', label: 'Whole web', right: web.right },
        { key: 'files', label: 'Five files', right: files.right },
      ],
      link: { href: '/lab/ask-the-ledger#ask-your-own-question-live-box', text: 'Try the live box' },
    },
    'brazil-lockdown-power-load': { type: 'drawing', svg: weekendCard(weekend) },
    'brazil-power-lunch-and-dinner': { type: 'drawing', svg: powerCard(power) },
  };
  // A hand-built piece shows the line its record gives its artifact.
  for (const r of records) if (r.world === 'lab') artifacts[r.slug] = { type: 'lines', lines: [r.artifact.label] };
  return artifacts;
}

/** The kinds a piece can be filtered by, as radio values: "Research" gives "research". */
export const kindId = (kind) => {
  if (!LAB_KINDS.includes(kind)) throw new Error(`${kind} is not a Lab kind`);
  return kind.toLowerCase();
};
