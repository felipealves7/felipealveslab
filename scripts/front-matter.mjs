// The front matter of a Lab page, read as the content collection gives it to a page, for the tests that work from the
// sources without building the site. It reads the shapes the Lab pages use and refuses any other: a value on its line,
// one level of nesting (answer:), and a list with one bracketed pair to a line (facts:). Dates become UTC dates, as
// the schema's z.coerce.date() makes them. Tested in scripts/records.test.mjs.

/** A double-quoted, single-quoted or plain value. */
function scalar(raw) {
  const s = raw.trim();
  let m;
  if ((m = /^"((?:[^"\\]|\\.)*)"\s*(#.*)?$/.exec(s))) return JSON.parse(`"${m[1]}"`);
  if ((m = /^'((?:[^']|'')*)'\s*(#.*)?$/.exec(s))) return m[1].replace(/''/g, "'");
  const v = s.replace(/\s+#.*$/, '');
  if (v === 'true' || v === 'false') return v === 'true';
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T00:00:00Z`);
  return v;
}

/** The front matter and the body of a Lab page. */
export function frontMatter(markdown) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(markdown);
  if (!m) throw new Error('no front matter');
  const data = {};
  let parent = null;
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const item = /^\s+-\s+(\[.*\])\s*$/.exec(line);
    if (item && parent) {
      data[parent] = [...(Array.isArray(data[parent]) ? data[parent] : []), JSON.parse(item[1])];
      continue;
    }
    const nested = /^\s+([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (nested && parent) { data[parent][nested[1]] = scalar(nested[2]); continue; }
    const top = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (!top) throw new Error(`cannot read the front matter line "${line}"`);
    if (top[2].trim() === '') { data[top[1]] = {}; parent = top[1]; } else { data[top[1]] = scalar(top[2]); parent = null; }
  }
  return { data, body: m[2] };
}
