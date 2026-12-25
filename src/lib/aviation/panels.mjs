// What fills the folds of /lab/aviation-reliability: the measures month by month, the arrival delays in bands, the
// Tableau dashboard and the pipeline's code. Everything comes from the files saved with the page, read by
// src/pages/lab/[slug].astro. Tested in scripts/aviation-page.test.mjs.
import { parseMonths, parseHistogram, overview } from './metrics.mjs';
import { pipelineHtml } from './notebook.mjs';
import { dashboardHtml } from './dashboard.mjs';
import { monthsFigure, delaysFigure } from '../charts/aviation.mjs';

/** One function per marker of the page's Markdown, for fillLabCharts(). `code` holds the project's files by path. */
export async function flightPanels({ months, delays, code, manifest, independent, validation, platforms }) {
  const rows = parseMonths(months), bands = parseHistogram(delays), all = overview(rows);
  if (bands.reduce((n, b) => n + b.flights, 0) !== all.observed) throw new Error('The delay bands do not add up to the flights that landed');
  const files = Object.fromEntries(Object.entries(code).map(([path, text]) => [path.split('/').pop(), text]));
  const panels = {
    'flight-months': await monthsFigure(rows),
    'flight-delays': await delaysFigure(bands, all),
    'flight-dashboard': dashboardHtml(platforms),
    'flight-pipeline': pipelineHtml({ code: files, manifest, months: rows, independent, validation }),
  };
  return Object.fromEntries(Object.entries(panels).map(([name, html]) => [name, () => html]));
}
