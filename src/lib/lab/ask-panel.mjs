// "Ask this lab" on the lockdown and power-load page. startPanel() writes the starter questions with
// their answers and the box public/js/ask-this-lab.js fills with the place picker and the live form;
// askPanel() writes the recorded answers from data/ask-the-lab/panel.json. Both are in the page's HTML at
// build time, so with no script and no live service a visitor still has every question and its answer.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function item(q, open) {
  const facts = [['How it is measured', q.definition], ['Worth knowing', q.caveat], ['Source', q.source]].filter(([, v]) => v);
  return `<details class="ask-item"${open ? ' open' : ''}><summary>${esc(q.question)}</summary>`
    + `<p class="ask-answer">${esc(q.text)}</p>`
    + (facts.length ? `<dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : '')
    + '</details>';
}

export function askPanel(panel) {
  if (!panel?.questions?.length) throw new Error('The Ask this lab panel has no recorded answers');
  return `<div class="ask-lab"><p class="ask-note">Asked on ${esc(day(panel.asked))} and saved with the page. Open a question to read its answer.</p>`
    + panel.questions.map((q, i) => item(q, i === 0)).join('') + '</div>';
}

/** The starter questions, and the live box carrying each place's overview for the picker. */
export function startPanel(overviews, api) {
  const { starters, brazil, states } = overviews;
  if (!starters?.length || Object.keys(states ?? {}).length !== 27) throw new Error('The starter questions or the overviews are missing');
  const slim = (o) => ({ title: o.title, facts: o.facts, note: o.note, source: o.source });
  const places = { brazil: slim(brazil), states: Object.fromEntries(Object.entries(states).map(([k, o]) => [k, slim(o)])) };
  const data = JSON.stringify(places).replace(/</g, '\\u003c');
  return '<div class="ask-lab">' + starters.map((s, i) => item({ question: s.question, text: s.text, caveat: s.note, source: s.source }, i === 0)).join('') + '</div>'
    + `<script type="application/json" id="ask-lab-places">${data}</script>`
    + `<div id="ask-lab-live" class="ledger-demo" data-api="${esc(api)}"><p>${esc(brazil.title)}: ${brazil.facts.map(([, t]) => esc(t)).join(' ')} ${esc(brazil.note)}</p></div>`;
}
