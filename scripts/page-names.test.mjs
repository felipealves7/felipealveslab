// Page names: what a browser tab, a search result and a shared link show for each page.
// The home page is named after my role, as About's timeline has it; each Work case and sinalvo after the title of its
// record; About after its place in the header; every other page ends with the site's name.
// They read the page sources; they do not build the site.
// Run: node --test scripts/page-names.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECORDS } from '../src/data/records.ts';
import { TIMELINE } from '../src/data/profile.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const NAME = 'Felipe Alves';

/** Every file under a folder of the repository, as repository paths. */
const walk = (dir) =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [relative(root, join(root, dir, e.name))]);

/** The name a page hands to its layout as title="…" or title={'…'}, or null for a name built from data. */
function titleOf(path) {
  const m = /<(?:Base|CaseLayout)\b[^>]*?\btitle=(?:"([^"]*)"|\{'([^']*)'\})/.exec(read(path));
  return m ? (m[1] ?? m[2]) : null;
}

// The pages a visitor can open: not the hidden ones (a leading _), not the sitemap.
const pages = walk('src/pages').filter((p) => p.endsWith('.astro') && !/(^|\/)_/.test(p));

test('the home page is named after my role today, as the timeline has it', () => {
  const [role, employer] = TIMELINE[0].title.replace(/\.$/, '').split(', ');
  assert.equal(titleOf('src/pages/index.astro'), `${NAME} — ${role} · ${employer}`);
});

test('each Work case and sinalvo is named after the title of its record', () => {
  assert.ok(RECORDS.length >= 4);
  for (const r of RECORDS) {
    const page = `src/pages${r.href}.astro`;
    const site = r.world === 'lab' ? `${NAME} Lab` : NAME;
    assert.equal(titleOf(page), `${r.title} — ${site}`, page);
  }
});

test('About is named after its place in the header', () => {
  assert.equal(titleOf('src/pages/about.astro'), `About — ${NAME}`);
});

test('every other page ends its name with the site’s, and the Lab pages’ names are built the same way', () => {
  for (const page of pages) {
    if (page === 'src/pages/index.astro') continue;
    const title = titleOf(page);
    if (title === null) continue;
    assert.match(title, new RegExp(`^\\S.* — ${NAME}( Lab)?$`), page);
  }
  assert.match(read('src/pages/lab/[slug].astro'), /title=\{`\$\{d\.title\} — Felipe Alves Lab`\}/);
});

test('no page shows a tagline the site no longer uses', () => {
  for (const file of walk('src').filter((p) => /\.(astro|ts|mjs|md)$/.test(p))) {
    assert.doesNotMatch(read(file), /Product\s*[·×|.]\s*Data\s*[·×|.]\s*Transformation/i, file);
  }
});
