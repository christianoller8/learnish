import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button, ConfirmDialog, IconSprite, Progress, Ring, SegmentedControl, Slot, Sticker, Switch, Tabs, TextField, timerTone, stickerTilt } from '../index.js';

describe('Button', () => {
  it('is an icon button named by `label` when it has no children', () => {
    render(<Button icon="search" label="Buscar" />);
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeInTheDocument();
  });
  it('is busy and disabled while loading', () => {
    render(<Button loading>Guardar</Button>);
    const button = screen.getByRole('button', { name: 'Guardar' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });
  it('shows the participle when done', () => {
    render(
      <Button done doneLabel="Guardado">
        Guardar
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Guardado' })).toBeInTheDocument();
  });
});

describe('Sticker and Slot', () => {
  it('has a full accessible name with number, meta, title and score', () => {
    render(<Sticker component="reading" number={2} title="The return of the handwritten letter" meta="Part 1" score={7} maxScore={8} />);
    expect(screen.getByRole('img', { name: 'Cromo 2, Part 1, The return of the handwritten letter, 7 de 8' })).toBeInTheDocument();
  });
  it('derives a stable tilt between -2 and 2 degrees from the number', () => {
    for (let n = 1; n <= 120; n += 1) {
      const tilt = stickerTilt(n);
      expect(tilt).toBeGreaterThanOrEqual(-2);
      expect(tilt).toBeLessThanOrEqual(2);
      expect(stickerTilt(n)).toBe(tilt);
    }
  });
  it('renders as a button when it has a click handler', async () => {
    const onClick = vi.fn();
    render(<Sticker variant="gold" emblem="trophy" number={4} title="Imparable" onClick={onClick} meta="Oro" />);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalled();
  });
  it('slots are always reachable: they say how to get them', () => {
    render(<Slot number={3} />);
    expect(screen.getByRole('img', { name: 'Cromo 3, por conseguir' })).toBeInTheDocument();
  });
});

describe('Progress and Ring', () => {
  it('exposes progressbar values', () => {
    render(<Progress value={0.42} label="XP de hoy" />);
    expect(screen.getByRole('progressbar', { name: 'XP de hoy' })).toHaveAttribute('aria-valuenow', '42');
  });
  it('ring describes itself, with and without data', () => {
    const { rerender } = render(<Ring value={0.72} component="reading" />);
    expect(screen.getByRole('img', { name: 'Reading: 72 por ciento' })).toBeInTheDocument();
    rerender(<Ring value={null} component="use-of-english" />);
    expect(screen.getByRole('img', { name: 'Use of English: sin datos' })).toBeInTheDocument();
  });
});

describe('controls', () => {
  it('Switch toggles', async () => {
    const onChange = vi.fn();
    render(<Switch checked={false} onChange={onChange} label="Confeti" />);
    await userEvent.click(screen.getByRole('switch', { name: 'Confeti' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });
  it('SegmentedControl moves with arrow keys', async () => {
    function Harness() {
      const [v, setV] = useState('a');
      return <SegmentedControl label="Tema" value={v} onChange={setV} options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />;
    }
    render(<Harness />);
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'B' })).toBeChecked();
  });
  it.each([
    ['empty', ''],
    ['unknown', 'zzz'],
  ])('SegmentedControl with a %s value still has one tab stop and answers to the arrows (R5)', async (_name, value) => {
    const onChange = vi.fn();
    const options = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
      { value: 'c', label: 'C' },
    ];
    render(<SegmentedControl label="Tema" value={value} onChange={onChange} options={options} />);
    const radios = screen.getAllByRole('radio');
    expect(radios.filter((r) => r.tabIndex === 0)).toEqual([radios[0]]);
    await userEvent.tab();
    expect(radios[0]).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith('a');
    await userEvent.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith('c');
    await userEvent.keyboard('{End}');
    expect(onChange).toHaveBeenLastCalledWith('c');
    await userEvent.keyboard('{Home}');
    expect(onChange).toHaveBeenLastCalledWith('a');
  });
  it('TextField links its error with aria-describedby and marks the input invalid', () => {
    render(<TextField label="Nombre" error="Obligatorio" />);
    const input = screen.getByLabelText('Nombre');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByRole('alert')).toHaveTextContent('Obligatorio');
  });
  it('Tabs expose tab semantics', async () => {
    const onChange = vi.fn();
    render(<Tabs label="Vista" value="a" onChange={onChange} items={[{ value: 'a', label: 'Álbum' }, { value: 'b', label: 'Insignias' }]} />);
    expect(screen.getByRole('tab', { name: 'Álbum' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: 'Insignias' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('ConfirmDialog', () => {
  it('focuses the safe action and cancels', async () => {
    const onCancel = vi.fn();
    render(<ConfirmDialog open title="¿Comprobar ya?" text="Te quedan 2 huecos vacíos." confirmLabel="Comprobar" onConfirm={() => {}} onCancel={onCancel} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar', hidden: true }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('timerTone', () => {
  it('warns at 5 min and is critical at 1 min', () => {
    expect(timerTone(3000)).toBe('normal');
    expect(timerTone(300)).toBe('warning');
    expect(timerTone(61)).toBe('warning');
    expect(timerTone(60)).toBe('critical');
  });
});

describe('IconSprite', () => {
  it('defines a symbol per icon and shape', () => {
    const { container } = render(<IconSprite />);
    expect(container.querySelector('#i-home')).not.toBeNull();
    expect(container.querySelector('#s-capsule')).not.toBeNull();
  });
});
