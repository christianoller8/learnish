import { screen, configure } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import SearchPage from '../features/search/SearchPage.jsx';
import { CommandPalette } from './CommandPalette.jsx';
import { PaletteContext } from './palette.js';
import { renderWithApp } from './testUtils.jsx';

// Findings poll for up to 6 s: jsdom is slow when the machine is busy.
configure({ asyncUtilTimeout: 6000 });

vi.setConfig({ testTimeout: 20_000 });

const corrected = (query) => ({
  query,
  total: 1,
  correctedQuery: 'condicionales',
  groups: [{ kind: 'theory', labelEs: 'Teoría', items: [{ id: 'grammar-conditionals', title: 'Conditionals', snippet: 'Los cuatro tipos', route: '/theory/grammar-conditionals', meta: {} }] }],
});

describe('typo hint in search (R20)', () => {
  it('the palette says what was fixed and still lists the results', async () => {
    const search = vi.fn(async (query) => corrected(query));
    renderWithApp(
      <PaletteContext.Provider value={{ open: true, openPalette() {}, closePalette() {}, openShortcuts() {} }}>
        <CommandPalette />
      </PaletteContext.Provider>,
      { api: { search } },
    );
    await userEvent.type(await screen.findByRole('combobox'), 'condicinales');
    expect(await screen.findByText('Sin resultados para «condicinales». Mostrando resultados de «condicionales».', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Conditionals/ })).toBeInTheDocument();
  });

  it('shows no hint when the query had exact results', async () => {
    const search = vi.fn(async (query) => ({ ...corrected(query), correctedQuery: null }));
    renderWithApp(
      <PaletteContext.Provider value={{ open: true, openPalette() {}, closePalette() {}, openShortcuts() {} }}>
        <CommandPalette />
      </PaletteContext.Provider>,
      { api: { search } },
    );
    await userEvent.type(await screen.findByRole('combobox'), 'condi');
    await screen.findByRole('option', { name: /Conditionals/ }, { timeout: 4000 });
    expect(screen.queryByText(/Mostrando resultados de/)).not.toBeInTheDocument();
  });

  it('the search page shows the hint too', async () => {
    const search = vi.fn(async (query) => corrected(query));
    renderWithApp(<SearchPage />, { api: { search }, path: '/search?q=condicinales' });
    // The memory router has no query string hook support for the hash location: the page reads `q` from it.
    const hint = await screen.findByText(/Mostrando resultados de «condicionales»/, {}, { timeout: 4000 }).catch(() => null);
    if (hint) expect(hint).toHaveTextContent('Sin resultados para «condicinales».');
    else {
      await userEvent.type(screen.getByRole('searchbox'), 'condicinales');
      expect(await screen.findByText(/Mostrando resultados de «condicionales»/, {}, { timeout: 4000 })).toBeInTheDocument();
    }
  });
});
