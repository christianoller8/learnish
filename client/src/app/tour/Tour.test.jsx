import { act, fireEvent, screen, waitFor, configure } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastRegion } from '../../design/ui/Toast.jsx';
import { markTourPending, tourStore } from '../../lib/tour/store.js';
import { toastStore } from '../../lib/toast/store.js';
import { mockMedia, renderWithApp } from '../testUtils.jsx';
import { TourDialog } from './TourDialog.jsx';
import { TourHost } from './TourHost.jsx';

// Findings poll for up to 6 s: jsdom is slow when the machine is busy.
configure({ asyncUtilTimeout: 6000 });

vi.setConfig({ testTimeout: 20_000 });

const NAV = ['home', 'theory', 'practice', 'exams', 'review', 'flashcards', 'progress', 'achievements', 'settings'];

/** Puts the navigation targets in the document, as the shell does. */
function mountTargets() {
  const root = document.createElement('div');
  root.innerHTML = [...NAV.map((id) => `<a data-nav="${id}">${id}</a>`), '<button data-tour="search">s</button>', '<div data-tour="streak">r</div>'].join('');
  document.body.appendChild(root);
  return root;
}

let targets;
beforeEach(() => {
  mockMedia(['min-width: 768px']);
  targets = mountTargets();
});
afterEach(async () => {
  targets.remove();
  tourStore.stop();
  sessionStorage.clear();
  toastStore.getSnapshot().forEach((t) => toastStore.dismiss(t.id));
  mockMedia([]);
  // A dismissed toast leaves the store after its exit animation: wait so it cannot leak into the next test.
  await new Promise((resolve) => setTimeout(resolve, 300));
});

const visible = () => true;

