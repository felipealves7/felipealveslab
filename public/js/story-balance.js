// The picture on /lab/aviation-reliability: what an average delay is made of, and what it leaves out. Every dot is
// a flight, or a thousand of them, standing on a ruler at the minute it landed, early or late. The ruler balances
// at the average. A cancelled flight never lands, so it has no minute, no place on the ruler and no weight. The
// scroll follows one airport for one day, then the whole country for eight months, twice; at the end the reader
// cancels the latest flights. The data is in the page (src/lib/stories/balance.mjs), the stage in public/js/story.js.
(() => {
  const { $, clamp, mix, ease, rgb, stage, ORANGE } = window.Story;
  const D = JSON.parse($('data').textContent), { day: DAY, years: [BEFORE, NOW], from: FROM, late: LATE, end: END, dot: DOT } = D;
  const EVERY = 15, NONE = 185, GRIP = 18;                               // the reader's handle: every late flight cancelled, and none, and half its width
  const landed = DAY.flights.filter((f) => f[2] !== null), lost = DAY.cancelled;
  const mean = (y) => y.sum / y.landed, whole = (n) => Math.round(n).toLocaleString('en-US');
  // What is left of the last eight months once every flight at least `cut` minutes late is cancelled.
  const LEFT = new Map();
  for (let cut = EVERY; cut <= NONE; cut += 5) {
    let n = NOW.landed, sum = NOW.sum;
    const cancel = (flights, minutes) => { n -= flights; sum -= minutes; };
    if (cut < NONE) { cancel(...NOW.after); NOW.minutes.forEach((k, i) => { if (FROM + i >= cut) cancel(k, k * (FROM + i)); }); }
    LEFT.set(cut, { gone: NOW.landed - n, mean: sum / n });
  }
  /** How many of a year's flights had landed by any moment of the ruler, even in the middle of a minute. Its last stretch shares out its own. */
  function landedBy(y) {
    const per = [...y.minutes], sums = [0];
    per[0] += y.before[0];
    for (const n of per) sums.push(sums.at(-1) + n);
    return (m) => { const i = clamp(m - FROM, 0, per.length), k = Math.floor(i); return i < per.length ? sums[k] + per[k] * (i - k) : sums.at(-1) + y.after[0] * clamp((m - LATE) / (END - LATE)); };
  }
  const landedNow = landedBy(NOW);
  // Chance that is the same on every visit, so that the rain is the same rain.
  let seed = 7;
  const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // ---------- The steps: where each one comes on the page, and what the picture shows there ----------
  // one: 1 while the picture is one airport's day, and day: how much of that day has gone by. all: how much of the
  // eight months has come down. year: 0 for the first year, 1 for the second. gone, goneAll: how many of the
  // cancelled have fallen, of the day and of the months. early: 1 leaves only the flights that landed early in full
  // ink. held: 1 while the ruler can't tip. mean: where it balances, and at: where the point under it stands. cut:
  // the minute from which the reader cancels. when, average: the words on the picture. foot: how much room there is
  // under it. yours: 1 in the reader's step.
  const BEATS = [0, 1, 2.7, 3.8, 5.1, 6.3, 7.6, 8.8], STOP = 9.7, RAIN = 1, BALANCE = 3, EXPLORE = 7;
  const KEYS = [{ one: 0, day: 0, all: 1, year: 1, gone: 0, goneAll: 1, early: 0, held: 0, mean: mean(NOW), at: mean(NOW), cut: 200, when: 0, average: 1, foot: 0, yours: 0 }];
  const key = (change) => KEYS.push({ ...KEYS.at(-1), ...change });
  key({ one: 1, day: 1, all: 0, goneAll: 0, held: 1, mean: mean(DAY), at: 0, when: 1, average: 0, foot: 1 }); // one Tuesday, one airport
  key({ early: 1, when: 0 });                                                                                // most of them early
  key({ early: 0, held: 0, at: mean(DAY), average: 1 });                                                     // the average
  key({ gone: 1 });                                                                                          // the ones it leaves out
  key({ one: 0, gone: 0, all: 1, year: 0, goneAll: 1, mean: mean(BEFORE), at: mean(BEFORE), when: 1 });       // eight months
  key({ year: 1, mean: mean(NOW), at: mean(NOW) });                                                          // a year later
  key({ yours: 1, foot: 2 });                                                                                // the reader's turn
  const yours = { cut: NONE, used: false };

  function follow(s, p, k) {
    // The day goes by for as long as its words are there, and it is over when the next ones come.
    if (k === RAIN) s.day = clamp((p - BEATS[RAIN] + 0.62) / (BEATS[RAIN + 1] - BEATS[RAIN] - 0.5));
    // The point goes in where the timetable says, the ruler tips, and the point moves to where it balances.
    if (k === BALANCE) {
      const way = (p - BEATS[BALANCE] + 0.82) / 0.95;
      s.average = ease(way * 5); s.held = 1 - ease((way - 0.16) * 5); s.at = mix(0, mean(DAY), ease(way * 2 - 1));
    }
    if (k === EXPLORE) { s.cut = yours.cut === NONE ? 200 : yours.cut; s.mean = s.at = LEFT.get(yours.cut).mean; }
  }

  // ---------- Fitting the screen ----------
  let W = 0, H = 0, x = null, view = null, one = null, all = null;
  const ruler = {}, room = { under: [], over: [], floor: [] };           // for the title, the steps and the reader's step
  const X = (m) => ruler.left + (m - FROM) * ruler.minute;
  function size(v) {
    view = v; ({ W, H, x } = v);
    const { wide, steps, bottom } = v, caption = $('caption').offsetHeight;
    // Room for the longest texts the reader's step can say.
    const said = ['answer', 'answer-note'].map((n) => [$(n), $(n).innerHTML]);
    $('answer').textContent = answer(-10.2); $('answer-note').textContent = consequence(25);
    const below = (list) => (wide ? 116 : Math.max(...list.map((i) => bottom(steps[i]))) + 14);
    room.over = [below([0]), below([1, 2, 3, 4, 5, 6]), below([7])];
    said.forEach(([el, html]) => { el.innerHTML = html; });
    ruler.left = wide ? Math.round(W * 0.43) : 22; ruler.right = W - (wide ? 44 : 14); ruler.tall = wide ? 38 : 27;
    ruler.minute = (ruler.right - ruler.left) / (END - FROM); ruler.row = (ruler.right - ruler.left) / ROW;
    // From the bottom up: the cancelled flights and their number, the average, the point, the ruler. The reader can cancel ten rows of them.
    const low = wide ? 206 : W > 600 ? 154 : 142, lift = wide ? 0 : caption + 12, floor = wide ? 30 : 18, rows = Math.ceil((NOW.cancelled + LEFT.get(EVERY).gone) / DOT / ROW);
    room.under = [low + lift, low, Math.ceil((wide ? 194 : 138) + rows * ruler.row)]; room.floor = [floor + lift, floor, floor];
    const high = (i) => H - room.under[i] - room.over[i];
    seed = 7; one = pileOfDay(high(1)); all = pileOfAll(Math.min(high(0), high(1), high(2)));
    const slider = $('cut').parentElement.style;
    slider.left = `${X(EVERY)}px`; slider.width = `${X(NONE) - X(EVERY)}px`;
  }
  /** One airport's day, a dot to a flight, in the order they were due to leave. A column is a whole number of minutes, so
      that none holds more of them than its neighbours: as many as give the biggest dots that fit the room. */
  function pileOfDay(tall) {
    let best = { g: 0 };
    for (let k = 1; k <= 8; k++) {
      const high = new Map(), places = landed.map(([, , m]) => { const c = Math.floor((clamp(m, FROM, END - 1) - FROM) / k), r = high.get(c) ?? 0; high.set(c, r + 1); return [c, r]; });
      const across = k * ruler.minute, g = Math.min(across, tall / Math.max(...high.values()), clamp(W / 48, 8, 14));
      if (g > best.g) best = { g, across, places };
    }
    const { g, across, places } = best, [first, last] = [DAY.flights[0][0], DAY.flights.at(-1)[0]];
    return { g, dots: landed.map(([time, , m], i) => ({ x: ruler.left + (places[i][0] + 0.5) * across, up: (places[i][1] + 0.5) * g, late: m >= 0, when: (time - first) / (last - first) })) };
  }
  /** The country's eight months, a thousand flights to a dot, both years standing in the same places. */
  function pileOfAll(tall) {
    const most = Math.max(...BEFORE.minutes, ...NOW.minutes) / DOT, g = Math.sqrt((tall * ruler.minute) / most), across = g / ruler.minute;
    const [first, second] = [columns(BEFORE, across), columns(NOW, across)], dots = [];
    first.forEach((_, c) => {
      const n = Math.max(first[c], second[c]), when = Array.from({ length: n }, chance).sort((a, b) => a - b);
      for (let r = 0; r < n; r++) dots.push({ column: c, x: ruler.left + (c + 0.5) * g, up: (r + 0.5) * g, when: when[r], first: r < first[c], second: r < second[c], away: 0, quick: 1 / mix(420, 900, chance()) });
    });
    // The order in which the reader cancels them, from the latest flight.
    dots.filter((d) => d.second).sort((a, b) => b.x - a.x || b.up - a.up).forEach((d, i) => { d.turn = i; });
    return { g, dots, still: drawnOnce(dots.filter((d) => d.first && d.second), g * 0.45, Math.ceil(Math.max(...first, ...second) * g)) };
  }
  /** Dots that stay where they are, drawn once. A frame then copies as many columns as stand still, instead of thousands of dots. */
  function drawnOnce(dots, r, tall) {
    const sheet = document.createElement('canvas'), pen = sheet.getContext('2d'), sharp = view.cv.width / W;
    sheet.width = Math.ceil((ruler.right - ruler.left) * sharp); sheet.height = tall * sharp;
    pen.scale(sharp, sharp); pen.fillStyle = rgb(INK); pen.beginPath();
    for (const d of dots) { pen.moveTo(d.x - ruler.left + r, tall - d.up); pen.arc(d.x - ruler.left, tall - d.up, r, 0, TAU); }
    pen.fill();
    return (width, top) => { const w = Math.min(sheet.width, Math.round(width * sharp)); x.drawImage(sheet, 0, 0, w, sheet.height, ruler.left, top - tall, w / sharp, tall); };
  }
  /** Whole dots for each column of the ruler, `across` minutes wide, and as many in all as thousands of flights landed. */
  function columns(y, across) {
    const by = landedBy(y);
    const exact = Array.from({ length: Math.round((END - FROM) / across) }, (_, c) => (by(FROM + (c + 1) * across) - by(FROM + c * across)) / DOT), out = exact.map(Math.floor);
    const left = Math.round(y.landed / DOT) - out.reduce((a, b) => a + b, 0);
    exact.map((n, c) => [n % 1, c]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, c]) => { out[c] += 1; });
    return out;
  }

  // ---------- Drawing ----------
  const PAPER = [251, 250, 247], INK = [25, 25, 25], TAU = Math.PI * 2, ROW = 120;    // the cancelled lie 120 to a row
  const fall = (u) => clamp(u) ** 2;
  /** Dots of one colour, gathered and then drawn at once. */
  const heap = (n) => ({ at: new Float32Array(n * 2), n: 0 });
  const INKED = heap(12000), FAINT = heap(4000), LOST = heap(12000), FALLING = heap(1);
  const add = (h, a, b) => { if (h.n < h.at.length) { h.at[h.n++] = a; h.at[h.n++] = b; } };
  function ink(h, r, colour, alpha) {
    if (h.n && alpha > 0.01) {
      x.beginPath();
      for (let i = 0; i < h.n; i += 2) { x.moveTo(h.at[i] + r, h.at[i + 1]); x.arc(h.at[i], h.at[i + 1], r, 0, TAU); }
      x.fillStyle = rgb(colour, alpha); x.fill();
    }
    h.n = 0;
  }

  function draw(s) {
    const { wide, dt } = view, i = Math.min(1, Math.floor(s.foot)), t = s.foot - i, between = (list) => mix(list[i], list[i + 1], t);
    const top = H - between(room.under), sky = between(room.over), floor = H - between(room.floor), under = top + ruler.tall, px = X(s.at);
    const tip = clamp((s.mean - s.at) * 0.0062, -0.085, 0.085) * (1 - s.held), cos = Math.cos(tip), sin = Math.sin(tip);
    // The ruler and all that stands on it turn around the point it rests on.
    const turn = (a, b) => [px + (a - px) * cos - (b - under) * sin, under + (a - px) * sin + (b - under) * cos];
    const lie = (n, gap) => [ruler.left + ((n % ROW) + 0.5) * gap, floor - Math.floor(n / ROW) * gap];
    const intro = view.intro < 1 ? ease(view.intro) : 1;
    let moving = false;
    x.fillStyle = rgb(PAPER); x.fillRect(0, 0, W, H);

    const turned = (paint) => { x.save(); x.translate(px, under); x.rotate(tip); x.translate(-px, -under); paint(); x.restore(); };
    turned(() => {
      x.strokeStyle = rgb(INK, 0.28); x.lineWidth = 1; x.beginPath(); x.moveTo(X(0), top); x.lineTo(X(0), sky); x.stroke();
      drawRuler(top, s.yours);
    });

    x.save(); x.beginPath(); x.rect(0, sky - 8, W, H); x.clip();                         // the rain starts under the words
    if (s.one > 0.01) {                                                                  // one airport's day
      const { g, dots } = one, r = g * 0.44 * mix(0.3, 1, s.one), gap = Math.min(g * 1.25, (ruler.right - ruler.left) / lost);
      for (const d of dots) {
        const u = (s.day - d.when * 0.84) / 0.16;
        if (u > 0) add(d.late ? FAINT : INKED, ...turn(d.x, mix(sky - 40, top - d.up, fall(u))));
      }
      ink(INKED, r, INK, s.one); ink(FAINT, r, INK, s.one * mix(1, 0.2, s.early));
      for (let n = 0; n < lost; n++) {
        const u = clamp((s.gone * 1.5 - n / lost) / 0.5), [a, b] = lie(n, gap);
        if (u > 0) add(LOST, mix(mix(ruler.left, X(60), ((n * 7) % lost) / lost), a, ease(u)), mix(sky - 40, b, fall(u)));
      }
      ink(LOST, r, ORANGE.day, s.one);
    }
    const rain = s.all * intro;
    if (rain > 0.001) {                                                                  // the country's eight months
      const { g, dots, still } = all, r = g * 0.45, was = Math.round(BEFORE.cancelled / DOT), is = Math.round(NOW.cancelled / DOT), gone = Math.round((NOW.landed - landedNow(s.cut)) / DOT);
      let steady = rain < 1 ? 0 : Infinity;                                              // the columns before this one stand still
      for (const d of dots) {
        const goal = d.second && d.turn < gone ? 1 : 0;
        // A flight the reader cancels falls in its own time, and goes back up the same way.
        if (d.away !== goal) { d.away = view.calm ? goal : clamp(d.away + (goal ? dt : -dt) * d.quick); moving ||= d.away !== goal; }
        if (goal || d.away > 0) steady = Math.min(steady, d.column);
      }
      if (steady > 0) turned(() => still(steady * g, top));
      for (const d of dots) {
        const u = (rain - d.when * 0.7) / 0.3;
        if (u <= 0 || (d.first && d.second && d.column < steady)) continue;
        const [a, b] = turn(d.x, mix(sky - 40, top - d.up, fall(u)));
        if (d.away > 0) { const [c, e] = lie(is + d.turn, ruler.row); add(LOST, mix(a, c, ease(d.away)), mix(b, e, fall(d.away))); }
        else if (d.first === d.second || (d.second ? s.year > 0.99 : s.year < 0.01)) add(INKED, a, b);
        else if (d.second ? s.year > 0.01 : s.year < 0.99) add(FAINT, a, b);
      }
      ink(INKED, r, INK, 1); ink(FAINT, r, INK, 0.4);
      for (let n = 0; n < is; n++) {
        // The second year's extra ones come down as the year changes.
        const u = clamp((s.goneAll * intro * 1.5 - n / is) / 0.5) * (n < was ? 1 : clamp((s.year * 1.5 - (n - was) / (is - was)) / 0.5)), [a, b] = lie(n, ruler.row);
        if (u >= 1) add(LOST, a, b);
        // On its way down a dot is big enough to be followed, and it shrinks to its size as it lands.
        else if (u > 0) { add(FALLING, mix(mix(ruler.left, ruler.right, ((n * 41) % is) / is), a, ease(u)), mix(sky - 40, b, fall(u))); ink(FALLING, mix(Math.max(r, wide ? 3.4 : 2.8), r, clamp(u * 4 - 3)), ORANGE.day, 1); }
      }
      ink(LOST, r, ORANGE.day, 1);
    }
    x.restore();

    if (s.average > 0.01) {                                                              // the point the ruler rests on
      const w = wide ? 15 : 11, h = wide ? 20 : 15, y = under + (1 - s.average) * 30;
      x.beginPath(); x.moveTo(px, y); x.lineTo(px + w, y + h); x.lineTo(px - w, y + h); x.closePath(); x.fillStyle = rgb(INK, s.average); x.fill();
    }
    words(s, { under, sky, floor });
    return moving;
  }

  // The ruler, marked in minutes: a line every ten, and the hours by name.
  const HOURS = [[0, 'on time', 'center', 0], [60, '1 h late', 'center', 0], [120, '2 h', 'center', 0], [180, '3 h+', 'center', 4]];
  const face = getComputedStyle(document.body).fontFamily;
  function drawRuler(top, handled) {
    const { wide } = view, h = ruler.tall;
    x.fillStyle = rgb(PAPER); x.strokeStyle = rgb(INK); x.lineWidth = wide ? 1.75 : 1.5;
    x.beginPath(); x.roundRect(ruler.left - 8, top, ruler.right - ruler.left + 16, h, 3); x.fill(); x.stroke();
    x.lineWidth = 1; x.beginPath();
    for (let m = FROM; m <= LATE; m += 10) { x.moveTo(X(m), top); x.lineTo(X(m), top + (m % 60 ? 0.2 : 0.34) * h); }
    x.stroke();
    x.font = `700 ${wide ? 15 : 12}px ${face}`;
    // On the smallest phones the first hour has no room for its name.
    const first = X(0) - X(FROM) < 78 ? 'early' : '1 h early';
    for (const [m, name, side, nudge] of [[FROM, first, 'left', -2], ...HOURS]) {
      // The reader's handle slides over the names. One it would cover in part goes out while it is there.
      const half = x.measureText(name).width / 2, middle = X(m) + nudge + (side === 'left' ? half : 0), clear = Math.abs(middle - X(yours.cut)) - half - GRIP;
      x.fillStyle = rgb(INK, mix(1, clamp(clear / 8), handled)); x.textAlign = side; x.fillText(name, X(m) + nudge, top + h - (wide ? 8 : 6));
    }
  }

  // ---------- The words on the picture ----------
  const minutes = (m, places) => { const n = Math.abs(m).toFixed(places); return Number(n) === 0 ? 'on time' : `${n} min ${m < 0 ? 'early' : 'late'}`; };
  const clock = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m % 1440 < 720 ? 'am' : 'pm'}`;
  const put = (el, left, top, alpha) => { el.style.transform = `translate(${left}px,${top}px)`; el.style.opacity = alpha; };
  /** The words by the picture: the flight that has just landed, the months in the pile, or the number that doesn't move. */
  function beside(s) {
    if (s.yours > 0.5) return [`${D.kept}% on time`, 'counting the cancelled'];
    if (s.one < 0.5) return [s.year < 0.5 ? BEFORE.year : NOW.year, D.months];
    const last = landed[one.dots.findLastIndex((d) => d.when * 0.84 + 0.14 <= s.day)];
    return last ? [clock(last[0]), `to ${last[1]}, ${minutes(last[2], 0)}`] : ['', ''];
  }
  function words(s, { under, sky, floor }) {
    const { wide, intro } = view, months = s.one < 0.5, there = intro < 1 ? ease(intro * 3 - 2) : 1;
    beside(s).forEach((text, i) => { $('when').children[i].textContent = text; });
    $('when').style.top = `${sky}px`; $('when').style.opacity = s.when * Math.abs(s.one * 2 - 1);
    $('average').children[0].textContent = months ? minutes(s.mean, s.yours > 0.5 && yours.used ? 1 : 2) : minutes(mean(DAY), 0);
    // It has no number to show until it has found its balance.
    put($('average'), X(s.at), under + (wide ? 24 : 18), clamp(s.average * 2 - 1) * there * (months ? 1 : clamp(2 - Math.abs(s.mean - s.at) / 2)));
    const n = months ? mix(BEFORE.cancelled, NOW.cancelled, s.year) + (s.yours > 0.5 ? LEFT.get(yours.cut).gone : 0) : lost;
    $('cancelled').textContent = `${whole(n)} cancelled`;
    put($('cancelled'), ruler.left, floor - (months ? Math.ceil(n / DOT / ROW) * ruler.row : one.g) - (wide ? 12 : 8), (months ? s.goneAll * (1 - s.one) : s.gone * s.one) * there);
    $('cut').parentElement.style.top = `${under - ruler.tall / 2 - 17}px`;
  }

  // ---------- The reader's handle: how late a flight can be before it is cancelled ----------
  const asked = $('answer-note').innerHTML;
  const answer = (m) => `${minutes(m, 1).replace(' min ', ' minutes ')}, on average.`.replace(/^o/, 'O');
  // A number stays on the same line as its hours or minutes.
  const spell = (m) => { const h = Math.floor(m / 60), rest = m % 60; return [h && `${h}\u00a0hour${h > 1 ? 's' : ''}`, rest && `${rest}\u00a0minutes`].filter(Boolean).join(' '); };
  const consequence = (cut) => `You cancelled ${whole(LEFT.get(cut).gone)} flights, all of them ${spell(cut)} late or more. The number in the corner didn’t move.`;
  const tale = stage({ beats: BEATS, end: STOP, keys: KEYS, explore: EXPLORE, yours, still: { mean: 0.004, at: 0.004, cut: 0.05 }, pace: { at: 260, cut: 130 }, size, follow, draw });
  const slider = $('cut');
  slider.addEventListener('input', () => {
    yours.cut = Number(slider.value); yours.used = true;
    $('answer').textContent = answer(LEFT.get(yours.cut).mean);
    if (yours.cut === NONE) $('answer-note').innerHTML = asked; else $('answer-note').textContent = consequence(yours.cut);
    slider.setAttribute('aria-valuetext', `${$('answer').textContent} ${$('answer-note').textContent}`);
    tale.wake();
  });
})();
