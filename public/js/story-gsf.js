// The picture on /lab/brazil-gsf: how much of the power they may sell Brazil's big dams really deliver, the GSF. First it
// explains the idea: one empty glass, a dam that has sold its 100 MW before the water comes; sixteen dams one below the
// other on the same water, where one that holds it back leaves the rest short; eight dams whose glasses turn into one pot,
// at one level; and the first glass again, filled to that level. Then a glass is a year: the line is 100% of what the dams
// may sell, the black is what they delivered, the orange is water that came and never became power. Then the hours that
// water goes over the top, by night and by day, and at the end what each year brings that first dam, and how many of its MW
// to sell ahead. The data is in the page (src/lib/stories/gsf.mjs), the stage in public/js/story.js.
(() => {
  const { $, clamp, mix, ease, rgb, stage, ORANGE } = window.Story;
  const D = JSON.parse($('data').textContent), YEARS = D.years, N = YEARS.length, { value: VALUE, swing: SWING, years: PAID, average: AVERAGE } = D.dam;
  const DROUGHT = YEARS.findIndex((y) => y.year === 2021), WET = YEARS.findIndex((y) => y.year === 2023), DAMS = D.pool.dams;
  const RIVER = D.river, HOLDS = RIVER.findIndex((d) => d.dam === 'FURNAS'), MINE = HOLDS + 5; // The reader's dam is one of those below.
  const PEAK = Math.max(...D.day.before, ...D.day.after), MOST = Math.max(...VALUE, ...VALUE.map((v, i) => v + 100 * SWING[i]));
  /** What each year brings in, in R$ million, when the dam sells `sold` of its 100 MW ahead. */
  const paid = (sold) => VALUE.map((v, i) => v + sold * SWING[i]);

  // ---------- The steps: where each one comes on the page, and what the picture shows there ----------
  // glass, river, pool, hours, money: which of the five pictures is there. all: 0 is one glass alone, 1 is the eight. fill:
  // how much of its black is in. wet: the orange of the year it rained. orange: the orange of every year. only: how far the
  // other glasses step back. yours: the glass is the reader's dam and counts in MW. hold: one dam on the river holds its
  // water back. free: and lets it go again. level: 0 is what each dam made, 1 the one share they all get. late: 0 is the day
  // before the solar panels, 1 the day since. dark: the light. sold: the MW the reader's dam sells ahead.
  const BEATS = [0, 1, 2, 4.1, 6.2, 7.2, 8.2, 9.2, 10.2, 11.2, 12.2, 13.2], END = 14, EXPLORE = 11, FLOW = 2, POOL = 3;
  const KEYS = [{ glass: 1, river: 0, pool: 0, hours: 0, money: 0, all: 1, fill: 1, wet: 1, orange: 1, only: 0, yours: 0, hold: 0, free: 0, level: 0, late: 0, dark: 0, sold: 100, pad: 0 }];
  const key = (change) => KEYS.push({ ...KEYS.at(-1), ...change });
  key({ all: 0, fill: 0, wet: 0, orange: 0, yours: 1, pad: 1 });          // your dam, sold and still empty
  key({ glass: 0, river: 1 });                                           // sixteen dams on the same water
  key({ river: 0, pool: 1 });                                            // one pot
  key({ pool: 0, glass: 1, fill: 1 });                                   // your dam again: 73 MW of 100
  key({ all: 1, yours: 0 });                                             // every year
  key({ wet: 1, only: 1 });                                              // it rained
  key({ orange: 1, only: 0 });                                           // three times
  key({ glass: 0, hours: 1, dark: 1 });                                  // four in the morning
  key({ late: 1, dark: 0 });                                             // noon
  key({ hours: 0, money: 1 });                                           // what the years bring your dam
  key({ pad: 2 });                                                       // the reader's turn
  const yours = { sold: 100, used: false };
  let way = 0;
  function follow(s, p, k, mine) {
    way = p;
    // While the words about the river are there, one dam holds its water and lets it go again; then the glasses become a pot.
    s.hold = clamp((p - BEATS[FLOW] - 0.02) / 0.62); s.free = clamp((p - BEATS[FLOW] - 0.84) / 0.4);
    s.level = clamp((p - BEATS[POOL] - 0.22) / 0.7);
    if (k === EXPLORE && mine) s.sold = yours.sold;
  }

  // ---------- Fitting the screen ----------
  let W = 0, H = 0, x = null, view = null, pads = [], tops = [];
  const box = {};
  function size(v) {
    view = v; ({ W, H, x } = v);
    const { wide, steps, bottom } = v, caption = $('caption').offsetHeight;
    // Room for the longest texts the picture brings with it.
    const said = ['answer', 'answer-note'].map((n) => [$(n), $(n).innerHTML]);
    tell(100);
    const under = (list) => Math.max(...list.map((i) => bottom(steps[i])));
    const pad = wide ? 40 : 20;
    box.left = wide ? W * 0.45 : pad; box.width = W - pad - box.left;
    // The space over the picture: the words of the steps that share it, and the line's own name.
    tops = wide ? [150, 150, 150] : [under([0]) + 58, under(steps.map((_, i) => i).slice(1, EXPLORE)) + 58, under([EXPLORE]) + 54];
    pads = [wide ? 74 : caption + 58, wide ? 74 : 54, wide ? 146 : 122];
    said.forEach(([el, html]) => { el.innerHTML = html; });
  }

  // ---------- Drawing ----------
  const PAPER = [251, 250, 247], NIGHT = [14, 17, 21], INK = [25, 25, 25], WHITE = [251, 250, 247], SUN = [247, 188, 47];
  const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  let base = 0, line = 0, unit = 0, cash = 0, ink = INK, orange = ORANGE.day;
  /** One picture leaves before the next one comes. */
  const there = (v) => ease(v * 2 - 1);

  /** Where a glass stands: in its place among the eight. Only the drought's has stood alone in the middle before, and once it
   *  is back in its place the others come up beside it. */
  function place(i, all) {
    const cell = box.width / N, gap = clamp(cell * 0.16, 5, 16), solo = Math.min(box.width * 0.46, view.wide ? 250 : 190);
    const t = i === DROUGHT ? ease(all * 1.6) : 1;
    return { x: mix(box.left + (box.width - solo) / 2, box.left + i * cell + gap / 2, t), w: mix(solo, cell - gap, t) };
  }
  const others = (all) => ease(all * 2.6 - 1.6);
  /** Where the eight dams stand, and the pot they become: the gaps close as they join. */
  function beside(i, joined) {
    const all = Math.min(box.width, view.wide ? 620 : 420), left = box.left + (box.width - all) / 2, gap = mix(view.wide ? 16 : 9, 0, joined), w = (all - gap * (DAMS.length - 1)) / DAMS.length;
    return { x: left + i * (w + gap), w, left, all };
  }
  const joining = (s) => ease(s.level * 2.2), levelling = (s) => ease(s.level * 1.9 - 0.9);
  /** Heights along the river: the water above the first dam at the line, the foot of the last one on the ground. */
  const metres = (m) => base - ((m - RIVER.at(-1).foot) / (RIVER[0].level - RIVER.at(-1).foot)) * (base - line);
  /** How full a dam on the river is. The ones below the one that holds run short one after the other, and fill again. */
  const wave = (t, i) => ease(t * 2.2 - (i - HOLDS) * 0.1);
  const full = (s, i) => (i <= HOLDS ? 1 : 1 - 0.9 * wave(s.hold, i) * (1 - wave(s.free, i)));
  /** The outline of water up to a height, with a surface that rocks as the page moves. */
  function body(px, w, height, i) {
    const top = base - height, rock = Math.min(w * 0.05, 7, height / 2) * (view.calm ? 0.6 : Math.sin(way * 5 + i * 1.7) * 0.9 + 0.1);
    x.moveTo(px, top);
    x.bezierCurveTo(px + w * 0.3, top - rock * 1.6, px + w * 0.7, top + rock * 1.6, px + w, top);
    x.lineTo(px + w, base); x.lineTo(px, base); x.closePath();
  }
  function water(px, w, height, colour, alpha, i) {
    if (height < 0.4 || alpha < 0.01) return;
    x.beginPath(); body(px, w, height, i); x.fillStyle = rgb(colour, alpha); x.fill();
  }
  function walls(p, alpha) {
    const lip = line - Math.min(18, unit * 9);
    x.strokeStyle = rgb(ink, alpha); x.lineWidth = 1.4;
    x.beginPath(); x.moveTo(p.x, lip); x.lineTo(p.x, base); x.lineTo(p.x + p.w, base); x.lineTo(p.x + p.w, lip); x.stroke();
  }
  function ground(alpha) { x.strokeStyle = rgb(ink, 0.8 * alpha); x.lineWidth = 1.4; x.beginPath(); x.moveTo(box.left, base); x.lineTo(box.left + box.width, base); x.stroke(); }

  function draw(s) {
    const night = s.dark > 0.5, a = Math.min(1, Math.floor(s.pad));
    view.night(night);
    ink = blend(INK, WHITE, s.dark); orange = blend(ORANGE.day, ORANGE.night, s.dark);
    base = H - mix(pads[a], pads[a + 1], s.pad - a); line = mix(tops[a], tops[a + 1], s.pad - a);
    // A year can bring in more than the average, so on the money the line comes down to leave room for the best one.
    line = mix(line, base - ((base - line + 26) * AVERAGE) / MOST, ease(s.money));
    unit = (base - line) / 100; cash = (base - line) / AVERAGE; // Pixels for 1% of the guarantee, and for R$1 million.
    x.fillStyle = rgb(blend(PAPER, NIGHT, s.dark)); x.fillRect(0, 0, W, H);
    x.lineJoin = 'round'; x.lineCap = 'butt';
    glasses(s); river(s); pot(s); hours(s); money(s);
    words(s);
  }

  function glasses(s) {
    const on = there(s.glass);
    if (on < 0.01) return;
    for (let i = 0; i < N; i++) {
      const alone = i === DROUGHT, y = YEARS[i], p = place(i, s.all), seen = (alone ? 1 : others(s.all)) * on;
      const back = i === WET ? 1 : mix(1, 0.24, ease(s.only)), up = view.intro < 1 ? ease(view.intro * 1.5 - i * 0.06) : 1;
      if (seen < 0.01) continue;
      const black = y.delivered * s.fill * up * unit * on, more = y.orange * (i === WET ? Math.max(s.wet, s.orange) : s.orange) * up * unit * on;
      if (more > 0.5) water(p.x, p.w, black + more, orange, seen * back, i);
      water(p.x, p.w, black, ink, seen * back, i + 0.5);
      walls(p, seen * mix(1, 0.5, s.only * (i !== WET)));
    }
  }

  /** Sixteen dams, one below the other, at their real heights: the water behind each one, its wall, and the land. */
  function river(s) {
    const on = there(s.river);
    if (on < 0.01) return;
    const cell = box.width / RIVER.length, left = (i) => box.left + i * cell, bed = (i) => Math.max(RIVER[i].level, i ? RIVER[i - 1].foot : 0);
    x.beginPath(); x.moveTo(box.left, base);
    RIVER.forEach((d, i) => { x.lineTo(left(i), metres(bed(i))); x.lineTo(left(i + 1), metres(d.foot)); });
    x.lineTo(box.left + box.width, base); x.closePath(); x.fillStyle = rgb(ink, 0.09 * on); x.fill();
    RIVER.forEach((d, i) => {
      const top = mix(d.foot, d.level, full(s, i) * on), from = left(i) + ((bed(i) - top) / (bed(i) - d.foot)) * cell, holds = i === HOLDS ? ease(s.hold * 3) * (1 - ease(s.free * 3)) : 0;
      x.beginPath(); x.moveTo(from, metres(top)); x.lineTo(left(i + 1), metres(top)); x.lineTo(left(i + 1), metres(d.foot)); x.closePath();
      x.fillStyle = rgb(ink, on); x.fill();
      x.beginPath(); x.moveTo(left(i + 1), metres(d.level) - 3 - 5 * holds); x.lineTo(left(i + 1), metres(d.foot));
      x.strokeStyle = rgb(ink, on); x.lineWidth = mix(2, 5, holds); x.stroke();
    });
  }

  /** Eight dams in the drought: what each one made, and then, as their glasses join into one pot, the share they all get. */
  function pot(s) {
    const on = there(s.pool);
    if (on < 0.01) return;
    const joined = joining(s), { left, all } = beside(0, joined), lip = line - Math.min(18, unit * 9);
    x.beginPath(); // All of it filled at once, so that no light shows between two that have joined.
    DAMS.forEach((d, i) => { const p = beside(i, joined); body(p.x, p.w + (joined > 0.99 && i < DAMS.length - 1 ? 0.7 : 0), mix(d.own, D.pool.credited, levelling(s)) * unit * on, i); });
    x.fillStyle = rgb(ink, on); x.fill();
    for (let i = 0; i < DAMS.length; i++) walls(beside(i, joined), on * (1 - joined));
    x.strokeStyle = rgb(ink, on * joined); x.lineWidth = 1.4;
    x.beginPath(); x.moveTo(left, lip); x.lineTo(left, base); x.lineTo(left + all, base); x.lineTo(left + all, lip); x.stroke();
  }

  /** The water let go in each hour of an average day. The day before the panels stays as an outline. */
  function hours(s) {
    const on = there(s.hours);
    if (on < 0.01) return;
    const cell = box.width / 24, gap = clamp(cell * 0.2, 1.5, 6), tall = (base - line) * 0.94;
    const sun = ease(s.late);
    if (sun > 0.01) {
      const r = view.wide ? 40 : 26; // It stands over noon, where the bars are tallest.
      x.beginPath(); x.arc(box.left + 12.5 * cell, mix(base, line - (view.wide ? 62 : 30), sun), r, 0, 7); x.fillStyle = rgb(SUN, sun * on); x.fill();
    }
    for (let h = 0; h < 24; h++) {
      const v = mix(D.day.before[h], D.day.after[h], ease(s.late * 1.35 - Math.abs(h - 12) * 0.025)) / PEAK;
      x.fillStyle = rgb(orange, on); x.fillRect(box.left + h * cell + gap / 2, base - v * tall * on, cell - gap, v * tall * on);
    }
    if (sun > 0.01) {
      x.beginPath();
      for (let h = 0; h < 24; h++) { const y = base - (D.day.before[h] / PEAK) * tall * on; x.lineTo(box.left + h * cell, y); x.lineTo(box.left + (h + 1) * cell, y); }
      x.strokeStyle = rgb(ink, sun * on); x.lineWidth = 2; x.stroke();
    }
    ground(on);
  }

  /** What each year brings in. The worst one is solid. */
  function money(s) {
    const on = there(s.money);
    if (on < 0.01) return;
    const pay = paid(s.sold), worst = pay.indexOf(Math.min(...pay)), cell = box.width / pay.length, gap = clamp(cell * 0.18, 3, 14);
    pay.forEach((v, i) => {
      const high = Math.max(1, v * cash) * on;
      x.fillStyle = rgb(ink, (i === worst ? 1 : 0.3) * on);
      x.fillRect(box.left + i * cell + gap / 2, base - high, cell - gap, high);
    });
    ground(on);
  }

  // ---------- The words on the picture ----------
  const put = (el, left, top, alpha, shift = '-50%,-50%') => { el.style.transform = `translate(${left}px,${top}px) translate(${shift})`; el.style.opacity = alpha; };
  const million = (v) => `R$${Math.round(v)}M`;
  function words(s) {
    const g = there(s.glass), q = there(s.pool), r = there(s.river), h = there(s.hours), m = there(s.money), intro = view.intro < 1 ? ease(view.intro * 2 - 1) : 1, mine = s.yours > 0.5;
    // The line: all the dams may sell, or what the reader's dam has sold, and under the money the average year. One line.
    const on = Math.max(g, q, m);
    if (on > 0.01) { x.strokeStyle = rgb(ink, on); x.lineWidth = 2.6; x.beginPath(); x.moveTo(box.left - 8, line); x.lineTo(box.left + box.width + 8, line); x.stroke(); }
    const [may, sold, average] = $('line-name').children, over = line - Math.min(18, unit * 9) - 14;
    put(may, box.left - 8, over, Math.max(mine ? 0 : g, q), '0,-50%'); put(sold, box.left - 8, over, mine ? g : 0, '0,-50%'); put(average, box.left - 8, line - 14, m, '0,-50%');
    YEARS.forEach((y, i) => {
      const p = place(i, s.all), seen = (i === DROUGHT ? 1 : others(s.all)) * g * intro, mid = p.x + p.w / 2, dim = i === WET ? 1 : mix(1, 0.35, s.only);
      const top = base - y.delivered * s.fill * unit, number = $('numbers').children[i], came = (i === WET ? Math.max(s.wet, s.orange) : s.orange) * others(s.all);
      if (i === DROUGHT) {
        number.textContent = `${Math.round(y.delivered)}${mine ? ' MW' : '%'}`;
        $('months').children[i].textContent = mine ? (s.fill > 0.5 ? 'your dam, 2021' : 'your dam') : y.year;
      }
      put(number, mid, Math.min(base - 16, top + (view.wide ? 28 : 22)), seen * ease(s.fill * 3 - 2) * dim);
      put($('came').children[i], mid, top - (y.orange * unit) / 2, y.orange * unit > 26 ? seen * dim * ease(came * 3 - 2) : 0);
      put($('months').children[i], mid, base + 17, seen * dim);
    });
    $('months').classList.toggle('is-short', !view.wide && s.all > 0.5);
    const mineAt = place(DROUGHT, 0);
    put($('gap').children[0], mineAt.x + mineAt.w / 2, line + ((100 - YEARS[DROUGHT].delivered) * unit) / 2, mine ? g * (1 - ease(s.all * 5)) * ease(s.fill * 4 - 3) : 0);
    const [first, last, holds, own] = $('river').children, step = box.width / RIVER.length, high = (i) => metres(RIVER[i].level);
    put(first, box.left, line - 16, r, '0,-50%');
    put(last, box.left + box.width, high(Math.max(0, Math.floor((box.width - last.offsetWidth) / step))) - 15, r, '-100%,-50%'); // Over the dams it reaches across.
    put(holds, box.left + (HOLDS + 1) * step + 9, high(HOLDS) - 3, r * ease(s.hold * 3) * (1 - ease(s.free * 2)), '0,-50%');
    put(own, box.left + MINE * step + 3, high(MINE - 1) - 5, r, '0,-100%');
    const [made, get, share] = $('pot').children, middle = box.left + box.width / 2, flat = levelling(s);
    put(made, middle, base + 17, q * (1 - joining(s))); put(get, middle, base + 17, q * ease(flat * 2 - 1));
    put(share, middle, base - D.pool.credited * unit * q + (view.wide ? 36 : 30), q * ease(flat * 2 - 1));
    const cell = box.width / 24;
    [4, 12, 20].forEach((hour, i) => put($('axis').children[i], box.left + (hour + 0.5) * cell, base + 17, h));
    const late = s.late > 0.5, day = late ? D.day.after : D.day.before, top = Math.max(...day), at = day.indexOf(top), tag = $('tag');
    tag.children[0].textContent = `${Math.round(late ? D.day.share.after : D.day.share.before)}%`;
    tag.children[1].textContent = late ? 'at noon,\nsince 2023' : 'at 4 am,\nuntil 2019';
    tag.classList.toggle('is-on', h > 0.6);
    const tall = (base - line) * 0.94, half = tag.offsetWidth / 2;
    const left = late ? box.left + (at + 0.5) * cell + (view.wide ? 64 : 42) + half : box.left + (at + 0.5) * cell;
    tag.style.transform = `translate(${clamp(left, box.left + half, box.left + box.width - half)}px,${base - (top / PEAK) * tall - (late ? (view.wide ? 62 : 30) : view.wide ? 62 : 48)}px) translate(-50%,-50%)`;
    const evening = Math.max(...D.day.after.slice(17, 23)); // Over the evening's bars, where the sky is empty.
    put($('was').children[0], box.left + 20.2 * cell, base - (evening / PEAK) * tall - 26, h * ease(s.late * 3 - 2));
    const pay = paid(s.sold), low = Math.min(...pay), best = Math.max(...pay), year = box.width / pay.length, [bad, good] = $('marks').children;
    $('names').classList.toggle('is-close', !view.wide);
    pay.forEach((v, i) => put($('names').children[i], box.left + (i + 0.5) * year, base + 17, m * (v === low || v === best || view.wide || i % 2 === 0 ? 1 : 0)));
    bad.textContent = million(low); good.textContent = million(best);
    const across = (v, el) => clamp(box.left + (pay.indexOf(v) + 0.5) * year, box.left + el.offsetWidth / 2, box.left + box.width - el.offsetWidth / 2);
    put(bad, across(low, bad), base - low * cash - 13, m); put(good, across(best, good), base - best * cash - 13, m);
  }

  // ---------- The reader's handle: how many MW to sell ahead ----------
  function tell(sold) {
    const pay = paid(sold), low = Math.min(...pay), high = Math.max(...pay), year = (v) => PAID[pay.indexOf(v)];
    $('answer').textContent = `Sell ${sold} MW. Worst year: R$${Math.round(low)} million.`;
    $('answer-note').textContent = `That’s ${year(low)}. The best, ${year(high)}, brings in R$${Math.round(high)} million. An average year stays at R$${Math.round(AVERAGE)} million.`;
  }
  const tale = stage({ beats: BEATS, end: END, keys: KEYS, explore: EXPLORE, yours, still: { sold: 0.05 }, size, follow, draw });
  const slider = $('sold');
  slider.value = yours.sold;
  slider.addEventListener('input', () => {
    yours.sold = Number(slider.value); yours.used = true;
    tell(yours.sold); slider.setAttribute('aria-valuetext', `${$('answer').textContent} ${$('answer-note').textContent}`);
    tale.wake();
  });
})();
