// The recorded answers shown on the January lab's page (/lab/brazil-lockdown-power-load, "Ask this lab").
//
//   node pipelines/ask-the-lab/panel.mjs            # writes data/ask-the-lab/panel.json
//   node pipelines/ask-the-lab/panel.mjs --check    # exit 1 if the saved file differs
//
// Each question below was asked in the test run saved in data/ask-the-lab/test-run.json. The request is
// the one the model wrote in that run; the answer is what the Worker's own code gives for it, from the
// governed rows (a local SQLite copy of governed.sql). No model is called and no figure is typed here.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkRequest, PUBLISHED } from './router.mjs';
import { answer, refused } from './answer.mjs';
import { openGoverned } from './local-d1.mjs';

// In the page's order: the headline comparison, the pair that changes with the level of detail, a "why"
// question, and one the data cannot answer.
export const PANEL = ['R01', 'R04', 'R05', 'D07', 'D09'];

const RUN = new URL('../../data/ask-the-lab/test-run.json', import.meta.url);
const OUT = new URL('../../data/ask-the-lab/panel.json', import.meta.url);

/** The panel's file, built from a saved test run. */
export async function buildPanel(run, db = openGoverned()) {
  const questions = [];
  for (const id of PANEL) {
    const rec = run.answers.find((a) => a.question === id && a.run === 1);
    if (!rec?.request) throw new Error(`The saved test run has no request for ${id}`);
    const checked = checkRequest(rec.request);
    const a = checked.ok ? await answer(db, checked.plan, rec.request, rec.text) : refused(checked.message, rec.request);
    questions.push({ id, question: rec.text, outcome: a.outcome, text: a.text, value: a.value, unit: a.unit, period: a.period, definition: a.definition, source: a.source, caveat: a.caveat, request: rec.request });
  }
  return { about: 'Answers shown on /lab/brazil-lockdown-power-load. Written by pipelines/ask-the-lab/panel.mjs from the requests in test-run.json; do not edit by hand.', asked: run.date, model: run.model, build: PUBLISHED.build, questions };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = JSON.stringify(await buildPanel(JSON.parse(readFileSync(RUN, 'utf8'))), null, 1) + '\n';
  if (process.argv.includes('--check')) {
    if (readFileSync(OUT, 'utf8') !== text) { console.error('data/ask-the-lab/panel.json is stale: run node pipelines/ask-the-lab/panel.mjs'); process.exit(1); }
    console.log('panel.json is up to date');
  } else {
    writeFileSync(OUT, text);
    console.log('wrote data/ask-the-lab/panel.json');
  }
}