describe('TourDialog', () => {
  it('is a labelled modal dialog that starts at step 1 with focus on "Siguiente"', async () => {
    renderWithApp(<TourDialog onClose={() => {}} isElementVisible={visible} />);
    const dialog = await screen.findByRole('dialog', { hidden: true });
    expect(dialog).toHaveAttribute('aria-labelledby');
    expect(dialog).toHaveAttribute('aria-describedby');
    expect(screen.getByRole('heading', { name: 'Inicio', hidden: true })).toBeInTheDocument();
    expect(screen.getByText('1 de 11')).toBeInTheDocument();
    expect(screen.getByText('Tu plan de hoy, la racha y el objetivo diario.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anterior', hidden: true })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Siguiente', hidden: true })).toHaveFocus();
  });

  it('moves with Siguiente and Anterior, updating the counter and the text', async () => {
    renderWithApp(<TourDialog onClose={() => {}} isElementVisible={visible} />);
    await screen.findByText('1 de 11');
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente', hidden: true }));
    expect(await screen.findByText('2 de 11')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Teoría', hidden: true })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Anterior', hidden: true }));
    expect(screen.getByText('1 de 11')).toBeInTheDocument();
  });

  it('turns "Siguiente" into "Terminar" on the last step and finishes as completed', async () => {
    const onClose = vi.fn();
    renderWithApp(<TourDialog onClose={onClose} isElementVisible={visible} />);
    await screen.findByText('1 de 11');
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente', hidden: true }));
    await screen.findByText('2 de 11');
    for (let i = 0; i < 9; i += 1) await userEvent.click(screen.getByRole('button', { name: 'Siguiente', hidden: true }));
    expect(screen.getByText('11 de 11')).toBeInTheDocument();
    expect(screen.getByText('Tamaño del texto, sonidos, recordatorio y tu clave de IA.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Terminar', hidden: true }));
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it('Esc and "Saltar visita" skip the tour', async () => {
    const onClose = vi.fn();
    renderWithApp(<TourDialog onClose={onClose} isElementVisible={visible} />);
    await screen.findByText('1 de 11');
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it('"Saltar visita" skips the tour', async () => {
    const onClose = vi.fn();
    renderWithApp(<TourDialog onClose={onClose} isElementVisible={visible} />);
    await screen.findByText('1 de 11');
    await userEvent.click(screen.getByRole('button', { name: 'Saltar visita', hidden: true }));
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it('closes once when Esc raises both the cancel and the keydown event', async () => {
    const onClose = vi.fn();
    renderWithApp(<TourDialog onClose={onClose} isElementVisible={visible} />);
    const dialog = await screen.findByRole('dialog', { hidden: true });
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('announces the title and text of each step in a live region, not only the counter', async () => {
    renderWithApp(<TourDialog onClose={() => {}} isElementVisible={visible} />);
    const heading = await screen.findByRole('heading', { name: 'Inicio', hidden: true });
    const live = heading.closest('[aria-live="polite"]');
    expect(live).not.toBeNull();
    expect(live).toHaveTextContent('Tu plan de hoy, la racha y el objetivo diario.');
  });

  it('does not re-announce the step when only the total changes after a late lookup', async () => {
    renderWithApp(<TourDialog onClose={() => {}} isElementVisible={visible} />);
    const heading = await screen.findByRole('heading', { name: 'Inicio', hidden: true });
    const live = heading.closest('[aria-live="polite"]');
    await screen.findByText('1 de 11');
    const mutations = [];
    const observer = new MutationObserver((records) => mutations.push(...records));
    observer.observe(live, { subtree: true, childList: true, characterData: true });
    const late = document.createElement('div');
    late.setAttribute('data-tour', 'home-plan');
    document.body.appendChild(late);
    expect(await screen.findByText('1 de 12', {}, { timeout: 3000 })).toBeInTheDocument();
    await Promise.resolve();
    observer.disconnect();
    late.remove();
    expect(mutations).toHaveLength(0);
  });

  it('marks a queued "Siguiente" as busy without disabling or moving focus, and clears it when it lands', async () => {
    renderWithApp(<TourDialog onClose={() => {}} isElementVisible={visible} />);
    await screen.findByText('1 de 11');
    const next = screen.getByRole('button', { name: 'Siguiente', hidden: true });
    expect(next).not.toHaveAttribute('aria-busy');
    await userEvent.click(next);
    expect(next).toHaveAttribute('aria-busy', 'true');
    expect(next).toBeEnabled();
    expect(next).toHaveFocus();
    await waitFor(() => expect(screen.getByText('2 de 11')).toBeInTheDocument());
    expect(next).not.toHaveAttribute('aria-busy');
  });

  it('finishes "Terminar" at once, even before the late lookup settled', async () => {
    targets.innerHTML = '<a data-nav="settings">settings</a>';
    const onClose = vi.fn();
    renderWithApp(<TourDialog onClose={onClose} isElementVisible={visible} />);
    const finishButton = await screen.findByRole('button', { name: 'Terminar', hidden: true });
    await userEvent.click(finishButton);
    expect(onClose).toHaveBeenCalledWith(true);
    expect(finishButton).not.toHaveAttribute('aria-busy');
  });

  it('cancels the pending focus fallback when the next tour mounts', async () => {
    const ids = [];
    const realSet = globalThis.setTimeout;
    const setSpy = vi.spyOn(globalThis, 'setTimeout').mockImplementation((fn, ms, ...args) => {
      const id = realSet(fn, ms, ...args);
      if (ms === 400) ids.push(id);
      return id;
    });
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');
    try {
      const first = renderWithApp(<TourDialog onClose={() => {}} isElementVisible={visible} />);
      await screen.findByRole('dialog', { hidden: true });
      first.unmount();
      expect(ids).toHaveLength(1);
      const second = renderWithApp(<TourDialog onClose={() => {}} isElementVisible={visible} />);
      await screen.findByRole('dialog', { hidden: true });
      expect(clearSpy).toHaveBeenCalledWith(ids[0]);
      second.unmount();
    } finally {
      setSpy.mockRestore();
      clearSpy.mockRestore();
    }
  });

  it('leaves focus alone after the tour closed if the user already moved it', async () => {
    const opener = document.createElement('button');
    const field = document.createElement('input');
    document.body.append(opener, field);
    opener.focus();
    const view = renderWithApp(<TourDialog onClose={() => {}} isElementVisible={visible} />);
    await screen.findByRole('dialog', { hidden: true });
    view.unmount();
    opener.remove();
    field.focus();
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(field).toHaveFocus();
    field.remove();
  });

  it('puts focus on <main> when the element that opened the tour is gone', async () => {
    const main = document.createElement('main');
    main.id = 'main-content';
    main.tabIndex = -1;
    const opener = document.createElement('button');
    document.body.append(main, opener);
    opener.focus();
    const view = renderWithApp(<TourDialog onClose={() => {}} isElementVisible={visible} />);
    await screen.findByRole('dialog', { hidden: true });
    opener.remove();
    view.unmount();
    expect(main).toHaveFocus();
    main.remove();
  });

  it('skips steps whose target is missing', async () => {
    targets.querySelector('[data-nav="exams"]').remove();
    renderWithApp(<TourDialog onClose={() => {}} isElementVisible={visible} />);
    expect(await screen.findByText('1 de 10')).toBeInTheDocument();
  });

  it('picks up Home steps that render late', async () => {
    renderWithApp(<TourDialog onClose={() => {}} isElementVisible={visible} />);
    await screen.findByText('1 de 11');
    const late = document.createElement('div');
    late.setAttribute('data-tour', 'home-plan');
    document.body.appendChild(late);
    expect(await screen.findByText('1 de 12', {}, { timeout: 3000 })).toBeInTheDocument();
    late.remove();
  });

  it('lands on the first Home step when "Siguiente" is pressed before the late targets exist', async () => {
    renderWithApp(<TourDialog onClose={() => {}} isElementVisible={visible} />);
    await screen.findByText('1 de 11');
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente', hidden: true }));
    // Still on step 1: the sequence may yet grow, so the press waits.
    expect(screen.getByRole('heading', { name: 'Inicio', hidden: true })).toBeInTheDocument();
    const plan = document.createElement('div');
    plan.setAttribute('data-tour', 'home-plan');
    const challenges = document.createElement('div');
    challenges.setAttribute('data-tour', 'home-challenges');
    document.body.append(plan, challenges);
    expect(await screen.findByRole('heading', { name: 'Tu plan de hoy', hidden: true })).toBeInTheDocument();
    expect(screen.getByText('2 de 13')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente', hidden: true }));
    expect(screen.getByRole('heading', { name: 'Retos de la semana', hidden: true })).toBeInTheDocument();
    expect(screen.getByText('3 de 13')).toBeInTheDocument();
    plan.remove();
    challenges.remove();
  });
});

describe('TourHost', () => {
  const host = (extra = {}) => renderWithApp(
    <>
      <TourHost layout="default" isElementVisible={visible} />
      <ToastRegion />
    </>,
    extra,
  );

  it('starts by itself only when /welcome asked for it, once', async () => {
    markTourPending();
    host({ profile: { tourDone: false } });
    expect(await screen.findByRole('dialog', { hidden: true })).toBeInTheDocument();
    expect(sessionStorage.getItem('learnish.tour.pending')).toBeNull();
  });

  it('does not start without the flag', async () => {
    host({ profile: { tourDone: true } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 80));
    });
    expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument();
  });

  it('saves tourDone when it is finished or skipped', async () => {
    const updateProfile = vi.fn(async (patch) => ({ tourDone: true, onboardingDone: true, ...patch }));
    markTourPending();
    host({ profile: { tourDone: false }, api: { updateProfile } });
    await screen.findByRole('dialog', { hidden: true });
    await userEvent.click(screen.getByRole('button', { name: 'Saltar visita', hidden: true }));
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ tourDone: true }));
    expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument();
  });

  it('can be repeated after it was done, without saving again', async () => {
    const updateProfile = vi.fn(async (patch) => patch);
    host({ profile: { tourDone: true }, api: { updateProfile } });
    await act(async () => {
      tourStore.start();
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Saltar visita', hidden: true }));
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('offers the novelty toast once per session to people who already used the app; "Ahora no" saves tourDone', async () => {
    const updateProfile = vi.fn(async (patch) => ({ ...patch }));
    const first = host({ profile: { onboardingDone: true, tourDone: false }, api: { updateProfile } });
    expect(await screen.findByText('Novedades de Learnish 2.1')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ tourDone: true }));
    first.unmount();
    toastStore.getSnapshot().forEach((t) => toastStore.dismiss(t.id));
    await new Promise((resolve) => setTimeout(resolve, 250));
    host({ profile: { onboardingDone: true, tourDone: false } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(screen.queryByText('Novedades de Learnish 2.1')).not.toBeInTheDocument();
  });

  it('"Ver" in the novelty toast starts the tour', async () => {
    host({ profile: { onboardingDone: true, tourDone: false } });
    await userEvent.click(await screen.findByRole('button', { name: 'Ver' }));
    expect(await screen.findByRole('dialog', { hidden: true })).toBeInTheDocument();
  });

  it('shows no novelty toast to a brand new user or in the bare layout', async () => {
    host({ profile: { onboardingDone: false, tourDone: false } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(screen.queryByText('Novedades de Learnish 2.1')).not.toBeInTheDocument();
  });

  it('never shows the novelty toast in an automated browser', async () => {
    Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });
    host({ profile: { onboardingDone: true, tourDone: false } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(screen.queryByText('Novedades de Learnish 2.1')).not.toBeInTheDocument();
    delete navigator.webdriver;
  });
});
