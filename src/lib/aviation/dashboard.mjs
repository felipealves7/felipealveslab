// The Tableau dashboard on /lab/aviation-reliability, inside one of its folds. Its addresses and sizes come from
// data/aviation-reliability/external.json, a dated record of a signed-out check. public/js/flight-dashboard.js loads
// it on a wide screen as the reader reaches it; without the script, and on a phone, the page keeps its link.

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The place the dashboard loads into, with what Tableau's own embed code needs. */
export function dashboardHtml({ tableau: { title, view, embed } }) {
  const data = {
    name: view, host: embed.hostUrl, static: embed.staticImage, script: embed.script, min: embed.wide.minWidth,
    'wide-w': embed.wide.width, 'wide-h': embed.wide.height, 'narrow-w': embed.narrow.width, 'narrow-h': embed.narrow.height,
  };
  return `<div class="flight-dashboard" role="group" aria-label="${esc(title)}, a Tableau dashboard" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}></div>`;
}
