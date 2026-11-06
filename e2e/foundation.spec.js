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
