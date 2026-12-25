// The home page's opening picture follows the clock of whoever is reading: the sun stands at their hour, the land takes
// that hour's light, and the dot shows what power cost at that hour on the day in orange. The reader can drag the sun,
// or move it with the arrow keys. The page holds this script right after the picture, so the first thing it paints is
// the reader's own hour. Without JavaScript the picture stays at noon (public/css/front.css). No library, no network.
(() => {
  const $ = (selector) => document.querySelector(selector);
  const { prices, line, horizon, low, cents } = JSON.parse(document.getElementById('day').textContent);
  const root = document.documentElement;
  const hero = $('.hero'), who = $('.hero-who'), scene = $('.scene'), land = $('.land'), sun = $('.sun');
  const stem = $('.stem'), dot = $('.dot'), tag = $('.tag'), says = $('.tale-says'), bar = $('meta[name="theme-color"]');

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const soft = (t) => t * t * (3 - 2 * t);

  // The light of the hour: the sky, the sky at the horizon, the ground. Day and night meet at sunrise and at sunset with
  // nothing in between, so the words always stand on a ground they can be read on; the stylesheet fades one into the other.
  const [SUNRISE, SUNSET] = [5.5, 17.5];
  const LIGHT = [
    [0, '#0E1115', '#161B23', '#0E1115'],
    [5.05, '#10141A', '#232A36', '#10141A'],
    [SUNRISE, '#141922', '#3A3440', '#11151B'],
    [SUNRISE, '#D3DDE8', '#FBE0BE', '#EEEFED'],
    [7.6, '#F8F7F3', '#FCF4E3', '#F9F8F4'],
    [9, '#FBFAF7', '#FBFAF7', '#FBFAF7'],
    [15.6, '#FBFAF7', '#FBFAF7', '#FBFAF7'],
    [SUNSET, '#F2DEC6', '#F8C88F', '#F2E8DB'],
    [SUNSET, '#191B22', '#573733', '#13151A'],
    [19.2, '#0E1115', '#1A2029', '#0E1115'],
    [24, '#0E1115', '#161B23', '#0E1115'],
  ].map(([hour, ...colours]) => [hour, colours.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)))]);
  function light(hour) {
    let i = 0;
    while (i < LIGHT.length - 2 && hour >= LIGHT[i + 1][0]) i += 1;
    const [[from, a], [to, b]] = [LIGHT[i], LIGHT[i + 1]];
    const t = clamp((hour - from) / (to - from));
    return a.map((c, k) => `rgb(${c.map((v, j) => Math.round(mix(v, b[k][j], t))).join(' ')})`);
  }

  const money = (price) => {
    const c = Math.round(price * cents);
    return c < 100 ? `${c} cents` : `R$${(c / 100).toFixed(2)}`;
  };
  const two = (n) => String(n).padStart(2, '0');
  const clock = (time) => `${two(Math.floor(time) % 24)}:${two(Math.floor((time % 1) * 60 + 1e-6))}`;
  const now = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };

  // `live` until the reader takes the sun: then the picture keeps the hour they chose.
  let live = true;
  let time = now();
  let box = {};

  function measure() {
    const [h, s, l] = [hero, scene, land].map((e) => e.getBoundingClientRect());
    const wide = innerWidth >= 981;
    const words = who.getBoundingClientRect();
    box = {
      width: s.width,
      wide,
      radius: sun.offsetWidth / 2,
      land: l.top - s.top,
      height: l.height,
      sea: l.top - s.top + l.height * horizon,
      // What the sun must not cover: the words, or beside them, where the screen is wide, the header.
      under: words.bottom - s.top,
      right: (wide ? $('.hero h1') : who).getBoundingClientRect().right - s.left,
      header: $('.masthead').getBoundingClientRect().bottom - s.top,
    };
    hero.style.setProperty('--sea', `${s.top - h.top + box.sea}px`);
  }

  function draw() {
    const { width, radius, sea } = box;
    const x = (time / 24) * width;
    // Prices are for whole hours, so the light and the sun follow the middle of the hour.
    const hour = time - 0.5;
    const up = Math.sin((Math.PI * (hour - SUNRISE)) / (SUNSET - SUNRISE));
    const night = hour < SUNRISE || hour >= SUNSET;
    const [air, glow, ground] = light(hour);
    hero.style.setProperty('--air', air);
    hero.style.setProperty('--low', glow);
    hero.style.setProperty('--ground', ground);
    root.classList.toggle('night', night);
    bar.content = air;

    // The sun climbs as high as the words let it; beside them, up to the header.
    const beside = box.wide ? soft(clamp((x - radius - box.right) / 90)) : 0;
    const roof = mix(box.under + radius + 14, box.header + radius + 26, beside);
    const sunX = clamp(x, radius + 6, width - radius - 6);
    const sunY = night ? Math.min(roof - 8, sea - radius - 40) : sea - Math.max(radius * 0.9, sea - roof) * up;
    sun.style.transform = `translate(${sunX}px,${sunY}px)`;

    // The dot on the day's line, and one stem from the sun through the dot to the price under the picture.
    const at = clamp((time / 24) * (line.length - 1), 0, line.length - 1);
    const k = Math.min(line.length - 2, Math.floor(at));
    const y = box.land + mix(line[k], line[k + 1], at - k) * box.height;
    dot.style.transform = `translate(${x}px,${y}px)`;
    const price = money(prices[Math.floor(time) % 24]);
    tag.firstElementChild.textContent = price;
    tag.lastElementChild.textContent = live ? `${clock(time)}, now` : clock(Math.floor(time));
    const half = tag.offsetWidth / 2 + 6;
    const foot = box.land + low * box.height + 10;
    tag.style.transform = `translate(${clamp(x, half, width - half)}px,${foot}px)`;
    const from = Math.min(sunY + radius + 8, y - 10);
    stem.style.transform = `translate(${x}px,${from}px) scaleY(${Math.max(0, foot - 5 - from)})`;

    sun.setAttribute('aria-valuenow', Math.floor(time));
    sun.setAttribute('aria-valuetext', `${clock(Math.floor(time))}, ${price}`);
  }

  /** The sentence under the picture: this hour's price, then the ones worth comparing it with. */
  function tell() {
    const h = Math.floor(time) % 24;
    const [lunch, dinner] = [money(prices[12]), money(prices[18])];
    let rest = `At six it had cost ${dinner}, and at lunch ${lunch}.`;
    if (h < 9) rest = `By lunch it cost ${lunch}, and at six in the evening ${dinner}.`;
    else if (h < 18) rest = `At six in the evening it cost ${dinner}.`;
    else if (h === 18) rest = `At lunch it had cost ${lunch}.`;
    const when = live ? `It’s ${clock(time)}. On 1 September 2026, at this hour,` : `At ${clock(h)} on 1 September 2026,`;
    says.textContent = `${when} the power for a ten-minute hot shower in Brazil cost ${money(prices[h])}. ${rest}`;
  }

  let queued = 0;
  const show = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; draw(); }); };
  function set(hour) {
    time = clamp(hour, 0, 23.99);
    live = false;
    hero.classList.add('used');
    show();
    tell();
  }

  // Drag anywhere on the picture. Only a sideways move takes the sun, so a finger that goes up or down scrolls the page.
  let held = null, startX = 0, startY = 0, moving = false;
  const follow = (e) => { const r = scene.getBoundingClientRect(); set(((e.clientX - r.left) / r.width) * 24); };
  scene.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    [held, startX, startY, moving] = [e.pointerId, e.clientX, e.clientY, false];
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId !== held) return;
    const across = Math.abs(e.clientX - startX);
    if (!moving && (across < 6 || across < Math.abs(e.clientY - startY))) return;
    moving = true;
    follow(e);
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => { if (e.pointerId === held) held = null; });
  scene.addEventListener('click', (e) => { if (e.detail && !moving) follow(e); });
  sun.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    const to = step ? Math.floor(time) + 0.5 + step : { Home: 0.5, End: 23.5 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    set(to);
  });

  sun.disabled = false;
  measure();
  draw();
  tell();
  hero.classList.add('ready');
  document.fonts?.ready.then(() => { measure(); draw(); });
  new ResizeObserver(() => { measure(); show(); }).observe(hero);
  setInterval(() => { if (live) { time = now(); show(); tell(); } }, 20000);

  // Once, as the page opens: the sun travels the last three hours to the reader's own.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const to = time, from = Math.max(0, to - 3), began = performance.now();
    const step = (at) => {
      if (!live) return;
      const t = clamp((at - began) / 1500);
      time = t < 1 ? mix(from, to, 1 - (1 - t) ** 3) : now();
      draw();
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
})();
