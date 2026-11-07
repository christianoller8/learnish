import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Vitest runs from the client package root.
const publicDir = resolve(globalThis.process.cwd(), 'public');
const manifest = JSON.parse(readFileSync(resolve(publicDir, 'manifest.webmanifest'), 'utf8'));
const indexHtml = readFileSync(resolve(globalThis.process.cwd(), 'index.html'), 'utf8');

describe('manifest.webmanifest (R1)', () => {
  it('has the required identity fields', () => {
    expect(manifest.name).toBe('Learnish · B2 First');
    expect(manifest.short_name).toBe('Learnish');
    expect(manifest.lang).toBe('es-ES');
    expect(manifest.id).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.start_url).toBe('/#/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.background_color).toBe('#07277D');
    expect(manifest.theme_color).toBe('#07277D');
  });

  it('declares the 192, 512 and maskable 512 PNG icons plus the SVG', () => {
    const find = (src) => manifest.icons.find((icon) => icon.src === src);
    expect(find('/icons/icon-192.png')).toMatchObject({ sizes: '192x192', type: 'image/png' });
    expect(find('/icons/icon-512.png')).toMatchObject({ sizes: '512x512', type: 'image/png' });
    expect(find('/icons/icon-maskable-512.png')).toMatchObject({ sizes: '512x512', purpose: 'maskable' });
    expect(find('/favicon.svg')).toMatchObject({ sizes: 'any', type: 'image/svg+xml' });
  });

  it('points every icon at a file that exists', () => {
    const sources = [...manifest.icons, ...manifest.shortcuts.flatMap((s) => s.icons ?? [])].map((icon) => icon.src);
    for (const src of sources) expect(existsSync(resolve(publicDir, `.${src}`)), src).toBe(true);
    expect(existsSync(resolve(publicDir, 'icons/apple-touch-icon.png'))).toBe(true);
  });

  it('has the plan and review shortcuts', () => {
    expect(manifest.shortcuts.map((s) => [s.name, s.url])).toEqual([
      ['Plan de hoy', '/#/plan'],
      ['Repaso', '/#/review'],
    ]);
  });
});

describe('index.html (R1)', () => {
  it('links the manifest, the apple touch icon and the theme colour', () => {
    expect(indexHtml).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(indexHtml).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />');
    expect(indexHtml).toContain('<meta name="theme-color" content="#07277D" />');
  });

  it('registers no service worker', () => {
    expect(indexHtml).not.toMatch(/serviceWorker/);
  });
});
