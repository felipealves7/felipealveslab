// The log on /lab/airport-data-contract: the last real runs, newest first, with the runways each one found at zero
// feet. Written into the page at build time from the runs saved with it, and filled again in the browser when the
// weekly branch has newer ones (updateLog in replay.mjs). Pure functions; tested in scripts/airport-page.test.mjs.
import { fmtDate, fmtInt, freshnessBadge, lastPass } from './summary.mjs';

export const LOG_RUNS = 6;
export const LOG_HEAD = ['Checked', 'Runways', 'Zero feet long', 'Result'];

/** The runways a run flagged for their length. */
const zeroLength = (run) => run.checks.find((c) => c.id === 'runways.length_positive')?.failed ?? 0;

/** One row per real run, newest first, as the page prints it. A rehearsed break is not a run of the list. */
export function logRows(data, limit = LOG_RUNS) {
  return data.runs
    .filter((r) => !r.deliberate)
    .slice(-limit)
    .reverse()
    .map((r) => [fmtDate(r.runDate), fmtInt(r.rows.runways), fmtInt(zeroLength(r)), r.status === 'pass' ? 'Passed' : 'Failed']);
}

/** One line on how old the last pass is, worked out in the browser: a weekly job that stops shows here. */
export function logAge(data, nowMs) {
  const badge = freshnessBadge(data, nowMs);
  if (badge.state === 'none') return 'No run has passed yet.';
  // Whole days on the calendar, in UTC as the dates above it: a check on the 21st was 4 days ago on the 25th.
  const date = (ms) => Math.floor(ms / 86400000);
  const ago = date(nowMs) - date(Date.parse(lastPass(data).runDate));
  const days = ago === 0 ? 'today' : ago === 1 ? 'yesterday' : `${ago} days ago`;
  return badge.state === 'fresh' ? `Last passed ${days}.` : `Last passed ${days}. A check is overdue.`;
}

/** The log as HTML, at build time. */
export function logHtml(data) {
  const pass = lastPass(data);
  if (!pass) throw new Error('The saved airport runs have no pass to show');
  const row = (cells, tag) => `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join('')}</tr>`;
  return `<div class="run-log" data-airport-log><table><thead>${row(LOG_HEAD, 'th')}</thead><tbody>${logRows(data).map((r) => row(r, 'td')).join('')}</tbody></table><p class="run-log-age" hidden></p></div>`;
}
