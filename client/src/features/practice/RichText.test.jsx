import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RichText, parseRich } from './RichText.jsx';

describe('parseRich', () => {
  it('splits bold and italic runs', () => {
    expect(parseRich('Usa **have** con *since* siempre')).toEqual([
      { kind: 'text', text: 'Usa ' },
      { kind: 'strong', text: 'have' },
      { kind: 'text', text: ' con ' },
      { kind: 'em', text: 'since' },
      { kind: 'text', text: ' siempre' },
    ]);
  });
  it('returns plain text untouched and never throws on odd input', () => {
    expect(parseRich('sin marcas')).toEqual([{ kind: 'text', text: 'sin marcas' }]);
    expect(parseRich('2 * 3 sin cerrar')).toEqual([{ kind: 'text', text: '2 * 3 sin cerrar' }]);
    expect(parseRich(undefined)).toEqual([]);
  });
});

describe('RichText', () => {
  it('marks italics as English', () => {
    render(<RichText>{'Di *in the heat of the moment*.'}</RichText>);
    expect(screen.getByText('in the heat of the moment')).toHaveAttribute('lang', 'en');
  });
});
