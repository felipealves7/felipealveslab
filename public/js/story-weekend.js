// The picture on /lab/brazil-lockdown-power-load: what day it looked like to the grid. One line is one day, the
// power Brazil used in each of its hours. The same lines are shown two ways: on top of each other, where an
// ordinary workday and a weekend are easy to tell apart, and as a calendar, a week to a row. The scroll follows
// one Tuesday to the next and then every day after it; at the end the reader drags through the months. The data
// is in the page (src/lib/stories/weekend.mjs), the stage in public/js/story.js.
(() => {
  const { $, clamp, mix, ease, smooth, at, rgb, stage, ORANGE } = window.Story;
  const D = JSON.parse($('data').textContent), DAYS = D.days, N = DAYS.length, ROWS = N / 7;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const P = 48;                                                          // steps in a day's line: two an hour
  const sample = (v) => { const c = smooth(v); return Float32Array.from({ length: P + 1 }, (_, j) => at(c, j / 2)); };
  const whole = (v) => sample([...v, 2 * v[23] - v[22]]);                // a day on its own ends the way it was going
  const LINES = DAYS.map(([, , v], i) => (DAYS[i + 1] ? sample([...v, DAYS[i + 1][2][0]]) : whole(v)));
  const PILES = Object.entries(D.ordinary).map(([month, { work, rest }]) => ({ from: DAYS.findIndex(([d]) => d.slice(5, 7) === month), work: work.map(whole), rest: rest.map(whole) }));
  // How high the workdays of a month stand at nine, and how low its weekends and its days of 2020 lie at one: where their names go.
  const NAMES = PILES.map((p, m) => ({ top: Math.max(...p.work.map((l) => l[18])), low: Math.min(...p.rest.map((l) => l[26]), ...LINES.slice(p.from, PILES[m + 1]?.from).map((l) => l[26])) }));
  const NORMAL = whole(D.april.normal), LOCKED = whole(D.april.lockdown);
  const day = (date) => DAYS.findIndex(([d]) => d === date);
  const FIRST = day(D.weekend.from), LAST = day(D.weekend.to), TUESDAY = day('2020-03-17'), NEXT = TUESDAY + 7, MIDDLE = day('2020-04-14');
  const inside = (i) => i >= FIRST && i <= LAST, resting = (i) => DAYS[i][1] !== 'workday';
  const LOW = Math.min(...LINES.flatMap((l) => [...l])), HIGH = Math.max(...LINES.flatMap((l) => [...l]), ...PILES.flatMap((p) => p.work.flatMap((l) => [...l])));

  // ---------- The steps: where each one comes on the page, and what the picture shows there ----------
  // cal: 1 is the calendar, 0 the days on top of each other. one: the line that is followed. next: from the first
  // Tuesday to `day`, the day it shows. long: 1 when that day is one of the long weekend's, the only orange there
  // is. was: the first Tuesday, dotted. trail: the days it has been through. work, rest: how much of the piles of
  // ordinary workdays and weekends is there. mean: all of April as one line, and the ordinary Aprils as another.
  // cut: where the bottom of the picture is, in GW. dark: the light. marks, names, share: the words on the picture.
  // pad: the room left under it.
  const BEATS = [0, 1, 2, 3, 4, 5, 8.2, 9.3, 10.3], END = 11.1, ROLL = [5.05, 7.5], EXPLORE = 8;
  const KEYS = [{ cal: 1, one: 0, next: 0, day: NEXT, long: 0, was: 0, trail: 0, work: 0, rest: 0, mean: 0, cut: 46, dark: 0, marks: 0, names: 0, share: 0, pad: 0 }];
  const key = (change) => KEYS.push({ ...KEYS.at(-1), ...change });
  key({ cal: 0, one: 1, marks: 1, pad: 1 });                                        // one Tuesday
  key({ work: 1, marks: 0 });                                                       // every other workday
  key({ rest: 1, names: 1 });                                                       // the weekends
  key({ next: 1, long: 1, was: 1, dark: 1 });                                       // the next Tuesday
  key({ trail: 1, was: 0, cut: 40 });                                               // the days go by
  key({ cal: 1, one: 0, trail: 0, work: 0, rest: 0, names: 0, day: LAST, pad: 0 }); // the whole weekend
  key({ cal: 0, one: 1, mean: 1, cut: 0, work: 1, share: 1, day: MIDDLE, pad: 1 }); // from zero
  key({ mean: 0, cut: 40, rest: 1, names: 1, share: 0, pad: 2 });                   // the reader's turn
  const yours = { day: MIDDLE, used: false };
  const rolled = (p) => mix(NEXT, LAST, clamp((p - ROLL[0]) / (ROLL[1] - ROLL[0])));

  function follow(s, p, k, mine) {
    if (k === 5) s.day = rolled(p);
    if (k === EXPLORE) { const i = mine ? yours.day : MIDDLE; s.day = i; if (mine) s.dark = s.long = inside(i) ? 1 : 0; }
  }

  // ---------- Fitting the screen ----------
  let W = 0, H = 0, x = null, view = null, pads = [];
  const pile = {}, cal = {};
  function size(v) {
    view = v; ({ W, H, x } = v);
    const { wide, steps, bottom } = v, caption = $('caption').offsetHeight;
    // Room for the longest texts the picture brings with it.
    const said = ['answer', 'answer-note', 'year', 'year-note'].map((n) => [$(n), $(n).innerHTML]);
    $('answer').textContent = 'It looked like a Saturday.'; $('answer-note').textContent = `Wednesday, 23 September 2020. ${WEEK[2]} in a sentence.`;
    const under = (list) => Math.max(...list.map((i) => bottom(steps[i])));
    pile.left = wide ? W * 0.43 : 0; pile.width = (wide ? W - 36 : W) - pile.left;
    pile.top = wide ? 118 : under([1, 2, 3, 4, 5, 7]) + 40; pile.yours = wide ? 118 : under([8]) + 40;
    pads = [wide ? 64 : 58, wide ? 64 : 58, wide ? 172 : 156];
    cal.left = pile.left + (wide ? 54 : 48); cal.cell = (pile.left + pile.width - cal.left) / 7;
    const top = wide ? 92 : under([0, 6]) + 10, bed = H - (wide ? 58 : caption + 52), tall = 1.55 / 17.5;     // as in the still
    cal.step = (bed - top) / (ROWS - 1 + (HIGH - LOW) * tall); cal.tall = cal.step * tall; cal.bed = bed;
    said.forEach(([el, html]) => { el.innerHTML = html; });
    [...$('week').children].forEach((el, i) => { el.style.left = `${cal.left + (i + 0.5) * cal.cell}px`; el.style.top = `${bed + 12}px`; });
    [...$('months').children].forEach((el, i) => { el.style.left = `${pile.left + (wide ? 4 : 10)}px`; el.style.top = `${rowOf(PILES[i].from) - 12}px`; });
    [4, 12, 18].forEach((h, i) => { $('axis').children[i].style.left = `${pile.left + (h / 24) * pile.width}px`; });
  }
  const rowOf = (i) => cal.bed - (ROWS - 1 - Math.floor(Math.max(0, i) / 7)) * cal.step;

  // ---------- Drawing ----------
  const PAPER = [251, 250, 247], NIGHT = [14, 17, 21], DUSK = [27, 33, 43], INK = [25, 25, 25], WHITE = [255, 255, 255];
  const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  let base = 0, unit = 0, floor = 0;
  const X = (j) => pile.left + (j / P) * pile.width, Y = (v) => base - (v - floor) * unit;
  function trace(points, px, py, start = true) { for (let j = 0; j <= P; j++) { if (j || !start) x.lineTo(px(j), py(points[j])); else x.moveTo(px(j), py(points[j])); } }
  function stroke(points, colour, alpha, width) { if (alpha < 0.01) return; x.beginPath(); trace(points, X, Y); x.strokeStyle = rgb(colour, alpha); x.lineWidth = width; x.stroke(); }
  const buffer = new Float32Array(P + 1);
  const between = (a, b, t) => { if (t < 0.002) return a; if (t > 0.998) return b; for (let j = 0; j <= P; j++) buffer[j] = mix(a[j], b[j], t); return buffer; };
  /** The line of any moment between two days. */
  const lineOf = (d) => { const i = clamp(Math.floor(d), 0, N - 1); return between(LINES[i], LINES[Math.min(N - 1, i + 1)], d - i); };
  /** How much each month's pile counts at a moment: one pile, or two while the month changes. */
  const months = (d) => PILES.map((p, m) => clamp((d - p.from + 2) / 3) * (1 - clamp((d - (PILES[m + 1]?.from ?? 1e3) + 2) / 3)) || (m === 0 && d < p.from + 1 ? 1 : 0));

  function draw(s) {
    const { hair, wide } = view, night = s.dark > 0.5, ink = night ? WHITE : INK, orange = blend(ORANGE.day, ORANGE.night, s.dark), followed = blend(ink, orange, s.long), u = Math.min(1, Math.floor(s.pad));
    view.night(night);
    base = H - mix(pads[u], pads[u + 1], s.pad - u); floor = s.cut; unit = (base - mix(pile.top, pile.yours, clamp(s.pad - 1))) / (HIGH - floor);
    const air = x.createLinearGradient(0, 0, 0, H);
    air.addColorStop(0, rgb(blend(PAPER, NIGHT, s.dark))); air.addColorStop(1, rgb(blend(PAPER, DUSK, s.dark)));
    x.fillStyle = air; x.fillRect(0, 0, W, H);
    x.lineJoin = 'round'; x.lineCap = 'butt';
    const weight = months(s.day);

    piles(s, weight, ink, hair);
    if (s.cut < 39.5) fromZero(s, orange, ink);
    calendar(s, air, ink, orange);
    if (s.was > 0.01) { x.setLineDash([1, 7]); x.lineCap = 'round'; stroke(LINES[TUESDAY], ink, s.was, 2.4); x.setLineDash([]); x.lineCap = 'butt'; }
    if (s.one > 0.01) {
      // The followed line comes out of its own place in the calendar, and goes back to it.
      const i = Math.round(s.next > 0.5 ? s.day : TUESDAY), out = (points) => { const p = place(i, 1 - turn(i, s)); x.beginPath(); trace(points, p.x, p.y); };
      const shown = Float32Array.from(between(lineOf(s.day), LOCKED, s.mean));
      out(s.next < 0.998 ? between(LINES[TUESDAY], shown, s.next) : shown);
      x.strokeStyle = rgb(followed, ease(s.one * 1.4)); x.lineWidth = mix(1.4, wide ? 4.6 : 3.8, ease(s.one)); x.stroke();
    }
    words(s, weight);
  }

  // The ordinary days of the month, each one a line. They come in one at a time.
  function piles(s, weight, ink, hair) {
    for (const [m, w] of weight.entries()) {
      if (w < 0.01) continue;
      for (const [kind, many, alpha, width] of [['work', s.work, 0.34, hair], ['rest', s.rest, 0.8, 1.25]]) {
        const lines = PILES[m][kind];
        for (let i = 0; i < lines.length; i++) {
          const there = clamp(many * lines.length - i) * (1 - s.cal) * w;
          if (there > 0.01) stroke(kind === 'work' && s.mean > 0.002 ? between(lines[i], NORMAL, ease(s.mean)) : lines[i], ink, there * (kind === 'work' && s.mean > 0.98 ? 0.05 : alpha), width);
        }
      }
    }
    if (s.mean > 0.5) stroke(NORMAL, ink, (s.mean - 0.5) * 2 * (1 - s.cal), 2);
  }

  // From zero: everything Brazil still used, under the line.
  function fromZero(s, orange, ink) {
    const there = (1 - s.cut / 40) * (1 - s.cal), points = between(lineOf(s.day), LOCKED, s.mean);
    x.beginPath(); trace(points, X, Y); x.lineTo(X(P), Y(0)); x.lineTo(X(0), Y(0)); x.closePath(); x.fillStyle = rgb(orange, 0.24 * there); x.fill();
    x.strokeStyle = rgb(ink, 0.7 * there); x.lineWidth = 1.5; x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(P), Y(0)); x.stroke();
  }

  // The calendar: every day in its own cell, a week to a row, and each row hides what is behind it. On the way
  // there and back a day is somewhere between its cell and the pile, the ones near the followed day first.
  const turn = (i, s) => { const far = Math.abs(i - (s.next > 0.5 ? s.day : TUESDAY)) / N; return ease(clamp(s.cal * 1.5 - far * 0.5)); };
  function place(i, away) {                                                                // away: 0 in the calendar, 1 in the pile
    const row = rowOf(i), left = cal.left + (i % 7) * cal.cell;
    return { row, left, x: (j) => mix(left + (j / P) * cal.cell, X(j), away), y: (v) => mix(row - (v - LOW) * cal.tall, Y(v), away) };
  }
  function calendar(s, air, ink, orange) {
    if (s.cal < 0.004 && s.trail < 0.01) return;
    const { intro, wide } = view, deep = cal.step * 1.7;
    for (let i = 0; i < N; i++) {
      const t = turn(i, s), p = place(i, 1 - t), long = inside(i), grow = intro >= 1 ? 1 : ease((intro * 1.3 - i / N) / 0.3);
      const passed = long && i <= s.day ? s.trail * 0.62 * ease((s.day - i) / 2) : 0, alpha = mix(passed, long || resting(i) ? 1 : 0.4, ease(t * 1.5)) * grow;
      if (alpha < 0.01) continue;
      const y = grow < 1 ? (v) => p.y(LOW + (v - LOW) * grow) : p.y;
      if (t > 0.3) {                                                                      // the ground under the line, with a wash of its colour
        const cover = ease((t - 0.3) / 0.7), end = Math.min(p.row + deep, cal.bed + 3);
        x.beginPath(); x.moveTo(p.x(0) - 0.4, end); trace(LINES[i], p.x, y, false); x.lineTo(p.x(P) + 0.4, end); x.closePath();
        x.globalAlpha = cover * grow; x.fillStyle = air; x.fill(); x.globalAlpha = 1;
        if (long || resting(i)) { x.fillStyle = rgb(long ? orange : ink, (long ? 0.17 : 0.085) * cover * grow); x.fill(); }
      }
      x.beginPath(); trace(LINES[i], p.x, y);
      x.strokeStyle = rgb(long ? orange : ink, alpha); x.lineWidth = mix(1.1, long || resting(i) ? (wide ? 2 : 1.5) : 1, t); x.stroke();
    }
  }

  // The words on the picture, each beside what it names.
  const put = (el, left, top, alpha) => { el.style.transform = `translate(${left}px,${top}px) translate(-50%,-50%)`; el.style.opacity = alpha; };
  function words(s, weight) {
    const flat = ease(1 - s.cal * 2), [work, rest] = $('names').children, [asleep, lunch, lights] = $('marks').children, line = LINES[TUESDAY];
    $('axis').style.transform = `translateY(${base + 12}px)`; $('axis').style.opacity = flat;
    $('week').style.opacity = $('months').style.opacity = ease(s.cal * 2 - 1) * (view.intro < 1 ? ease(view.intro * 2) : 1);
    put(asleep, X(9), Y(line[8]) + 24, s.marks * flat); put(lunch, X(24), Y(line[24]) + 22, s.marks * flat); put(lights, X(38), Y(line[38]) - 24, s.marks * flat);
    let top = 0, low = 0;
    weight.forEach((w, m) => { top += w * NAMES[m].top; low += w * NAMES[m].low; });
    put(work, X(14.5), Y(top) - 24, s.names * flat); put(rest, X(26), Y(low) + 22, s.names * flat);
    $('tag').classList.toggle('is-on', s.share > 0.6); $('tag').style.transform = `translate(${X(P / 2)}px,${mix(Y(0), Y(LOCKED[24]), 0.5)}px) translate(-50%,-50%)`;
  }

  // ---------- Words that follow the picture ----------
  const LOOKS = { workday: 'a workday', saturday: 'a Saturday', sunday: 'a Sunday' };
  const dated = (i) => { const [d] = DAYS[i]; return `${WEEK[i % 7]}, ${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`; };
  let told = -1;
  function tellDay(i) {
    if (i === told) return;
    told = i;
    $('year').textContent = `Day ${i - FIRST + 1}`;
    $('year-note').textContent = `${dated(i)}.\nIt looked like ${LOOKS[DAYS[i][1]]}.`;
  }
  tellDay(LAST);
  function speak(k, p) { if (k === 5) tellDay(Math.round(rolled(p))); }
  const tale = stage({ beats: BEATS, end: END, lead: { 5: 0 }, keys: KEYS, explore: EXPLORE, yours, still: { day: 0.01 }, size, follow, words: speak, draw });

  // ---------- The reader's handle: the day ----------
  const slider = $('days');
  slider.max = N - 1; slider.value = MIDDLE;
  function tell() {
    const [d, looks] = DAYS[yours.day], holiday = D.holidays[d];
    $('answer').textContent = `It looked like ${LOOKS[looks]}.`;
    $('answer-note').textContent = `${dated(yours.day)}.${holiday ? ` ${holiday}.` : inside(yours.day) ? ` Day ${yours.day - FIRST + 1} of ${D.weekend.days}.` : ''}`;
    slider.setAttribute('aria-valuetext', `${$('answer-note').textContent} ${$('answer').textContent}`);
  }
  slider.addEventListener('input', () => { yours.day = Number(slider.value); yours.used = true; tell(); tale.wake(); });
})();
