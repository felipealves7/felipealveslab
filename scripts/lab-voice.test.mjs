// Lab pages mark a source that was not opened as "not verified" (CLAUDE.md rule 3) and never narrate
// how an agent's session went. Every section is checked: the whole page speaks as Felipe.
// Run: node --test scripts/lab-voice.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../src/content/lab/', import.meta.url);
const pages = readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('_'));

// Session narration seen on published pages: what a fetch did, rather than what the source says.
const NARRATION = [/could not be opened from here/i, /refused the request/i, /\bnot opened:/i];

test('no Lab page narrates a fetch; unopened sources are marked not verified', () => {
  assert.ok(pages.length > 0);
  for (const f of pages) {
    const text = readFileSync(new URL(f, dir), 'utf8');
    for (const re of NARRATION) assert.doesNotMatch(text, re, `${f}: write "not verified" instead of ${re}`);
  }
});
