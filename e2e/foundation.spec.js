/* global document -- used inside page.evaluate, which runs in the browser */
import { expect, test } from '@playwright/test';
import { AppPage } from './support/app.js';

test.describe('Foundation', () => {
  // The real server starts with a fresh profile, which the app sends to /welcome; these tests are about the
  // shell, so finish the onboarding first (the onboarding itself is covered by the client tests).
  test.beforeAll(async ({ request }) => {
    const response = await request.patch('/api/profile', { data: { onboardingDone: true }, headers: { 'X-Learnish-Client': '1' } });
    expect(response.ok()).toBe(true);
  });

  test('loads the shell with its landmarks and the skip link', { tag: ['@critical', '@e2e', '@foundation'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/');
    await expect(page).toHaveTitle(/Learnish/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(app.nav).toBeVisible();
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(app.main).toBeVisible();

    // The skip link is the first stop of the tab order and moves focus to <main>.
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Saltar al contenido' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(app.main).toBeFocused();
  });

  test('navigates the rail and Pruebas stays visible and working', { tag: ['@critical', '@e2e', '@foundation'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/');
    const pruebas = app.railLink('Pruebas');
    await expect(pruebas).toBeVisible();
    await expect(app.railLink('Ajustes')).toBeVisible();

    await pruebas.click();
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(pruebas).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'Pruebas' })).toBeVisible();

    const counter = page.getByRole('status').filter({ hasText: /^\d+$/ }).first();
    await expect(counter).toHaveText('0');
    await page.getByRole('button', { name: 'Sumar 1' }).click();
    await page.getByRole('button', { name: 'Sumar 1' }).click();
    await expect(counter).toHaveText('2');

    // A section whose feature is not built yet says so instead of failing.
    await app.railLink('Logros').click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/#/this-route-does-not-exist');
    await expect(page.getByRole('heading', { name: 'Esta página no existe.' })).toBeVisible();
  });

  test('theme change persists after a reload', { tag: ['@critical', '@e2e', '@foundation'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/settings');
    await page.getByRole('radio', { name: 'Oscuro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.reload();
    await expect(app.main).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radio', { name: 'Oscuro' })).toBeChecked();

    // Leave the shared server state as we found it.
    await page.getByRole('radio', { name: 'Según el sistema' }).first().click();
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
  });

  test('reduced motion preference puts the rm class on the page', { tag: ['@high', '@e2e', '@foundation'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/settings');
    await page.getByRole('radio', { name: 'Reducidas' }).click();
    await expect(page.locator('html')).toHaveClass(/\brm\b/);
    await page.getByRole('radio', { name: 'Completas' }).click();
    await expect(page.locator('html')).not.toHaveClass(/\brm\b/);
    await page.getByRole('radio', { name: 'Según el sistema' }).last().click();
  });

  test('the API key is saved and shown masked, never in full', { tag: ['@critical', '@e2e', '@foundation'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/settings');
    const key = 'sk-ant-api03-FOUNDATIONTESTKEY0000aB3F';
    const field = page.getByLabel('Clave de la API de Anthropic');
    await field.fill(key);
    await page.getByRole('button', { name: 'Guardar' }).click();

    await expect(page.getByText('sk-ant-…aB3F')).toBeVisible();
    await expect(field).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(key);
    await expect(page.getByText('Solo se muestran los últimos 4 caracteres.')).toBeVisible();

    // After a reload the page still has no way to show the key.
    await page.reload();
    await expect(page.getByText('sk-ant-…aB3F')).toBeVisible();
    await expect(page.locator('body')).not.toContainText(key);

    // Remove it (confirm dialog) so the shared server ends without a key.
    await page.getByRole('button', { name: 'Quitar', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Quitar', exact: true }).click();
    await expect(page.getByLabel('Clave de la API de Anthropic')).toBeVisible();
  });

  test('the palette finds a theory topic from the fixtures and opens it', { tag: ['@critical', '@e2e', '@foundation'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/');
    await app.searchInPalette('cond');
    // Theory topics are listed by their English title ("Conditionals"); the Spanish summary is the snippet.
    const option = page.getByRole('option', { name: /Conditionals/ }).first();
    await expect(option).toBeVisible();
    await expect(option).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
    await expect(app.palette).toBeHidden();
    await expect.poll(() => app.hash()).toBe('/theory/grammar-conditionals');

    // Go-to commands work without the server, and Esc closes the palette.
    await app.openPalette();
    await app.paletteInput.fill('prue');
    await expect(page.getByRole('option', { name: /Pruebas/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(app.palette).toBeHidden();
  });

  test('shows the server-down screen and recovers by itself', { tag: ['@high', '@e2e', '@foundation'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/sandbox');
    await page.route('**/api/**', (route) => route.abort('connectionrefused'));
    // The search page fires a request on mount: the failed request flips the app to the server-down screen.
    await page.goto('/#/search?q=cond');
    const down = page.getByRole('heading', { name: 'No puedo conectar con Learnish' });
    await expect(down).toBeVisible({ timeout: 15_000 });

    await page.unroute('**/api/**');
    await page.getByRole('button', { name: 'Reintentar ahora' }).click();
    await expect(down).toBeHidden();
  });
});

test.describe('Foundation v2.1', () => {
  const headers = { 'X-Learnish-Client': '1' };
  const patchProfile = async (request, data) => {
    const response = await request.patch('/api/profile', { data, headers });
    expect(response.ok()).toBe(true);
  };
  const reminderText = /Te faltan \d+ XP para tu objetivo de hoy|Todavía no has estudiado hoy/;

  test.beforeAll(async ({ request }) => {
    await patchProfile(request, { onboardingDone: true, readingSize: 'm', contrast: 'system', reminderEnabled: false, tourDone: true });
  });

  test('the rail folds with the button and with [, and stays folded after a reload', { tag: ['@v21', '@high', '@e2e', '@foundation'] }, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const app = new AppPage(page);
    await app.goto('/');
    const fold = page.getByRole('button', { name: 'Contraer menú' });
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
    await fold.click();
    await expect(page.getByRole('button', { name: 'Expandir menú' })).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('learnish.rail'))).toBe('collapsed');

    await page.reload();
    await expect(app.main).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-rail', 'collapsed');
    await expect(page.getByRole('button', { name: 'Expandir menú' })).toBeVisible();
    // Folded, the rail is 76 px wide and its labels are only for screen readers.
    expect((await app.nav.boundingBox()).width).toBeLessThan(100);

    // [ unfolds it (focus is on the page, not in a field).
    await page.locator('body').click({ position: { x: 700, y: 400 } });
    await page.keyboard.press('[');
    await expect(page.getByRole('button', { name: 'Contraer menú' })).toBeVisible();
    await expect.poll(async () => (await app.nav.boundingBox()).width).toBeGreaterThan(200);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('learnish.rail'))).toBe('expanded');
  });

  test('the manifest and the icons are served and linked', { tag: ['@v21', '@medium', '@e2e', '@foundation'] }, async ({ page, request }) => {
    const manifest = await request.get('/manifest.webmanifest');
    expect(manifest.status()).toBe(200);
    const body = await manifest.json();
    expect(body.short_name).toBe('Learnish');
    for (const icon of body.icons) expect((await request.get(icon.src)).status(), icon.src).toBe(200);
    expect((await request.get('/icons/apple-touch-icon.png')).status()).toBe(200);
    await page.goto('/');
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  });

  test('"Muy grande" sets data-reading-size before React mounts after a reload', { tag: ['@v21', '@high', '@e2e', '@foundation'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/settings');
    await page.getByRole('radio', { name: 'Muy grande' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-reading-size', 'xl');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('learnish.readingSize'))).toBe('xl');

    // theme-init.js runs in <head>: the attribute is there at domcontentloaded, before the app renders.
    await page.reload({ waitUntil: 'domcontentloaded' });
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-reading-size'))).toBe('xl');
    await expect(app.main).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Muy grande' })).toBeChecked();

    await page.getByRole('radio', { name: 'Normal' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-reading-size', /.+/);
  });

  test('"Contraste alto" sets data-contrast and persists', { tag: ['@v21', '@high', '@e2e', '@foundation'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/settings');
    await page.getByRole('switch', { name: 'Contraste alto' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-contrast', 'more');
    await page.reload({ waitUntil: 'domcontentloaded' });
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-contrast'))).toBe('more');
    await expect(page.getByRole('switch', { name: 'Contraste alto' })).toHaveAttribute('aria-checked', 'true');

    await page.getByRole('switch', { name: 'Contraste alto' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-contrast', /.+/);
  });

  test('the study reminder shows once after the hour and "Ahora no" hides it', { tag: ['@v21', '@high', '@e2e', '@foundation'] }, async ({ page, request }) => {
    // The daily goal is latched on the shared database by whichever spec earned XP first, so this test does not read
    // it: the gamification response is stubbed for this page only, with the goal unmet and a known XP left.
    await page.route('**/api/gamification', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({ response, json: { ...body, dailyGoal: { ...body.dailyGoal, goalXp: 50, todayXp: 20, met: false, justMet: false } } });
    });
    const { reminderEnabled, reminderTime } = await (await request.get('/api/profile')).json();
    await patchProfile(request, { reminderEnabled: true, reminderTime: '19:00' });
    try {
      await page.clock.install({ time: new Date('2026-11-06T18:00:00') });
      const app = new AppPage(page);
      await app.goto('/');
      await expect(page.getByText(reminderText)).toHaveCount(0);

      await page.clock.fastForward('02:00:00'); // 20:00: the check runs every minute
      const banner = page.getByText(/Te faltan 30 XP para tu objetivo de hoy/); // the stubbed 50 - 20
      await expect(banner).toBeVisible();
      await page.getByRole('button', { name: 'Ahora no' }).click();
      await expect(banner).toBeHidden();

      await page.clock.fastForward('01:00:00');
      await expect(banner).toBeHidden();
    } finally {
      await patchProfile(request, { reminderEnabled, reminderTime });
    }
  });

  test('the guided tour from Settings: next, Esc and tourDone saved', { tag: ['@v21', '@high', '@e2e', '@foundation'] }, async ({ page, request }) => {
    await patchProfile(request, { tourDone: false });
    const app = new AppPage(page);
    await app.goto('/settings');
    await page.getByRole('button', { name: 'Repetir la visita guiada' }).click();
    const tour = page.getByRole('dialog');
    await expect(tour).toBeVisible();
    await expect(tour.getByRole('heading', { name: 'Inicio' })).toBeVisible();
    // An early "Siguiente" waits for the late Home lookup, so it always lands on the plan step (no wait for a total).
    await tour.getByRole('button', { name: 'Siguiente' }).click();
    await expect(tour.getByRole('heading', { name: 'Tu plan de hoy' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tour).toBeHidden();
    await expect.poll(async () => (await (await request.get('/api/profile')).json()).tourDone).toBe(true);
  });

  test('Ctrl K with a typo opens the right theory topic and says it was corrected', { tag: ['@v21', '@high', '@e2e', '@foundation'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/');
    await app.searchInPalette('condicinales');
    await expect(page.getByText('Sin resultados para «condicinales». Mostrando resultados de «condicionales».')).toBeVisible();
    await expect(page.getByRole('option', { name: /Conditionals/ }).first()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect.poll(() => app.hash()).toBe('/theory/grammar-conditionals');
  });
});
