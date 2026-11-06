/* global window -- used inside page.evaluate, which runs in the browser */
import { expect } from '@playwright/test';

/**
 * Small page object shared by the foundation spec (and reusable by the other E2E specs).
 * Selectors use roles and labels, never CSS classes.
 */
export class AppPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
    this.nav = page.getByRole('navigation', { name: 'Principal' }).first();
    this.main = page.locator('main#main-content');
    this.searchButton = page.getByRole('button', { name: 'Buscar en Learnish' });
    this.palette = page.getByRole('dialog', { name: 'Buscar en Learnish' });
    this.paletteInput = page.getByRole('combobox', { name: /Buscar teoría/ });
  }

  /** Opens a hash route and waits for the shell to be interactive. */
  async goto(route = '/') {
    await this.page.goto(`/#${route}`);
    await expect(this.main).toBeVisible();
  }

  railLink(name) {
    return this.nav.getByRole('link', { name });
  }

  async openPalette() {
    await this.page.keyboard.press('Control+k');
    await expect(this.paletteInput).toBeFocused();
  }

  async searchInPalette(text) {
    await this.openPalette();
    await this.paletteInput.fill(text);
  }

  /** Current hash route, without the `#`. */
  hash() {
    return this.page.evaluate(() => window.location.hash.replace(/^#/, ''));
  }
}
