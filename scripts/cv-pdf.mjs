// Prints the CV (cv/felipe-alves-cv.html) to public/cv/felipe-alves-cv.pdf with Chrome or Chromium,
// then records both files' SHA-256 in cv/felipe-alves-cv.sha256, so scripts/cv.test.mjs can tell when
// the PDF was not printed from the current source. Run it after any change to the CV:
//   node scripts/cv-pdf.mjs
// scripts/chrome.mjs finds Chrome; CHROME names another one.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chrome } from './chrome.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
export const SOURCE = 'cv/felipe-alves-cv.html';
export const PDF = 'public/cv/felipe-alves-cv.pdf';
export const SUMS = 'cv/felipe-alves-cv.sha256';

/** SHA-256 of a file in the repository, as hex. */
export const sha256 = (path) => createHash('sha256').update(readFileSync(join(root, path))).digest('hex');

/** The checksum file's text for the source and the PDF as they are now. */
export const sumsText = () => `${sha256(SOURCE)}  ${SOURCE}\n${sha256(PDF)}  ${PDF}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  chrome(pathToFileURL(join(root, SOURCE)).href, '--no-pdf-header-footer', `--print-to-pdf=${join(root, PDF)}`);
  writeFileSync(join(root, SUMS), sumsText());
  console.log(`Printed ${PDF} from ${SOURCE}; checksums in ${SUMS}.`);
}
