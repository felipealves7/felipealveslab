// The picture on /lab/brazil-power-lunch-and-dinner: one line per Tuesday, 2021 at the back and 2026 at the
// front, each as high as the price climbs above that day's cheapest hour. The scroll walks the sun through one
// Tuesday, then rolls six years of them; at the end the reader drags the sun and the years. The data is in the
// page (src/lib/stories/power.mjs), the stage in public/js/story.js.
(() => {
  const { $, clamp, mix, ease, smooth, at, rgb, isDark, ramp, horizon, stage, ORANGE } = window.Story;
  const D = JSON.parse($('data').textContent);
  const N = D.rows.length, THE_DAY = D.rows.findIndex((r) => r[0] === D.days.tuesday.date);
  const TOP = Math.max(...D.rows.map((r) => Math.max(...r[1]) - Math.min(...r[1])));
  const LINES = D.rows.map((r) => { const low = Math.min(...r[1]); return smooth(r[1].map((p) => (p - low) / TOP)); });
  const lastOf = (year) => D.rows.findLastIndex((r) => r[0].startsWith(year));
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const SUN = '#F7BC2F', FONT = '650 {} Inter, system-ui, sans-serif';

  // What a price makes a ten-minute shower cost, in words.
  const money = (price) => { const c = price * D.cents; return Math.round(c) < 100 ? `${Math.round(c)} cents` : `R$${(c / 100).toFixed(2)}`; };
  const hour = (h) => (h === 0 ? 'midnight' : h === 12 ? 'noon' : h < 12 ? `${h} am` : `${h - 12} pm`);

  // ---------- The steps: where each one comes on the page, and what the picture shows there ----------
  // F: the Tuesday at the front. amp: the height of the land. others: the other Tuesdays. h: the hour, and with it
  // the light and the sun. upto: how far into the day the orange line is drawn. power, hill, lost: what Brazil used,
  // the sun's part of it, what was thrown away. day: 0 the Tuesday, 1 the Sunday. dot, hand: the reader's place on
  // the line, and the arrows beside the sun. pad: the room left under the land. tb: where the words end.
  const BEATS = [0, 1, 2, 3, 4, 5, 6, 7, 7.45, 10.1, 11.1], END = 11.9, ROLL = [7.55, 9.55], EXPLORE = 10;
  const PACE = [[0, lastOf('2021')], [0.3, lastOf('2023')], [0.5, lastOf('2024')], [0.75, lastOf('2025')], [1, N - 1]];
  const KEYS = [{ tb: 0, F: N - 1, amp: 1, others: 1, h: 12, upto: 24, line: 1, power: 0, hill: 0, day: 0, lost: 0, pad: 0, dot: 0, hand: 0, sel: THE_DAY }];
  const key = (change) => KEYS.push({ ...KEYS.at(-1), ...change });
  key({ F: THE_DAY, amp: 0, others: 0.3, h: 6, upto: 6, dot: 1, pad: 1 });                                  // six in the morning
  key({ h: 12, upto: 12 });                                                                               // lunch
  key({ h: 18, upto: 18 });                                                                               // six in the evening
  key({ power: 1, line: 0, others: 0, dot: 0 });                                                          // what Brazil used
  key({ hill: 1 });                                                                                       // the sun
  key({ day: 1, lost: 1, h: 10 });                                                                        // thrown away
  key({ power: 0, hill: 0, lost: 0, F: lastOf('2021'), amp: 1, others: 1, h: 18, upto: 24 });             // 2021
  key({});                                                                                                // the years go by
  key({ F: N - 1, line: 1 });                                                                             // the canyon and the mountains
  key({ F: THE_DAY, dot: 1, hand: 1, pad: 2, h: 12 });                                                    // the reader's turn
  const yours = { day: THE_DAY, h: 12, used: false };

  // The Tuesday at the front while the years go by: quick through the flat ones, slower where the land rises.
  function front(p) {
    const q = clamp((p - ROLL[0]) / (ROLL[1] - ROLL[0]));
    let i = 0;
    while (i < PACE.length - 2 && q > PACE[i + 1][0]) i++;
    const [a, b] = [PACE[i], PACE[i + 1]];
    return mix(a[1], b[1], (q - a[0]) / (b[0] - a[0]));
  }
  function follow(s, p, k) {
    if (k >= 8) { if (k < EXPLORE) s.F = front(p); s.line = p > ROLL[0] ? 1 : 0; }
    s.sel = THE_DAY;
    if (p > BEATS[EXPLORE] - 0.3) { s.F = s.sel = yours.day; s.h = yours.h; }
  }

  // ---------- Fitting the screen ----------
  const land = horizon();
  let shapes = [], sky = null, W = 0, H = 0, x = null, view = null;
  let R = 0, sea = 0, roof = 0, powerTop = 0, captionH = 0;
  const X = (h) => ((h + 0.5) / 24) * W;
  function size(v) {
    view = v; ({ W, H, x } = v);
    const { wide, steps, bottom } = v, steady = W > 700 ? 480 : 240;
    if (steady !== land.steps()) {
      land.size(steady); sky = new Float32Array(steady + 1);
      shapes = LINES.map((c) => Float32Array.from({ length: steady + 1 }, (_, j) => at(c, (j / steady) * 24 - 0.5)));
    }
    R = wide ? 38 : 24;                                                                   // the sun
    sea = wide ? H * 0.5 : Math.max(H * 0.5, bottom(steps[0]) + R * 2.6);                   // the horizon
    roof = wide ? 96 : Math.max(...steps.slice(1).map(bottom));                           // the highest a peak may go
    powerTop = Math.max(...[4, 5, 6].map((i) => bottom(steps[i]))) + (wide ? 26 : 2 * R + 26);
    captionH = $('caption').offsetHeight;
    // Room for the longest texts the reader can bring up.
    const now = [$('answer').innerHTML, $('answer-note').innerHTML];
    $('answer').textContent = `At midnight, that shower cost ${money(Math.max(...D.rows.flatMap((r) => r[1])))}.`;
    $('answer-note').textContent = 'Tuesday, 21 September 2021. Big solar farms were making 3% of Brazil’s power.';
    steps.forEach((b, i) => { KEYS[i].tb = wide ? 90 : bottom(b); });
    [$('answer').innerHTML, $('answer-note').innerHTML] = now;
  }

  // ---------- Drawing ----------
  // The light of the hour: the sky, the sky at the horizon, the ground.
  const LIGHT = ramp([
    [0, '#0E1115', '#161B23', '#0E1115'], [5.05, '#10141A', '#232A36', '#10141A'], [5.95, '#DCE4ED', '#FBE8CF', '#F1F2F1'],
    [7.6, '#F8F7F3', '#FCF4E3', '#F9F8F4'], [9, '#FBFAF7', '#FBFAF7', '#FBFAF7'], [15.6, '#FBFAF7', '#FBFAF7', '#FBFAF7'],
    [17, '#F7EDDF', '#FADDB6', '#F6F0E7'], [17.95, '#14171D', '#3B2B2A', '#0F1216'], [19.2, '#0E1115', '#1A2029', '#0E1115'], [24, '#0E1115', '#161B23', '#0E1115'],
  ]);
  const glow = (cx, cy, r0, r1, colour, alpha) => {
    const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1);
    g.addColorStop(0, rgb(colour, alpha)); g.addColorStop(1, rgb(colour, 0));
    x.fillStyle = g;
  };
  const disc = (cx, cy, r, colour, alpha = 1) => { x.globalAlpha = alpha; x.fillStyle = colour; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.globalAlpha = 1; };

  // The sun over the horizon. Before sunrise and after sunset the reader holds a moon instead. Returns its place.
  function sunOrMoon(s, up, sx, ink) {
    const arc = Math.max(R * 1.3, sea - s.tb - R - 10);
    const sy = up < 0 ? sea - up * R * 9 : sea - arc * up;
    let cy = sy;
    if (up > -0.4) {
      const low = clamp(1 - Math.abs(up) * 1.5), r = R * (4 + 5 * low);
      glow(sx, sy, R * 0.6, r, [250, 190, 60], mix(0.2, 0.5, low) * clamp(1 + up * 2.5)); x.fillRect(sx - r, sy - r, 2 * r, 2 * r);
      if (up > -0.14) disc(sx, sy, R, SUN, clamp(1 + up * 7.5));
    }
    if (s.hand > 0.01 && up < 0) {
      sx = clamp(sx, R + 4, W - R - 4); cy = s.tb + R + 10;
      const r1 = R * 0.8, r2 = R * 0.68, d = R * 0.4, ix = (d * d + r1 * r1 - r2 * r2) / (2 * d), iy = Math.sqrt(r1 * r1 - ix * ix);
      x.save(); x.globalAlpha = s.hand * clamp(-up * 9); x.fillStyle = '#EDEFF2'; x.translate(sx, cy); x.rotate(-0.5);
      x.beginPath(); x.arc(0, 0, r1, Math.atan2(iy, ix), Math.atan2(-iy, ix)); x.arc(d, 0, r2, Math.atan2(-iy, ix - d), Math.atan2(iy, ix - d), true); x.fill(); x.restore();
    }
    if (s.hand > 0.01 && !yours.used) {                                                  // two arrows: it can be dragged
      x.strokeStyle = rgb(ink, 0.75 * s.hand); x.lineWidth = 2.2; x.lineCap = x.lineJoin = 'round';
      for (const d of [-1, 1]) { const a = sx + d * (R + 9); x.beginPath(); x.moveTo(a, cy - 6); x.lineTo(a + d * 6, cy); x.lineTo(a, cy + 6); x.stroke(); }
    }
    return [sx, cy];
  }

  function draw(s) {
    const pads = [captionH + (view.wide ? 46 : 50), 52, 122], u = Math.min(1, Math.floor(s.pad));
    const near = H - mix(pads[u], pads[u + 1], s.pad - u), tall = near - roof - 2 * R - 26, far = mix(sea, near, ease(s.power));
    const [air, low, ground] = LIGHT(s.h), dark = isDark(air), ink = dark ? [255, 255, 255] : [25, 25, 25], orange = dark ? ORANGE.night : ORANGE.day;
    view.night(dark);
    let g = x.createLinearGradient(0, 0, 0, far);
    g.addColorStop(0, rgb(air)); g.addColorStop(0.35, rgb(air)); g.addColorStop(1, rgb(low));
    x.fillStyle = g; x.fillRect(0, 0, W, H);

    const up = Math.sin((Math.PI * (s.h - 5.5)) / 12), sx = X(s.h), [heldX, heldY] = sunOrMoon(s, up, sx, ink);
    x.fillStyle = rgb(ground); x.fillRect(0, far, W, H - far);
    const shine = clamp(1 - s.amp) * clamp(up * 8 + 1.2) * clamp(1.25 - up) * (1 - s.power);   // the sun on the water
    if (shine > 0.01) {
      x.save(); x.beginPath(); x.rect(0, far, W, H - far); x.clip(); x.translate(sx, far); x.scale((R * 3.4) / (near - far), 1);
      glow(0, 0, 0, (near - far) * 1.05, [247, 188, 47], 0.5 * shine); x.fillRect(-9e3, 0, 18e3, H); x.restore();
    }
    if (s.others > 0.01) { x.strokeStyle = rgb(ink, 0.28 * Math.min(1, s.others * 2)); x.lineWidth = 0.8; x.beginPath(); x.moveTo(0, far); x.lineTo(W, far); x.stroke(); }

    const dotY = tuesdays(s, { near, far, tall, dark, ink, ground, orange });
    if (s.power > 0.01) power(s, near, near - powerTop, ground, ink);
    if (s.dot > 0.01) {
      if (s.hand > 0.01) { x.strokeStyle = rgb(ink, 0.5 * s.hand); x.lineWidth = 1.2; x.beginPath(); x.moveTo(heldX, Math.min(dotY - 8, heldY + R + 5)); x.lineTo(sx, dotY - 8); x.stroke(); }
      disc(sx, dotY, 10, rgb(ground), s.dot); disc(sx, dotY, 6.5, rgb(orange), s.dot);
    }
    price(s, sx, dotY);
    $('axis').style.transform = `translateY(${near + 9}px)`;
  }

  // Every Tuesday, front to back. Returns how high the followed one stands at this hour.
  function tuesdays(s, { near, far, tall, dark, ink, ground, orange }) {
    const M = land.steps(), last = Math.min(N - 1, Math.ceil(s.F)), span = Math.max(14, s.F), flat = Math.min(1, s.amp), deep = ((near - far) * 1.55) / span;
    const place = (i) => {
      const t = clamp(1 - (s.F - i) / span), grow = view.intro >= 1 ? 1 : ease((view.intro * 1.5 - t) / 0.5);
      return [t, far + (near - far) * t ** 1.55, tall * grow * clamp(1 - (i - s.F)) * (i === s.sel ? 1 : s.amp), grow];
    };
    if (s.others > 0.01) {                                                                // the ground of what rises above the horizon
      sky.fill(far);
      let above = false;
      for (let i = 0; i <= last; i++) {
        const [, y, A] = place(i), a = A * (i === s.sel ? flat : 1);
        if (y - LINES[i].top * a > far - 0.5) continue;
        above = true;
        const v = shapes[i];
        for (let j = 0; j <= M; j++) { const q = y - v[j] * a; if (q < sky[j]) sky[j] = q; }
      }
      if (above) { x.beginPath(); x.moveTo(0, far + 1); for (let j = 0; j <= M; j++) x.lineTo((j * W) / M, sky[j]); x.lineTo(W, far + 1); x.closePath(); x.fillStyle = rgb(ground); x.fill(); }
    }
    land.clear();
    let mine = null, dotY = near, style = '';
    const flush = () => { if (style) x.stroke(); };
    for (let i = last; i >= 0; i--) {
      const me = i === s.sel;
      if (!me && s.others < 0.01) continue;
      const keep = me || i % 7 === 0 ? 1 : ease((s.amp - 0.02) * 4);                      // a calm sea needs fewer lines
      if (keep < 0.01) continue;
      const [t, y, A, grow] = place(i);
      if (grow < 0.004) continue;
      if (me) {
        const part = s.upto < 23 ? { end: Math.floor(((s.upto + 0.5) / 24) * M), tip: [X(s.upto), y - at(LINES[i], s.upto) * A] } : {};
        const path = new Path2D();
        land.line([path, path], shapes[i], y, A, W, { ...part, hides: Math.min(1, s.amp * 1.5) });
        dotY = y - at(LINES[i], s.h) * A; mine = { path, alpha: Math.min(1, grow * 3) };
        continue;
      }
      const alpha = (dark ? 0.16 + 0.62 * t ** 1.4 : 0.3 + 0.62 * t ** 1.2) * s.others * keep * grow * mix(1, clamp((deep * t ** 0.55) / 1.5, 0.42, 1), flat);
      const st = `rgba(${ink},${(Math.round(alpha * 60) / 60).toFixed(3)})|${(0.5 + Math.round(t * 8) * 0.075).toFixed(2)}`;
      if (st !== style) { flush(); [x.strokeStyle, x.lineWidth] = st.split('|'); style = st; x.beginPath(); }
      land.line([x, x], shapes[i], y, A, W);
    }
    flush();
    if (mine && s.line > 0.01) {
      quiet(s, X(s.h), dotY, far, ground);
      x.strokeStyle = rgb(orange, s.line * mine.alpha); x.lineWidth = W > 700 ? 3.6 : 3; x.lineJoin = x.lineCap = 'round'; x.stroke(mine.path);
    }
    return dotY;
  }

  // The price beside the dot, and a patch of ground behind it so the lines don't run through the number.
  const tag = $('tag'), tagged = (s) => s.dot > 0.6 && s.hand < 0.3;
  const tagX = (sx) => { const w = tag.offsetWidth / 2 + 14; return clamp(sx, w, W - w); };
  function quiet(s, sx, dotY, far, ground) {
    const th = tag.offsetHeight, y = dotY - 16 - th / 2;
    if (!tagged(s) || y - th / 2 <= far) return;
    x.save(); x.translate(tagX(sx), y); x.scale(((tag.offsetWidth / 2 + 14) / th) * 1.15, 1);
    glow(0, 0, th * 0.5, th, ground, 0.94); x.fillRect(-th, -th, 2 * th, 2 * th); x.restore();
  }
  function price(s, sx, dotY) {
    tag.classList.toggle('is-on', tagged(s));
    if (!tagged(s)) return;
    const h = Math.round(s.h);
    tag.firstElementChild.textContent = money(D.rows[s.sel][1][h]); tag.lastElementChild.textContent = hour(h);
    tag.style.transform = `translate(${tagX(sx)}px,${dotY - 16}px) translate(-50%,-100%)`;
  }

  // What Brazil used that day, the sun's part of it, and on the Sunday what was thrown away on top.
  const curve = (c, y, close) => {
    x.moveTo(-3, y - c.v[0]);
    for (let h = 0; h <= 23; h += 0.125) x.lineTo(X(h), y - at(c, h));
    x.lineTo(W + 3, y - c.v[23]);
    if (!close) return;
    if (close === true) { x.lineTo(W + 3, y); x.lineTo(-3, y); } else { x.lineTo(W + 3, y - close.v[23]); for (let h = 23; h >= 0; h -= 0.125) x.lineTo(X(h), y - at(close, h)); x.lineTo(-3, y - close.v[0]); }
    x.closePath();
  };
  const TALLEST = Math.max(...D.days.sunday.use.map((v, k) => v + D.days.sunday.lost[k]), ...D.days.tuesday.use);
  function power(s, near, tall, ground, ink) {
    const { tuesday: A, sunday: B } = D.days, f = (tall / TALLEST) * ease(s.power), big = W > 700, font = big ? 17 : 14.5;
    const use = smooth(A.use.map((v, k) => mix(v, B.use[k], s.day) * f)), sun = smooth(A.sun.map((v, k) => mix(v, B.sun[k], s.day) * f * s.hill));
    const all = smooth(use.v.map((v, k) => v + B.lost[k] * f * s.lost * s.day));
    const say = (text, px, py, alpha, colour = ink, align = 'center') => {
      if (alpha < 0.02) return;
      x.globalAlpha = alpha; x.font = FONT.replace('{}', `${font}px`); x.textAlign = align; x.fillStyle = rgb(colour); x.fillText(text, px, py); x.globalAlpha = 1;
    };
    x.globalAlpha = Math.min(1, s.power * 2);
    x.beginPath(); curve(use, near, true); x.fillStyle = rgb(ground.map((v, k) => mix(v, ink[k], 0.15))); x.fill();
    if (s.hill > 0.01) { x.beginPath(); curve(sun, near, true); x.fillStyle = SUN; x.fill(); }
    if (s.lost > 0.01) {                                                                  // stripes: thrown away
      x.save(); x.beginPath(); curve(all, near, use); x.clip(); x.strokeStyle = rgb(ink, 0.85); x.lineWidth = 2; x.beginPath();
      for (let q = -H; q < W + H; q += big ? 11 : 8.5) { x.moveTo(q, near); x.lineTo(q + H, near - H); }
      x.stroke(); x.restore();
      x.beginPath(); curve(all, near); x.strokeStyle = rgb(ink, 0.85 * s.lost); x.lineWidth = 1.2; x.stroke();
    }
    x.beginPath(); curve(use, near); x.strokeStyle = rgb(ink); x.lineWidth = big ? 3 : 2.5; x.stroke(); x.globalAlpha = 1;

    const first = s.power * (1 - s.hill) * (1 - s.day), second = s.hill * (1 - s.day), third = s.lost * s.day;
    if (first > 0.02) for (const h of [12, 18]) disc(X(h), near - use.v[h], 6, rgb(ink), first);
    say(`${Math.round(100 * (A.use[18] / A.use[12] - 1))}% more`, X(18), near - use.v[18] - 16, first);
    say('What Brazil uses', big ? 40 : 20, near - use.v[3] * 0.5, first, ink, 'left');
    say('The sun', X(12), near - sun.v[12] * 0.42, second + third, [25, 25, 25]);
    say('Everything else', X(12), near - (use.v[12] + sun.v[12]) / 2 + 5, second);
    if (third > 0.02) {
      const px = X(10.5), py = near - (use.v[10] + all.v[10]) / 2 + 5;
      x.globalAlpha = third; x.font = FONT.replace('{}', `${font}px`);
      const w = x.measureText('Thrown away').width + 16;
      x.fillStyle = rgb(ground); x.fillRect(px - w / 2, py - font - 3, w, font + 12); x.globalAlpha = 1;
      say('Thrown away', px, py, third); say('Used', X(18.4), near - use.v[18] * 0.5, third);
    }
  }

  // ---------- Words that follow the picture ----------
  const year = $('year'), yearNote = $('year-note');
  function words(k, p) {
    if (k !== 8) return;
    const y = D.rows[Math.round(front(p))][0].slice(0, 4), [flat, all] = D.flat[y];
    if (year.textContent === y) return;
    year.textContent = y;
    yearNote.textContent = y === D.rows.at(-1)[0].slice(0, 4) ? `So far, only ${flat} of its ${all} Tuesdays cost the same all day.` : `${flat} of its ${all} Tuesdays cost the same all day.`;
  }

  const tale = stage({ beats: BEATS, end: END, lead: { 3: 0.3, 8: 0 }, keys: KEYS, explore: EXPLORE, still: { F: 0.03 }, jump: ['sel'], size, follow, words, draw });

  // ---------- The reader's handles: the sun on the picture, and a slider for the Tuesdays ----------
  const days = $('days'), hours = $('hours');
  function tell() {
    const [date, prices, sun] = D.rows[yours.day], d = new Date(`${date}T12:00:00`), share = sun[yours.h];
    $('answer').textContent = `At ${hour(yours.h)}, that shower cost ${money(prices[yours.h])}.`;
    const made = share ? `${date >= D.roofs ? 'The sun was' : 'Big solar farms were'} making ${share}% of Brazil’s power.` : yours.h > 5 && yours.h < 18 ? 'The sun was making almost nothing.' : 'No sun.';
    $('answer-note').textContent = `Tuesday, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}. ${made}`;
    hours.value = yours.h; hours.setAttribute('aria-valuetext', $('answer').textContent);
    days.value = yours.day; days.setAttribute('aria-valuetext', $('answer-note').textContent);
  }
  const touch = () => { yours.used = true; tell(); tale.wake(); };
  const drag = (e) => { const h = clamp(Math.floor((e.clientX / W) * 24), 0, 23); if (h !== yours.h || !yours.used) { yours.h = h; touch(); } };
  view.cv.addEventListener('pointerdown', (e) => { if (tale.reader.on) { view.cv.setPointerCapture(e.pointerId); drag(e); } });
  view.cv.addEventListener('pointermove', (e) => { if (tale.reader.on && e.buttons) drag(e); });
  days.max = N - 1; days.value = THE_DAY; hours.value = yours.h;
  days.addEventListener('input', () => { yours.day = Number(days.value); touch(); });
  hours.addEventListener('input', () => { yours.h = Number(hours.value); touch(); });
  $('years').replaceChildren(...Object.keys(D.flat).map((y) => { const s = document.createElement('span'); s.textContent = y; s.style.left = `${(D.rows.findIndex((r) => r[0].startsWith(y)) / (N - 1)) * 100}%`; return s; }));
})();
