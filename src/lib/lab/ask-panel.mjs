// "Ask this lab" on the lockdown and power-load page: the recorded answers, written into the page's
// HTML at build time from data/ask-the-lab/panel.json, and the box public/js/ask-this-lab.js fills with
// the live form. With no script and no live service, the recorded answers are the whole panel.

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
