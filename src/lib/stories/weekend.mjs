// /lab/brazil-lockdown-power-load: what its page gives the picture (public/js/story-weekend.js), the picture in
// words, and the still shown with no JavaScript. Every number comes from data/power-lockdown/story.json, written
// by pipelines/power-lockdown/story.mjs.
import { holidayOf } from '../../../pipelines/power-lockdown/calendar.mjs';

export const script = 'story-weekend';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const dayMonth = (iso) => `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

/** The picture in words, for a screen reader. */
export const describe = ({ weekend, days }) =>
  `A calendar made of ${days.length} lines, a week to a row, from ${dayMonth(days[0][0])} to ${dayMonth(days.at(-1)[0])} 2020. Each line is the power Brazil used in a day, hour by hour. In a normal week, five tall days are followed by two low ones, the weekend. From ${dayMonth(weekend.from)} to ${dayMonth(weekend.to)}, ${weekend.days} days in a row are low, whatever the day of the week.`;

/** The days of 2020 by what they are drawn as: the long weekend, a day that looked like a weekend, a workday.
 *  @param {any} day its date, then what it looked like
 *  @param {{ from: string, to: string }} weekend */
export const drawnAs = ([date, looks], { from, to }) => (date >= from && date <= to ? 'long' : looks === 'workday' ? 'work' : 'rest');

/** What the page hands to the script. The ordinary days are the workdays and the weekends of each month. */
export function picture({ weekend, days, ordinary, april }) {
  return {
    weekend, days,
    ordinary: Object.fromEntries(Object.entries(ordinary).map(([m, o]) => [m, { work: o.workday, rest: [...o.saturday, ...o.sunday] }])),
    april: april.lines,
    holidays: Object.fromEntries(days.map(([d]) => [d, holidayOf(d)]).filter(([, name]) => name)),
  };
}

const INK = '#191919', ORANGE = '#D23E20', GROUND = '#FBFAF7';
/** Each kind of day: its line's colour, strength and width, and the ground under it, a light wash of its colour. */
const STYLE = { work: [INK, 0.42, 0.8, GROUND], rest: [INK, 1, 1.3, '#E9E8E5'], long: [ORANGE, 1, 1.4, '#F5DED7'] };

/** The calendar as a drawing: its first weeks, one to a row, and each row hides what is behind it. */
function drawing(story, { rows = story.days.length / 7, width = 400, height, left, right, top, step, tall, thin = 1, words }) {
  const { weekend } = story, days = story.days.slice(0, rows * 7), cell = (width - left - right) / 7;
  const low = Math.min(...days.flatMap((d) => d[2])), base = (row) => top + row * step;
  // The lines are in tenths of a pixel, each point as its distance from the one before it: a third of the size.
  const tenth = (v) => Math.round(v * 10), X = (h) => tenth(left + (h / 24) * cell);
  let body = '', months = '';
  for (let r = 0; r < rows; r += 1) {
    const week = days.slice(r * 7, r * 7 + 7), hours = week.flatMap((d) => d[2]), y = (h) => tenth(base(r) - (hours[Math.min(h, 167)] - low) * tall);
    const line = (from, to) => `M${X(from)} ${y(from)}l${Array.from({ length: to - from }, (_, k) => `${X(from + k + 1) - X(from + k)} ${y(from + k + 1) - y(from + k)}`).join(' ').replaceAll(' -', '-')}`;
    // Days drawn the same way are one line on one ground.
    for (let i = 0, j; i < 7; i = j) {
      const as = drawnAs(week[i], weekend), [colour, strength, thick, ground] = STYLE[as];
      for (j = i + 1; j < 7 && drawnAs(week[j], weekend) === as; j += 1);
      const path = line(i * 24, j * 24), end = Math.min(base(r) + step * 1.7, base(rows - 1) + 3);
      body += `<path d="${path}V${tenth(end)}H${X(i * 24)}Z" fill="${ground}"/><path d="${path}" fill="none" stroke="${colour}"${strength < 1 ? ` stroke-opacity="${strength}"` : ''} stroke-width="${tenth(thick * thin)}"/>`;
    }
    const begins = week.find(([d]) => d.endsWith('-01')) ?? (r === 0 ? week[0] : null);
    if (words && begins) months += `<text x="4" y="${base(r) - 4}">${MONTHS[Number(begins[0].slice(5, 7)) - 1].slice(0, 3)}</text>`;
  }
  const letters = words ? WEEKDAYS.map((d, i) => `<text x="${Math.round(left + (i + 0.5) * cell)}" y="${height - 8}" text-anchor="middle">${d.slice(0, 3)}</text>`).join('') : '';
  const said = words ? `<g font-family="B612, system-ui, sans-serif" font-size="12.5" font-weight="700" fill="${INK}">${months}${letters}</g>` : '';
  return `<svg class="story-drawing" viewBox="0 0 ${width} ${height}" role="img" aria-label="${describe(story)}" xmlns="http://www.w3.org/2000/svg"><rect width="${width}" height="${height}" fill="${GROUND}"/><g transform="scale(.1)" stroke-linejoin="round">${body}</g>${said}</svg>`;
}

/** The still the page shows with no JavaScript, and on paper: the whole calendar. */
export const still = (story) => drawing(story, { height: Math.round(66 + 17.5 * (story.days.length / 7 - 1) + 34), left: 40, right: 7.2, top: 66, step: 17.5, tall: 1.55, words: true });

/** The same calendar to the end of June, wider and without its words, for the picture a shared link shows
 *  (scripts/share-images.mjs). */
export const share = (story) => drawing(story, { rows: 17, height: 210, left: 0, right: 0, top: 112, step: 6, tall: 0.6, thin: 0.9 });
