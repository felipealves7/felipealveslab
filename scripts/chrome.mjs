// The Chrome or Chromium that the scripts print and photograph pages with: the one in CHROME if set, otherwise
// Google Chrome or Chromium where they usually install, or where Playwright's containers keep it.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const CHROMES = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/opt/pw-browsers/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

/** Opens a page in Chrome with no window, for the action in its arguments, such as --print-to-pdf. */
export function chrome(url, ...args) {
  const path = CHROMES.find((p) => p && existsSync(p));
  if (!path) throw new Error('No Chrome or Chromium found. Set CHROME to its path and run again.');
  // Chrome refuses to start its sandbox as root, as in some containers
  const root = process.getuid?.() === 0 ? ['--no-sandbox'] : [];
  execFileSync(path, [...root, '--headless=new', '--disable-gpu', '--disable-component-update', '--allow-file-access-from-files', ...args, url], { stdio: ['ignore', 'ignore', 'pipe'] });
}
