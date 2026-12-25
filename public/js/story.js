// The stage of a story page (/lab pages with format: story): one picture that stays on the screen while the
// page scrolls past it, one short sentence at a time, and a last step where the reader takes the handles.
// This file holds what every story shares: the scroll, the easing, the words, the light, and the drawing of
// a landscape made of lines. Each story brings its own picture (public/js/story-*.js) and its own data, in
// the page. No library, and nothing is fetched. Without this script the page shows a still and the same words.
window.Story = (() => {
  const $ = (name) => document.getElementById(`story-${name}`);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => { const u = clamp(t); return u * u * (3 - 2 * u); };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Orange always marks the one thing the story follows. The same two values are in public/css/lab-story.css.
  const ORANGE = { day: [210, 62, 32], night: [255, 112, 74] };

  // A smooth line through evenly spaced values that never overshoots them (a monotone cubic).
  function smooth(v) {
    const n = v.length, dx = 1 / n, d = [], m = [];
    for (let k = 0; k < n - 1; k++) d[k] = (v[k + 1] - v[k]) / dx;
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let k = 1; k < n - 1; k++) m[k] = d[k - 1] * d[k] <= 0 ? 0 : (2 * d[k - 1] * d[k]) / (d[k - 1] + d[k]);
    return { v, m, dx, top: Math.max(...v) };
  }
  function at(c, h) {
    const n = c.v.length;
    if (h <= 0) return c.v[0];
    if (h >= n - 1) return c.v[n - 1];
    const k = Math.floor(h), u = h - k, w = 1 - u;
    return w * w * (1 + 2 * u) * c.v[k] + u * w * w * c.dx * c.m[k] + u * u * (3 - 2 * u) * c.v[k + 1] - u * u * w * c.dx * c.m[k + 1];
  }

  // Colour: a ramp of [position, colour, colour, …], read at any position between its rows.
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const isDark = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 < 116;
  function ramp(rows) {
    const R = rows.map((r) => [r[0], ...r.slice(1).map(hex)]);
    return (h) => {
      let i = 0;
      while (i < R.length - 2 && h > R[i + 1][0]) i++;
      const a = R[i], b = R[i + 1], t = clamp((h - a[0]) / (b[0] - a[0]));
      return a.slice(1).map((c, k) => c.map((v, j) => mix(v, b[k + 1][j], t)));
    };
  }

  // Lines drawn front to back: each one only where nothing in front of it stands higher. A line is a list of
  // heights, one per step across the picture. Steps after `from` and up to `to` go to the second path, so a line
  // can change colour on the way. `hides` under 1 lets a low line cover less than its own height.
  function horizon() {
    let M = 0, top = null;
    return {
      steps: () => M,
      size(m) { M = m; top = new Float32Array(M + 1); },
      clear() { top.fill(1e9); },
      line(paths, v, y, A, width, { end = M, tip = null, hides = 1, from = 0, to = 0 } = {}) {
        const dx = width / M;
        let P = null, level = false, py = 0, pd = 0;
        for (let j = 0; j <= end; j++) {
          const yy = y - v[j] * A, d = top[j] - yy;
          if (d > 0) {
            const Q = j > from && j <= to ? paths[1] : paths[0];
            if (!P) {                                                   // comes out from behind a nearer line
              if (j) { const q = pd / (pd - d); Q.moveTo((j - 1 + q) * dx, py + (yy - py) * q); } else Q.moveTo(0, yy);
              Q.lineTo(j * dx, yy); level = false;
            } else if (P === Q && yy === py) level = true;              // a flat stretch is one step, drawn when it ends
            else {
              if (level) { P.lineTo((j - 1) * dx, py); level = false; }
              if (P !== Q) Q.moveTo((j - 1) * dx, py);
              Q.lineTo(j * dx, yy);
            }
            P = Q;
            const e = y - v[j] * A * hides;
            if (e < top[j]) top[j] = e;
          } else if (P) {                                               // goes behind one
            if (level) P.lineTo((j - 1) * dx, py);
            const q = pd / (pd - d);
            P.lineTo((j - 1 + q) * dx, py + (yy - py) * q);
            P = null; level = false;
          }
          py = yy; pd = d;
        }
        if (P && level) P.lineTo(end * dx, py);
        if (P && tip) P.lineTo(tip[0], tip[1]);
      },
    };
  }

  // The stage. `beats` says how far down the page each step comes, in units of one step of scrolling, and `keys`
  // holds the picture at each step: numbers, so that between two steps the picture is on its way from one to the
  // other. `follow` lets the scroll drive a number directly, `words` a text, `size` fits the scene to the screen
  // and `draw` draws it. `explore` is the step where the reader's own handles appear, and `yours` what they have
  // set with them. From the first touch of a handle the picture is theirs (`mine`), wherever in that step they are.
  // `pace` gives a number its own time to follow, in thousandths of a second, where 85 would be too quick to see.
  // A picture with something still in the air says so: `draw` returns true, and is called again.
  function stage({ beats, end, lead = {}, keys, explore, yours, still = {}, jump = [], pace = {}, size, follow, words, draw }) {
    const tale = document.getElementById('story'), el = $('stage'), cv = $('canvas'), x = cv.getContext('2d'), page = document.body.classList;
    const steps = [...el.querySelectorAll('.story-step')];
    if (steps.length !== beats.length || keys.length !== beats.length) throw new Error('The picture and the words have different steps');
    const view = { W: 0, H: 0, wide: false, hair: 1, intro: calm ? 1 : 0, calm, dt: 16, x, el, cv, steps, bottom: (b) => b.offsetTop + b.offsetHeight, night: (on) => page.toggle('story-night', on) };
    const reader = { on: false };
    let U = 1, now = null, last = 0, busy = false, shown = -1;

    function target(p) {
      let k = 0;
      while (k < beats.length - 1 && p >= beats[k + 1] - 0.82) k++;
      const s = { ...keys[k] }, way = (p - (beats[k] - 0.82)) / 0.68, mine = k === explore && (way >= 1 || (reader.on && yours.used));
      if (k && !mine) { const t = ease(way), a = keys[k - 1]; for (const n in s) s[n] = mix(a[n], keys[k][n], t); }
      follow?.(s, p, k, mine);
      return s;
    }
    function say(p) {
      page.toggle('story-moved', p > 0.1);
      let k = 0;
      while (k < beats.length - 1 && p >= beats[k + 1] - (lead[k + 1] ?? 0.42)) k++;
      if (k !== shown) {
        shown = k;
        steps.forEach((b, i) => b.classList.toggle('is-on', i === k));
        reader.on = k === explore;
        page.toggle('story-yours', reader.on);
        $('controls').inert = !reader.on;
      }
      words?.(k, p);
    }
    // If the picture can't be drawn, the page goes back to its still and its words.
    function plain() {
      document.documentElement.classList.remove('js');
      page.remove('story-night', 'story-moved', 'story-yours', 'story-leaving', 'story-over');
      tale.style.height = '';
    }
    function frame(t) {
      try { step(t); } catch (error) { plain(); throw error; }
    }
    function step(t) {
      const dt = last ? clamp(t - last, 1, 60) : 16;
      last = t;
      const box = tale.getBoundingClientRect(), p = clamp(-box.top / U, 0, end), to = target(p);
      page.toggle('story-leaving', box.bottom < view.H - 2);
      page.toggle('story-over', box.bottom < 1);
      say(p);
      if (!now) now = { ...to };
      let far = 0;
      for (const n in to) {
        if (jump.includes(n)) { now[n] = to[n]; continue; }
        const d = to[n] - now[n], k = calm ? 1 : 1 - Math.exp(-dt / (pace[n] ?? 85));
        now[n] = Math.abs(d) < (still[n] ?? 0.0006) ? to[n] : now[n] + d * k;
        far += Math.abs(to[n] - now[n]);
      }
      if (view.intro < 1) { view.intro = Math.min(1, view.intro + dt / 2600); far = 1; }
      view.dt = dt;
      if (draw(now, view) || far > 0) requestAnimationFrame(frame); else busy = false;
    }
    const wake = () => { if (!busy) { busy = true; last = 0; requestAnimationFrame(frame); } };
    function resize() {
      view.W = el.clientWidth; view.H = el.clientHeight; view.wide = view.W >= 981;
      // Sharp up to two device pixels per pixel, and never more than six million in all.
      const dpr = Math.min(2, devicePixelRatio || 1, Math.max(1, Math.sqrt(6e6 / (view.W * view.H))));
      view.hair = 1 / dpr;                       // one device pixel: the thinnest line, and by far the fastest to draw
      cv.width = view.W * dpr; cv.height = view.H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
      size(view);
      U = view.H * (view.wide ? 0.66 : 0.8);
      tale.style.height = `${end * U + view.H}px`;
      wake();
    }
    addEventListener('scroll', wake, { passive: true });
    new ResizeObserver(resize).observe(el);
    document.fonts.ready.then(resize);
    resize();
    document.documentElement.dataset.story = 'on';
    return { view, reader, wake };
  }

  return { $, clamp, mix, ease, smooth, at, rgb, isDark, ramp, horizon, stage, ORANGE };
})();
