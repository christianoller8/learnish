/* global console, document -- `document` is used inside page.evaluate, which runs in the browser */
// Draws the B2 sticker mark (DESIGN.md §1.3) into the installable-app icons with Playwright and the Edge that
// is already installed. Run by hand when the mark changes: `node client/scripts/generate-icons.mjs`.
// The PNGs are committed; this script does not run in the build.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../public/icons');
mkdirSync(outDir, { recursive: true });

// Archivo variable (width axis) straight from node_modules, embedded so the page needs no network or file access.
const fontPath = join(dirname(require.resolve('@fontsource-variable/archivo/package.json')), 'files', 'archivo-latin-wdth-normal.woff2');
const fontData = readFileSync(fontPath).toString('base64');

const SHELL = '#07277D';
const GOLD = 'linear-gradient(115deg, #f8dc7f 0%, #e5ab12 24%, #fff1bd 42%, #d79a0c 60%, #f3cf5f 80%, #c4860a 100%)';

/**
 * @param {{ size: number, markRatio: number, background: string | null }} spec  `markRatio`: mark width / icon width
 */
const html = ({ size, markRatio, background }) => `<!doctype html>
<meta charset="utf-8">
<style>
  @font-face { font-family: Archivo; src: url(data:font/woff2;base64,${fontData}) format('woff2'); font-weight: 100 900; font-stretch: 62% 125%; }
  html, body { margin: 0; background: transparent; }
  #icon { width: ${size}px; height: ${size}px; display: grid; place-items: center; background: ${background ?? 'transparent'}; }
  #mark {
    --size: ${Math.round(size * markRatio)}px;
    width: var(--size); height: var(--size); border-radius: calc(var(--size) * 0.3); background: ${GOLD};
    border: calc(var(--size) * 0.065) solid #fff; box-sizing: border-box; display: grid; place-items: center;
    transform: rotate(-6deg); box-shadow: 0 calc(var(--size) * 0.05) calc(var(--size) * 0.12) -2px rgb(0 0 0 / 0.45);
  }
  #mark span { font: 900 calc(var(--size) * 0.43) / 1 Archivo; font-stretch: 62%; color: #15172e; letter-spacing: -0.01em; transform: rotate(6deg); }
</style>
<div id="icon"><div id="mark"><span>B2</span></div></div>`;

const ICONS = [
  { file: 'icon-192.png', size: 192, markRatio: 0.78, background: null },
  { file: 'icon-512.png', size: 512, markRatio: 0.78, background: null },
  // Maskable: the mark sits at 60 % inside the 80 % safe zone, on the rail blue, full bleed.
  { file: 'icon-maskable-512.png', size: 512, markRatio: 0.6, background: SHELL },
  { file: 'apple-touch-icon.png', size: 180, markRatio: 0.66, background: SHELL },
];

const browser = await chromium.launch({ channel: 'msedge' });
try {
  for (const spec of ICONS) {
    const page = await browser.newPage({ viewport: { width: spec.size, height: spec.size }, deviceScaleFactor: 1 });
    await page.setContent(html(spec));
    await page.evaluate(() => document.fonts.ready);
    const buffer = await page.locator('#icon').screenshot({ omitBackground: spec.background === null });
    writeFileSync(join(outDir, spec.file), buffer);
    console.log(`wrote ${spec.file} (${spec.size} px)`);
    await page.close();
  }
} finally {
  await browser.close();
}
