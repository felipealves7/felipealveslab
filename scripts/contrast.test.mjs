// Contrast of every colour pair the site uses, computed from public/css/tokens.css with the WCAG 2
// formula: text needs 4.5:1 or more, and controls (focus rings, the current-page underline) 3:1. The home page's
// opening picture changes colour with the hour: scripts/home-picture.test.mjs checks its words at every one.
// Run: node --test scripts/contrast.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  ['ink', 'paper', 'text on every page'],
  ['ink', 'work-grey', 'text on a grey frame'],
  ['muted', 'paper', 'secondary text'],
  ['muted', 'work-grey', 'secondary text on a grey frame'],
  ['muted', 'lab-tint', 'secondary text on the tint'],
  ['frame-text', 'work-grey', 'text inside a grey frame'],
  ['mark', 'paper', 'LAB, labels and answer numbers on paper'],
  ['mark', 'lab-tint', 'labels and answer numbers on the tint'],
  ['ink', 'lab-tint', 'text on the tint'],
  ['lab-on-ink', 'ink', 'LAB in the footer'],
  ['paper', 'ink', 'text and links in the footer'],
  ['follow', 'paper', 'the words that name what a picture follows'],
  ['paper', 'follow', 'words on an orange disc in a picture'],
  ['paper', 'night', 'words in a picture set at night'],
  ['lab-on-ink', 'night', 'the words that name what a night picture follows'],
];
const CONTROL_PAIRS = [
  ['ink', 'paper', 'the focus ring and the current-page underline on paper'],
  ['ink', 'work-grey', 'the focus ring on a grey frame'],
  ['ink', 'lab-tint', 'the focus ring on the tint'],
  ['lab-on-ink', 'ink', 'the focus ring in the footer'],
];
// Rules between rows, and the sun over a landscape: no reader needs either, so they have no minimum.
const DECORATIVE = ['rule', 'sun'];
// The ratios as computed when the colours were chosen, to two decimals: a token that changes has to be looked at again.
const TABLE = {
  'ink/paper': 16.84, 'ink/work-grey': 14.41, 'muted/paper': 6.24, 'muted/work-grey': 5.33, 'muted/lab-tint': 5.56,
  'frame-text/work-grey': 8.14, 'follow/paper': 4.52, 'mark/paper': 6.72, 'mark/lab-tint': 5.99, 'ink/lab-tint': 15.02,
  'lab-on-ink/ink': 6.86, 'paper/night': 18.51, 'lab-on-ink/night': 7.53,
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

test('the ratios are the ones the colours were chosen for', () => {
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
