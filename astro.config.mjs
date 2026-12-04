import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://felipealveslab.com',
  output: 'static',
  // /about is built as about.html. Cloudflare Pages serves it without the extension.
  build: { format: 'file' },
  trailingSlash: 'never',
  // Keep whitespace between inline elements as rendered before Astro 7 (its default is 'jsx').
  compressHTML: true,
});
