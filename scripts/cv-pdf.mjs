// Prints the CV (cv/felipe-alves-cv.html) to public/cv/felipe-alves-cv.pdf with Chrome or Chromium,
// then records both files' SHA-256 in cv/felipe-alves-cv.sha256, so scripts/cv.test.mjs can tell when
// the PDF was not printed from the current source. Run it after any change to the CV:
//   node scripts/cv-pdf.mjs
// It uses the Chrome in CHROME if set, otherwise Google Chrome or Chromium where they usually install.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
export const SOURCE = 'cv/felipe-alves-cv.html';
export const PDF = 'public/cv/felipe-alves-cv.pdf';
export const SUMS = 'cv/felipe-alves-cv.sha256';

/** SHA-256 of a file in the repository, as hex. */
export const sha256 = (path) => createHash('sha256').update(readFileSync(join(root, path))).digest('hex');

/** The checksum file's text for the source and the PDF as they are now. */
export const sumsText = () => `${sha256(SOURCE)}  ${SOURCE}\n${sha256(PDF)}  ${PDF}\n`;

const CHROMES = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const chrome = CHROMES.find((path) => path && existsSync(path));
  if (!chrome) {
    console.error('No Chrome or Chromium found. Set CHROME to its path and run again.');
    process.exit(1);
  }
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-pdf-header-footer',
    '--allow-file-access-from-files',
    `--print-to-pdf=${join(root, PDF)}`,
    pathToFileURL(join(root, SOURCE)).href,
  ];
  // Chrome refuses to start its sandbox as root, as in some containers
  if (process.getuid?.() === 0) args.unshift('--no-sandbox');
  execFileSync(chrome, args, { stdio: 'inherit' });
  writeFileSync(join(root, SUMS), sumsText());
  console.log(`Printed ${PDF} from ${SOURCE}; checksums in ${SUMS}.`);
}
