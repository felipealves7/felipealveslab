// Contrast of every colour pair the site uses, computed from public/css/tokens.css with the WCAG 2
// formula: text needs 4.5:1 or more, and controls (focus rings, the current-page underline) 3:1.
// Run: node --test scripts/contrast.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8');

/** The colour tokens in a stylesheet: `--color-ink: #191919` gives { ink: '#191919' }. */
export function colourTokens(css) {
  return Object.fromEntries([...css.matchAll(/--color-([a-z-]+)\s*:\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2].toLowerCase()]));
}

/** WCAG 2 relative luminance of a #rrggbb colour. */
export function luminance(hex) {
  const channel = (i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** WCAG 2 contrast ratio of two colours, from 1 to 21. */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5;
const CONTROL = 3;

// [foreground, background, where the site uses it]
const TEXT_PAIRS = [
  ['ink', 'paper', 'text in both worlds'],
  ['ink', 'work-grey', 'text on a Work frame'],
  ['muted', 'paper', 'secondary text'],
  ['muted', 'work-grey', 'secondary text on a Work frame'],
  ['muted', 'lab-tint', 'secondary text on the Lab tint'],
  ['frame-text', 'work-grey', 'text inside a grey frame'],
  ['ink', 'lab-orange', 'text on the Lab\'s lead surface'],
  ['mark', 'paper', 'LAB, Lab labels and answer numbers on paper'],
  ['mark', 'lab-tint', 'Lab labels and answer numbers on the tint'],
  ['ink', 'lab-tint', 'text on the Lab tint'],
  ['lab-on-ink', 'ink', 'LAB in the footer'],
  ['paper', 'ink', 'text and links in the footer'],
  ['follow', 'paper', 'the words that name what a picture follows'],
  ['paper', 'follow', 'words on an orange disc in a picture'],
];
const CONTROL_PAIRS = [
  ['ink', 'paper', 'the focus ring and the current-page underline on paper'],
  ['ink', 'work-grey', 'the focus ring on a Work frame'],
  ['ink', 'lab-tint', 'the focus ring on the Lab tint'],
  ['ink', 'lab-orange', 'the focus ring on the Lab\'s lead surface'],
  ['lab-on-ink', 'ink', 'the focus ring in the footer'],
  ['mark', 'paper', 'the Lab\'s current-page underline'],
];
// Rules between rows are decorative: they carry no meaning a reader needs, so they have no minimum.
const DECORATIVE = ['rule'];
// Pairs the site never uses for text: only ink goes on the Lab orange.
const NEVER = [['paper', 'lab-orange'], ['muted', 'lab-orange']];
// The ratios in the design's token table, to two decimals: the formula here must give the same.
const TABLE = {
  'ink/paper': 17.58, 'ink/work-grey': 14.41, 'muted/paper': 6.51, 'muted/work-grey': 5.33,
  'muted/lab-tint': 5.56, 'frame-text/work-grey': 8.14, 'ink/lab-orange': 4.58, 'paper/lab-orange': 3.84,
  'follow/paper': 4.50, 'mark/paper': 7.02, 'mark/lab-tint': 5.99, 'ink/lab-tint': 15.02, 'lab-on-ink/ink': 6.86,
};

const colours = colourTokens(read('public/css/tokens.css'));
const ratio = (fg, bg) => {
  assert.ok(colours[fg] && colours[bg], `tokens.css defines --color-${fg} and --color-${bg}`);
  return contrast(colours[fg], colours[bg]);
};

test('the formula gives the known extremes', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.equal(contrast('#191919', '#191919'), 1);
  assert.equal(contrast('#ffffff', '#000000'), contrast('#000000', '#ffffff'));
});

test('every colour token is checked as text, as a control, or is decorative', () => {
  const used = new Set([...TEXT_PAIRS, ...CONTROL_PAIRS].flatMap(([fg, bg]) => [fg, bg]));
  assert.deepEqual(Object.keys(colours).sort(), [...new Set([...used, ...DECORATIVE])].sort());
});

test('the ratios match the design\'s token table', () => {
  for (const [pair, expected] of Object.entries(TABLE)) {
    const [fg, bg] = pair.split('/');
    const r = ratio(fg, bg);
    assert.ok(Math.abs(r - expected) <= 0.005 + 1e-9, `${pair}: ${r.toFixed(4)}, table ${expected}`);
  }
});

test('text is 4.5:1 or more on every surface it sits on', () => {
  for (const [fg, bg, use] of TEXT_PAIRS) {
    const r = ratio(fg, bg);
    assert.ok(r >= TEXT, `${fg} on ${bg} (${use}) is ${r.toFixed(2)}:1, under ${TEXT}:1`);
  }
});

test('controls are 3:1 or more against what is around them', () => {
  for (const [fg, bg, use] of CONTROL_PAIRS) {
    const r = ratio(fg, bg);
    assert.ok(r >= CONTROL, `${fg} on ${bg} (${use}) is ${r.toFixed(2)}:1, under ${CONTROL}:1`);
  }
});

test('white and grey are under 4.5:1 on the Lab orange, so only ink goes on it', () => {
  for (const [fg, bg] of NEVER) assert.ok(ratio(fg, bg) < TEXT, `${fg} on ${bg} now passes: the rule can be reviewed`);
});

test('no stylesheet uses the Lab orange as a text colour, or puts anything but ink on it', () => {
  const orange = new RegExp(`var\\(--color-lab-orange\\)|${colours['lab-orange']}`, 'i');
  const ink = new RegExp(`^(?:var\\(--color-ink\\)|${colours.ink}|inherit|currentColor)$`, 'i');
  for (const file of readdirSync(root + 'public/css').filter((f) => f.endsWith('.css'))) {
    const css = read(`public/css/${file}`).replace(/\/\*[^]*?\*\//g, '');
    for (const [, body] of css.matchAll(/\{([^{}]*)\}/g)) {
      const decl = Object.fromEntries([...body.matchAll(/(?:^|;)\s*([a-z-]+)\s*:\s*([^;]+)/gi)].map((m) => [m[1].toLowerCase(), m[2].trim()]));
      assert.doesNotMatch(decl.color ?? '', orange, `${file}: the Lab orange is never a text colour`);
      const onOrange = orange.test(decl.background ?? '') || orange.test(decl['background-color'] ?? '');
      if (onOrange && decl.color) assert.match(decl.color, ink, `${file}: only ink goes on the Lab orange`);
    }
  }
});
