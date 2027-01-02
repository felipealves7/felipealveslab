// The month worked by hand on /lab/brazil-gsf: the division that makes the GSF, then what a dam with a guarantee of 100 MW
// sold, was credited and had to buy, from the month's real GSF and price. Every figure comes from
// data/brazil-gsf/results.json.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The month's name, as in "August 2021". */
export const monthName = (month) => `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

const money = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}`;
const whole = (v) => Math.round(v).toLocaleString('en');

export function monthHtml(m) {
  const name = monthName(m.month);
  const row = (what, mw, brl) => `<tr><th scope="row">${what}</th><td>${mw}</td><td>${brl}</td></tr>`;
  return `<figure class="gsf-month"><p class="gsf-sum"><b>GSF</b> = <span class="gsf-over"><span>${whole(m.delivered_mw)} MW delivered</span><span class="visually-hidden"> divided by </span><span>${whole(m.guarantee_mw)} MW guaranteed</span></span> = <b>${m.gsf_pct}%</b></p>
<table>
<thead><tr><th scope="col">${name}</th><th scope="col">MW</th><th scope="col">R$ million</th></tr></thead>
<tbody>
${row(`Sold ahead, at R$${Math.round(m.fixed_price_brl)} a megawatt-hour`, m.sold_mw.toFixed(1), money(m.sold_million))}
${row(`Credited by the pool: ${m.gsf_pct}% of 100 MW`, m.credited_mw.toFixed(1), '')}
${row(`Bought at the market’s price, R$${Math.round(m.price_brl)} a megawatt-hour`, m.bought_mw.toFixed(1), money(-m.bought_million))}
</tbody>
<tfoot><tr><th scope="row" colspan="2">What the month brought in</th><td>${money(m.net_million)}</td></tr></tfoot>
</table><figcaption>The GSF and the market’s price are ${name}’s own. Owners spread the year’s guarantee over its months, and ${name.split(' ')[0]} got more than most. The month has ${m.hours} hours, so 100\u00a0MW is ${whole(m.sold_mw * m.hours)} megawatt-hours.</figcaption></figure>`;
}
