// The picture on /lab/spring-clock-change-road-deaths: road deaths on the days around the spring clock change.
// The line at the back is one state in one spring, and every line in front of it has a few more piled on, until
// the ups and downs cancel out and the five days after the change are what is left. A clock hangs over it like a
// moon; at the end the reader turns it back. The data is in the page (src/lib/stories/clock.mjs), the stage in
// public/js/story.js.
(() => {
  const { $, clamp, mix, ease, smooth, at, rgb, isDark, ramp, horizon, stage, ORANGE } = window.Story;
  const D = JSON.parse($('data').textContent), DAYS = D.lines.change[0].length;
  const LOST = D.lines.change.map(smooth), KEPT = D.lines.none.map(smooth), N = LOST.length, NK = KEPT.length;
  const ALL = D.springs.change.length;
  const CRAG = Math.max(...LOST.slice(0, 24).map((c) => c.top));     // the wildest line, at the back
  const frontOf = (springs) => 24 + 6 * (springs - 1);          // the line at the front once that many springs are piled up

  // ---------- The steps: where each one comes on the page, and what the picture shows there ----------
  // F: the line at the front. amp: the height of the land. others: the lines behind the front one. hr: the time on
  // the clock. day: 0 night, 1 morning. five, line: how strong the orange and the front line are. turn: 1 is the same
  // week with the hour left alone. was: the outline of the five days it is compared with. body: the hand that shows
  // the body's time. solo: one line has the picture to itself. words, more: the labels. pad: the room left under the
  // land. tb: where the words end.
  const BEATS = [0, 1, 2, 3, 4, 4.5, 7.3, 8.3, 9.3, 10.3], END = 11.1, ROLL = [4.55, 6.75], EXPLORE = 9;
  const KEYS = [{ tb: 0, F: N - 1, amp: 1, others: 1, hr: 3, day: 0, turn: 0, five: 1, line: 1, words: 0, more: 0, hand: 0, body: 0, pad: 0, solo: 0, was: 0 }];
  const key = (change) => KEYS.push({ ...KEYS.at(-1), ...change });
  key({ amp: 0, others: 0.3, five: 0, line: 0, pad: 1 });                                  // two in the morning: the scroll moves the hands
  key({ hr: 6, day: 1, body: 1 });                                                         // Monday
  key({ hr: 3, day: 0, body: 0, F: 0, others: 0, five: 1, line: 1, words: 1, solo: 1 });    // one state, one spring
  key({ F: frontOf(1), others: 1, solo: 0 });                                              // one spring, every state
  key({});                                                                                 // the springs go by
  key({ F: N - 1, amp: 1, more: 1 });                                                      // five days
  key({ turn: 1, hr: 2, more: 0, others: 0, was: 1, solo: 1 });                            // the same week, the hour left alone
  key({ turn: 0, hr: 3, F: 0, was: 0 });                                                   // one state again
  key({ F: N - 1, amp: 1, others: 1, hand: 1, pad: 2, solo: 0 });                          // the reader's turn
  const yours = { turn: 0, springs: ALL, used: false };
  const piled = (p) => 1 + clamp((p - ROLL[0]) / (ROLL[1] - ROLL[0])) * (ALL - 1);

  function follow(s, p, k) {
    if (k === 1) { const q = (p - 0.44) / 0.46; s.hr = q < 1 ? mix(1.62, 1.985, clamp(q)) : 3; }        // 1:37 to 1:59, then 3:00
    if (k === 5 || (k === 6 && p < BEATS[6] - 0.5)) { s.F = frontOf(piled(p)); s.amp = zoom(piled(p)); }
    if (p > BEATS[EXPLORE] - 0.14) {
      s.F = frontOf(yours.springs); s.amp = mix(zoom(yours.springs), zoom(yours.springs, 'none'), yours.turn); s.turn = yours.turn; s.hr = 3 - yours.turn;
      s.others = 1 - yours.turn; s.was = s.solo = yours.turn;
    }
  }

  // ---------- Fitting the screen ----------
  const land = horizon(), air = { cv: document.createElement('canvas'), is: '' };
  air.x = air.cv.getContext('2d');
  let W = 0, H = 0, x = null, view = null, R = 0, cx = 0, left = 0, far = 0, unit = 0, pads = [], gap = 0;
  let lost = [], kept = [], buffer = [], sky = [], zooms = {};
  const SOLO = 0.735;                                                    // how far down the screen a line stands when it has the picture to itself
  const X = (day) => left + ((day + 14.5) / DAYS) * (W - left);          // the middle of a day, counted from the Sunday of the change
  // The picture zooms in as the pile grows, so that the front line's dips stay above the labels: few deaths make a wild line.
  const zoom = (springs, set = 'change') => { const z = zooms[set], k = clamp(springs, 1, z.length) - 1, i = Math.floor(k); return mix(z[i], z[Math.min(z.length - 1, i + 1)], k - i); };
  function size(v) {
    view = v; ({ W, H, x } = v);
    const { wide, steps, bottom } = v;
    land.size(W > 700 ? 336 : 168);
    const M = land.steps();
    buffer = new Float32Array(M + 1); sky = new Float32Array(M + 1);
    air.cv.width = Math.ceil(W / 2); air.cv.height = Math.ceil(H / 2); air.is = '';
    left = wide ? W * 0.1 : 0;                                             // on a wide screen the lines start under the words, out of nothing
    const sample = (c) => Float32Array.from({ length: M + 1 }, (_, j) => { const d = (((j / M) * W - left) / (W - left)) * DAYS - 0.5; return d < 0 && left ? c.v[0] * ease(1 + d / 2.4) : at(c, d); });
    lost = LOST.map(sample); kept = KEPT.map(sample);
    R = wide ? Math.min(112, H * 0.135) : Math.min(58, H * 0.07);
    cx = X(-0.5);
    pads = [$('caption').offsetHeight + (wide ? 84 : 78), wide ? 88 : 74, wide ? 160 : 150];      // under the land: the caption, the labels, the reader's handles
    gap = wide ? 48 : 40;                                                                       // from the land to its labels
    steps.forEach((b, i) => { KEYS[i].tb = wide ? 90 : bottom(b); });
    unit = H * (wide ? 1.55 : 1);
    KEYS[3].amp = KEYS[8].amp = wide ? 0.125 : 0.2;
    for (const [set, lines, room] of [['change', LOST, wide ? 40 : 34], ['none', KEPT, H * (1 - SOLO) - pads[2] + gap - 16]]) {
      const z = zooms[set] = D.springs[set].map((_, i) => Math.min(1, room / (-Math.min(...lines[frontOf(i + 1)].v) * unit)));
      for (let i = z.length - 2; i >= 0; i--) z[i] = Math.min(z[i], z[i + 1]);
    }
    KEYS[4].amp = KEYS[5].amp = zooms.change[0];
    $('clock').style.width = $('clock').style.height = `${R * 3}px`;
    $('tag').textContent = wide ? `${Math.round(D.share.change.at(-1) * 100)}% more` : `+${Math.round(D.share.change.at(-1) * 100)}%`;
    const [change, week] = $('axis').children;
    change.style.left = `${cx - 10}px`; week.style.left = `${wide ? X(3) : cx + 10}px`;
  }

  // ---------- Drawing ----------
  const LIGHT = ramp([[0, '#080B11', '#1C2637', '#0B0F15'], [0.45, '#5F7391', '#C79A86', '#3C434D'], [1, '#D9E4F0', '#FBE3CC', '#EEF1F3']]);

  // The sky and the light around the clock, kept at half size and drawn again only when they change.
  function heaven(day, cy, colours, dark) {
    const is = `${day.toFixed(2)}|${Math.round(cy)}|${Math.round(far)}|${W}|${H}`;
    if (is !== air.is) {
      const c = air.x, r = R * 4.6, shine = dark ? [190, 208, 240] : [255, 244, 214];
      air.is = is; c.setTransform(0.5, 0, 0, 0.5, 0, 0);
      let g = c.createLinearGradient(0, 0, 0, far);
      g.addColorStop(0, rgb(colours[0])); g.addColorStop(0.3, rgb(colours[0])); g.addColorStop(1, rgb(colours[1])); c.fillStyle = g; c.fillRect(0, 0, W, far + 4);
      g = c.createRadialGradient(cx, cy, R * 0.7, cx, cy, r);
      g.addColorStop(0, rgb(shine, dark ? 0.36 : 0.75)); g.addColorStop(0.4, rgb(shine, dark ? 0.11 : 0.3)); g.addColorStop(1, rgb(shine, 0)); c.fillStyle = g; c.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    }
    x.drawImage(air.cv, 0, 0, W / 2, (far + 4) / 2, 0, 0, W, far + 4);
  }

  function clock(cy, hr, body, dark) {
    const g = x.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.6, dark ? '#F1F3F8' : '#FFFFFF'); g.addColorStop(1, dark ? '#CDD5E4' : '#F4F6F8');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
    if (!dark) { x.strokeStyle = 'rgba(25,25,25,.85)'; x.lineWidth = 2; x.stroke(); }
    x.lineCap = 'round';
    const arm = (turn, from, to, width, colour = '#10141B') => {
      const a = turn * 2 * Math.PI;
      x.strokeStyle = colour; x.lineWidth = R * width; x.beginPath();
      x.moveTo(cx + Math.sin(a) * R * from, cy - Math.cos(a) * R * from); x.lineTo(cx + Math.sin(a) * R * to, cy - Math.cos(a) * R * to); x.stroke();
    };
    for (let i = 0; i < 12; i++) arm(i / 12, 0.9, i % 3 ? 0.84 : 0.78, i % 3 ? 0.018 : 0.035);
    if (body > 0.02) arm((hr - 1) / 12, 0, 0.52, 0.085, `rgba(120,132,150,${0.6 * body})`);
    arm(hr / 12, 0, 0.52, 0.085); arm(hr % 1, 0, 0.76, 0.05);
    x.fillStyle = '#10141B'; x.beginPath(); x.arc(cx, cy, R * 0.07, 0, 7); x.fill();
  }

  // A small arrow round the clock, the way it wants to be turned.
  function hint(cy, alpha) {
    const r = R * 1.24, from = -2.15, to = -3.3, ex = cx + Math.cos(to) * r, ey = cy + Math.sin(to) * r, h = R * 0.13;
    x.strokeStyle = `rgba(255,255,255,${0.85 * alpha})`; x.lineWidth = view.wide ? 2.6 : 2.2; x.lineCap = x.lineJoin = 'round';
    x.beginPath(); x.arc(cx, cy, r, from, to, true); x.stroke();
    x.beginPath(); x.moveTo(ex - h * 1.05, ey - h * 0.75); x.lineTo(ex, ey + h * 0.25); x.lineTo(ex + h * 0.85, ey - h * 1.05); x.stroke();
  }

  function draw(s) {
    const { wide, intro } = view, u = Math.min(1, Math.floor(s.pad));
    const floor = H - mix(pads[u], pads[u + 1], s.pad - u), near = mix(floor, H * SOLO, s.solo);
    const [high, low, ground] = LIGHT(s.day), dark = isDark(high), ink = dark ? [255, 255, 255] : [25, 25, 25], orange = dark ? ORANGE.night : ORANGE.day;
    // On a phone the clock hangs under the words, and the horizon stays under the clock.
    const cy = wide ? Math.max(R + 40, H * 0.2) : s.tb + R + 14;
    far = wide ? H * 0.49 : Math.max(H * 0.47, cy + R + 10);
    view.night(dark);
    heaven(s.day, cy, [high, low], dark);
    x.fillStyle = rgb(ground); x.fillRect(0, far, W, H - far);
    const shine = clamp(1 - s.amp * 7);                                                          // the clock's light on the water
    if (shine > 0.01) {
      x.save(); x.beginPath(); x.rect(0, far, W, H - far); x.clip(); x.translate(cx, far); x.scale((R * 1.9) / (near - far), 1);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, (near - far) * 1.05), c = dark ? [205, 218, 242] : [255, 240, 205];
      g.addColorStop(0, rgb(c, 0.5 * shine)); g.addColorStop(1, rgb(c, 0)); x.fillStyle = g; x.fillRect(-9e3, 0, 18e3, H); x.restore();
    }
    clock(cy, intro < 1 ? (intro < 0.5 ? mix(1.7, 1.985, intro / 0.5) : 3) : s.hr, s.body, dark);

    lines(s, { near, dark, ink, orange, ground, back: Math.min(0.13, (far - cy - R * 0.35) / (unit * s.amp * CRAG + 1)) });
    if (s.was > 0.02) before(s, near, orange);
    labels(s, { near, floor, cy, ink, ground });
    if (tale?.reader.on) $('clock').style.transform = `translate(${cx}px,${cy}px) translate(-50%,-50%)`;
    if (s.hand > 0.02 && !yours.used) hint(cy, s.hand);
  }

  // Every pile, front to back. `back` is the height of the line at the horizon against the front one: low enough to
  // leave the hands of the clock in view.
  function lines(s, { near, dark, ink, orange, ground, back }) {
    const { hair, wide, intro } = view, M = land.steps(), F = s.F, last = Math.floor(F + 1e-6), part = F - last, span = Math.max(14, F), height = unit * s.amp, lie = ease(s.others * 1.2);
    const place = (i) => {
      const t = clamp(1 - (F - i) / span), grow = intro >= 1 ? 1 : ease((intro * 1.5 - t) / 0.5);
      return [t, far + (near - far) * t ** 1.5, height * mix(back, 1, t ** 1.25) * grow * (i === F ? 1 : lie), grow];
    };
    const turn = ease(s.turn), match = Math.min(NK - 1, F) / Math.max(F, 1);
    const values = (i) => {                                                                      // between two piles, and between the two groups of springs
      const k = Math.floor(i), a = lost[k], b = lost[Math.min(N - 1, k + 1)], f = i - k;
      if (turn < 0.002 && f < 0.002) return a;
      const c = kept[Math.round(i * match)];
      for (let j = 0; j <= M; j++) { const v = a[j] + (b[j] - a[j]) * f; buffer[j] = v + (c[j] - v) * turn; }
      return buffer;
    };
    if (s.others > 0.01 && s.amp > 0.01) {                                                        // the ground of what rises above the horizon
      sky.fill(far);
      for (let i = 0; i <= last; i++) { const [, y, A] = place(i); if (y - LOST[i].top * A > far) continue; const v = values(i); for (let j = 0; j <= M; j++) { const w = y - v[j] * A; if (w < sky[j]) sky[j] = w; } }
      x.beginPath(); x.moveTo(0, far + 2); for (let j = 0; j <= M; j++) x.lineTo((j * W) / M, sky[j]); x.lineTo(W, far + 2); x.closePath(); x.fillStyle = rgb(ground); x.fill();
    }
    land.clear();
    const [from, to] = week();
    const hue = orange.map((v, k) => mix(ink[k], v, s.five));                                     // the five days fade from the line's own colour to orange
    let style = '', P = null;
    const flush = () => {
      if (!P) return;
      const [alpha, width, five] = style.split('|');
      x.lineWidth = width; x.strokeStyle = rgb(ink, alpha); x.stroke(P[0]); x.strokeStyle = rgb(hue, five); x.stroke(P[1]); P = null;
    };
    const put = (i, front) => {
      const [t, y, A, grow] = place(i);
      if (grow < 0.004) return;
      const alpha = front ? mix(0.5, 1, s.line) : (dark ? 0.18 + 0.7 * t ** 1.25 : 0.2 + 0.6 * t ** 1.2) * s.others, width = front ? mix(1, wide ? 3.2 : 2.6, s.line) : hair;
      const tidy = (v) => (Math.round(v * 50) / 50).toFixed(2), st = `${tidy(alpha)}|${width.toFixed(2)}|${tidy(mix(alpha, front ? 1 : clamp(alpha * 1.5), s.five))}`;
      if (st !== style) { flush(); style = st; }
      P ??= [new Path2D(), new Path2D()];
      land.line(s.five > 0.02 ? P : [P[0], P[0]], values(i), y, A, W, { from, to });
    };
    x.lineJoin = 'round'; put(F, true); flush(); x.lineJoin = 'bevel';
    if (s.others > 0.01) for (let i = part > 0.02 ? last : last - 1; i >= 0; i--) if (s.amp > 0.12 || i % 2) put(i, false);      // a calm sea needs fewer lines
    flush();
    if (left) { const g = x.createLinearGradient(left * 0.55, 0, left * 1.7, 0); g.addColorStop(0, rgb(ground)); g.addColorStop(1, rgb(ground, 0)); x.fillStyle = g; x.fillRect(0, far, left * 1.7, H - far); }
  }
  const week = () => { const M = land.steps(); return [Math.round((X(0.5) / W) * M), Math.round((X(5.5) / W) * M)]; };

  // The five days since 2007 as a dotted hill standing on an ordinary day, for the week it is compared with.
  function before(s, near, orange) {
    const M = land.steps(), v = lost[N - 1], [from, to] = week(), height = unit * s.amp;
    x.beginPath(); x.moveTo((from * W) / M, near);
    for (let j = from; j <= to; j++) x.lineTo((j * W) / M, near - v[j] * height);
    x.lineTo((to * W) / M, near); x.closePath(); x.fillStyle = rgb(orange, 0.13 * s.was); x.fill();
    x.beginPath(); for (let j = from; j <= to; j++) x.lineTo((j * W) / M, near - v[j] * height);
    x.strokeStyle = rgb(orange, s.was); x.lineWidth = 2.4; x.lineCap = 'round'; x.setLineDash([1, 7]); x.stroke(); x.setLineDash([]);
  }

  function labels(s, { near, floor, cy, ink, ground }) {
    const y = Math.min(near + mix(gap, H * 0.17, s.solo), floor + gap), shown = Math.max(s.words, s.pad < 0.5 ? 1 - s.pad * 2 : 0);
    const g = x.createLinearGradient(0, y - 26, 0, y - 4); g.addColorStop(0, rgb(ground, 0)); g.addColorStop(1, rgb(ground)); x.fillStyle = g; x.fillRect(0, y - 26, W, H - y + 26);
    if (shown > 0.01) { x.strokeStyle = rgb(ink, 0.45 * shown); x.lineWidth = 1; x.beginPath(); x.moveTo(cx, cy + R + 8); x.lineTo(cx, y + 18); x.stroke(); }
    $('axis').style.opacity = shown; $('axis').style.transform = `translateY(${y}px)`;
    $('tag').classList.toggle('is-on', s.more > 0.6); $('tag').style.transform = `translate(${X(3)}px,${near + 6}px) translate(-50%,-100%)`;
    $('since').style.opacity = s.was; $('since').style.transform = `translate(${X(3)}px,${near - 0.125 * unit * s.amp}px) translate(-50%,-100%)`;
  }

  // ---------- Words that follow the picture ----------
  const year = $('year'), yearNote = $('year-note');
  function words(k, p) {
    if (k !== 5) return;
    const i = Math.round(piled(p)) - 1, y = String(D.springs.change[i]), more = Math.round(D.extra.change[i]);
    if (year.textContent === y) return;
    year.textContent = y;
    yearNote.textContent = `${more === 0 ? 'The same as' : more > 0 ? `${more} more people died than in` : `${-more} fewer people died than in`} a normal week.`;
  }

  let tale = null;
  tale = stage({ beats: BEATS, end: END, lead: { 5: 0 }, keys: KEYS, explore: EXPLORE, still: { F: 0.02 }, size, follow, words, draw });

  // ---------- The reader's handles: the clock, and how many springs are piled up ----------
  const springs = $('springs'), face = $('clock');
  function tell() {
    const back = yours.turn >= 0.5, set = back ? 'none' : 'change', years = D.springs[set], k = Math.min(yours.springs, years.length), share = Math.round(D.share[set][k - 1] * 100);
    const which = k === 1 ? `the spring of ${years[0]}` : `${k} springs, ${years[0]} to ${years[k - 1]}`;
    $('answer').textContent = share === 0 ? 'No difference.' : `${Math.abs(share)}% ${share > 0 ? 'more' : 'fewer'} deaths.`;
    $('answer-note').textContent = back ? `The same week of March with the hour left alone, ${which}.` : `Monday to Friday, right after losing the hour, ${which}.`;
    // For a screen reader the clock is a slider from 2:00 to 3:00, in minutes past midnight.
    face.setAttribute('aria-valuenow', 180 - Math.round(yours.turn * 60)); face.setAttribute('aria-valuetext', `${back ? '2:00, the hour left alone' : '3:00, the hour taken'}. ${$('answer').textContent}`);
    springs.setAttribute('aria-valuetext', `${yours.springs} ${yours.springs === 1 ? 'spring' : 'springs'} piled up. ${$('answer').textContent}`);
  }
  const touch = () => { yours.used = true; tell(); tale.wake(); };
  springs.max = ALL; springs.value = ALL;
  springs.addEventListener('input', () => { yours.springs = Number(springs.value); touch(); });
  // The clock turns with a finger or the mouse going round it, and settles on the nearest hour. A tap turns it all the way.
  let grab = null;
  const angle = (e) => { const r = face.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
  face.addEventListener('pointerdown', (e) => { face.setPointerCapture(e.pointerId); grab = { angle: angle(e), moved: 0 }; });
  face.addEventListener('pointermove', (e) => {
    if (!grab) return;
    const a = angle(e);
    let d = a - grab.angle;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    grab.angle = a; grab.moved += Math.abs(d);
    if (grab.moved > 0.06) { yours.turn = clamp(yours.turn - d / (2 * Math.PI)); touch(); }
  });
  const drop = () => { if (!grab) return; yours.turn = grab.moved > 0.06 ? Math.round(yours.turn) : 1 - Math.round(yours.turn); grab = null; touch(); };
  face.addEventListener('pointerup', drop);
  face.addEventListener('pointercancel', drop);
  face.addEventListener('keydown', (e) => {
    const other = 1 - Math.round(yours.turn), to = { ArrowLeft: 1, ArrowDown: 1, Home: 1, ArrowRight: 0, ArrowUp: 0, End: 0, Enter: other, ' ': other }[e.key];
    if (to === undefined) return;
    e.preventDefault(); yours.turn = to; touch();
  });
})();
