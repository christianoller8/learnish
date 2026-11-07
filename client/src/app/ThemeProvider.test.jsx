import { render, screen, configure } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeProvider, useReducedMotion, useTheme } from './ThemeProvider.jsx';
import { mockMedia, renderWithApp } from './testUtils.jsx';

// Findings poll for up to 6 s: jsdom is slow when the machine is busy.
configure({ asyncUtilTimeout: 6000 });

function Probe() {
  const reduced = useReducedMotion();
  return <p>{reduced ? 'reducido' : 'completo'}</p>;
}

afterEach(() => mockMedia([]));

describe('useReducedMotion outside the provider (R5)', () => {
  it('renders without throwing and answers from html.rm', () => {
    document.documentElement.classList.add('rm');
    render(<Probe />);
    expect(screen.getByText('reducido')).toBeInTheDocument();
  });

  it('answers full motion when nothing asks for less', () => {
    render(<Probe />);
    expect(screen.getByText('completo')).toBeInTheDocument();
  });

  it('follows the system preference', () => {
    mockMedia(['prefers-reduced-motion']);
    render(<Probe />);
    expect(screen.getByText('reducido')).toBeInTheDocument();
  });

  it('useTheme still throws outside the provider', () => {
    function Bad() {
      useTheme();
      return null;
    }
    const spy = console.error;
    console.error = () => {};
    expect(() => render(<Bad />)).toThrow(/ThemeProvider/);
    console.error = spy;
  });

  it('uses the profile preference inside the provider', async () => {
    renderWithApp(<Probe />, { profile: { motion: 'reduce' } });
    expect(await screen.findByText('reducido')).toBeInTheDocument();
  });
});

describe('ThemeProvider exports', () => {
  it('exports the provider', () => {
    expect(typeof ThemeProvider).toBe('function');
  });
});
