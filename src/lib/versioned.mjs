// The address of a stylesheet or a script with a mark of what is in it, such as /css/base.css?v=1f3a9c2b. A browser can
// then keep the file (public/_headers), and a page that needs a newer one never gets the old one.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** @param {string} path a file in public/, as the site serves it. The site is built from the repository's root. */
export const versioned = (path) => `${path}?v=${createHash('sha256').update(readFileSync(join(process.cwd(), 'public', path))).digest('hex').slice(0, 8)}`;
