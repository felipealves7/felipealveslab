// The site's type scale (public/css/identity.css): seven font sizes, set as CSS variables, and every
// font size in public/css uses one of them. Run: node --test scripts/type-scale.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const DIR = new URL('../public/css/', import.meta.url);
const sheets = readdirSync(DIR).filter((f) => f.endsWith('.css'))
  .map((name) => ({ name, css: readFileSync(new URL(name, DIR), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') }));
const STEPS = ['label', 'small', 'body', 'title', 'section', 'number', 'display'];

// The size part of a `font-size` value, or of a `font` shorthand ("600 var(--fs-label)/1 var(--sans)").
function sizes({ name, css }) {
  const out = [];
  for (const m of css.matchAll(/(?<![\w-])font-size\s*:\s*([^;}]+)/g)) out.push({ name, value: m[1].trim() });
  for (const m of css.matchAll(/(?<![\w-])font\s*:\s*([^;}]+)/g)) {
    const value = m[1].trim();
    if (value !== 'inherit') out.push({ name, value, shorthand: true });
  }
  return out;
}

test('every font size in public/css is a step of the type scale', () => {
  const off = sheets.flatMap(sizes).filter(({ value, shorthand }) => {
    const v = value.replace(/\s*!important$/, '');
    if (!shorthand && (v === 'inherit' || v === '0')) return false;
    const step = v.match(/var\(--fs-([a-z]+)\)/);
    if (!step || !STEPS.includes(step[1])) return true;
    return shorthand ? /\d(px|em|rem|vw|%)/.test(v.replace(/\/[\d.]+/, '')) : v !== step[0];
  });
  assert.deepEqual(off.map(({ name, value }) => `${name}: ${value}`), []);
});

test('the scale has seven steps, none under 12 px, each one larger than the last', () => {
  const identity = sheets.find((s) => s.name === 'identity.css').css;
  const read = (block) => Object.fromEntries([...block.matchAll(/--fs-([a-z]+)\s*:\s*(\d+)px/g)].map((m) => [m[1], +m[2]]));
  const phone = read(identity.match(/:root\s*\{([^}]*)\}/)[1]);
  const desktop = { ...phone, ...read(identity.match(/@media\s*\(min-width:\s*981px\)\s*\{\s*:root\s*\{([^}]*)\}/)[1]) };
  for (const scale of [phone, desktop]) {
    assert.deepEqual(Object.keys(scale), STEPS);
    const values = STEPS.map((s) => scale[s]);
    assert.ok(values[0] >= 12, `smallest step is ${values[0]} px`);
    values.slice(1).forEach((v, i) => assert.ok(v > values[i], `${STEPS[i + 1]} (${v} px) is larger than ${STEPS[i]}`));
  }
});
