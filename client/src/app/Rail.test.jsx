import { screen, configure } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Rail } from './Rail.jsx';
import { AppShell } from './AppShell.jsx';
import { mockMedia, renderWithApp } from './testUtils.jsx';

// Findings poll for up to 6 s: jsdom is slow when the machine is busy.
configure({ asyncUtilTimeout: 6000 });

afterEach(() => {
  document.documentElement.removeAttribute('data-rail');
  mockMedia([]);
});

function Harness() {
  const [collapsed, setCollapsed] = useState(false);
  return <Rail collapsed={collapsed} onToggleCollapse={() => setCollapsed((c) => !c)} />;
}

describe('Rail collapse button', () => {
  it('is visible from 1280 px, labelled and wired with aria-expanded and aria-controls', async () => {
    mockMedia(['min-width: 1280px']);
    renderWithApp(<Harness />);
    const button = screen.getByRole('button', { name: 'Contraer menú' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute('aria-controls', 'rail-nav');
    expect(document.getElementById('rail-nav')).toBe(screen.getByRole('navigation', { name: 'Principal' }));
    await userEvent.click(button);
    expect(screen.getByRole('button', { name: 'Expandir menú' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('is absent below 1280 px', () => {
    mockMedia([]);
    renderWithApp(<Harness />);
    expect(screen.queryByRole('button', { name: /menú/ })).not.toBeInTheDocument();
  });

  it('is absent in the forced compact layout', () => {
    mockMedia(['min-width: 1280px']);
    renderWithApp(<Rail compact collapsed={false} onToggleCollapse={() => {}} />);
    expect(screen.queryByRole('button', { name: /menú/ })).not.toBeInTheDocument();
  });

  it('keeps the same button element when folding, so focus is not lost', async () => {
    mockMedia(['min-width: 1280px']);
    renderWithApp(<Harness />);
    const button = screen.getByRole('button', { name: 'Contraer menú' });
    await userEvent.click(button);
    expect(screen.getByRole('button', { name: 'Expandir menú' })).toBe(button);
    expect(button).toHaveFocus();
  });

  it('shows the item name in a tooltip when folded', async () => {
    mockMedia(['min-width: 1280px']);
    renderWithApp(<Rail collapsed onToggleCollapse={() => {}} />);
    await userEvent.hover(screen.getByRole('link', { name: 'Inicio' }));
    expect(await screen.findByRole('tooltip', {}, { timeout: 1500 })).toHaveTextContent('Inicio');
  });
});

describe('AppShell rail shortcut', () => {
  const shell = () => (
    <AppShell layout="default" title="Inicio">
      <p>contenido</p>
    </AppShell>
  );

  it('[ folds and unfolds the rail and remembers it', async () => {
    mockMedia(['min-width: 1280px']);
    renderWithApp(shell());
    expect(screen.getByRole('button', { name: 'Contraer menú' })).toBeInTheDocument();
    await userEvent.keyboard('[[');
    expect(screen.getByRole('button', { name: 'Expandir menú' })).toBeInTheDocument();
    expect(localStorage.getItem('learnish.rail')).toBe('collapsed');
    expect(document.documentElement.getAttribute('data-rail')).toBe('collapsed');
    await userEvent.keyboard('[[');
    expect(screen.getByRole('button', { name: 'Contraer menú' })).toBeInTheDocument();
    expect(localStorage.getItem('learnish.rail')).toBe('expanded');
  });

  it('starts folded when it was saved', () => {
    localStorage.setItem('learnish.rail', 'collapsed');
    mockMedia(['min-width: 1280px']);
    renderWithApp(shell());
    expect(screen.getByRole('button', { name: 'Expandir menú' })).toBeInTheDocument();
  });

  it('does nothing below 1280 px', async () => {
    mockMedia([]);
    renderWithApp(shell());
    await userEvent.keyboard('[[');
    expect(localStorage.getItem('learnish.rail')).toBeNull();
  });

  it('does not fold while typing in a field', async () => {
    mockMedia(['min-width: 1280px']);
    renderWithApp(
      <AppShell layout="default" title="Inicio">
        <input aria-label="campo" />
      </AppShell>,
    );
    await userEvent.type(screen.getByLabelText('campo'), '[[');
    expect(screen.getByRole('button', { name: 'Contraer menú' })).toBeInTheDocument();
  });

  it('the button runs the change inside a view transition when the API exists', async () => {
    mockMedia(['min-width: 1280px']);
    document.startViewTransition = vi.fn((callback) => {
      callback();
      return { finished: Promise.resolve() };
    });
    renderWithApp(shell());
    await userEvent.click(screen.getByRole('button', { name: 'Contraer menú' }));
    expect(document.startViewTransition).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Expandir menú' })).toBeInTheDocument();
    // The keyboard never animates.
    await userEvent.keyboard('[[');
    expect(document.startViewTransition).toHaveBeenCalledTimes(1);
    delete document.startViewTransition;
  });
});
