import { describe, expect, it } from 'vitest';
import { examRelevanceLabel, filterTopics, groupTopics, parseRich, plainRich } from './richText.js';

describe('parseRich', () => {
  it('returns plain text as one token', () => {
    expect(parseRich('hola mundo')).toEqual([{ type: 'text', value: 'hola mundo' }]);
  });
  it('parses bold and italic', () => {
    expect(parseRich('Usa **if** y *would* aquí')).toEqual([
      { type: 'text', value: 'Usa ' },
      { type: 'strong', value: 'if' },
      { type: 'text', value: ' y ' },
      { type: 'em', value: 'would' },
      { type: 'text', value: ' aquí' },
    ]);
  });
  it('leaves unbalanced markers as text and never produces HTML', () => {
    expect(parseRich('a ** b')).toEqual([{ type: 'text', value: 'a ** b' }]);
    expect(parseRich('<b>x</b>')).toEqual([{ type: 'text', value: '<b>x</b>' }]);
  });
  it('handles empty and non-string input', () => {
    expect(parseRich('')).toEqual([]);
    expect(parseRich(null)).toEqual([]);
  });
  it('parses adjacent markers', () => {
    expect(parseRich('**a***b*')).toEqual([
      { type: 'strong', value: 'a' },
      { type: 'em', value: 'b' },
    ]);
  });
});

describe('examRelevanceLabel', () => {
  it('writes short labels for task types', () => {
    expect(examRelevanceLabel('rue.p4')).toBe('Part 4');
    expect(examRelevanceLabel('listening.p2')).toBe('Listening, Part 2');
    expect(examRelevanceLabel('writing.p1')).toBe('Writing, Part 1');
    expect(examRelevanceLabel('drill')).toBe('Mini-test');
  });
});

const topics = [
  { id: 'grammar-conditionals', kind: 'grammar', titleEs: 'Condicionales', title: 'Conditionals', summaryEs: 'Cuatro tipos.', tags: ['conditionals'] },
  { id: 'grammar-passive', kind: 'grammar', titleEs: 'Pasiva', title: 'Passive', summaryEs: 'Voz pasiva.', tags: ['passive'] },
  { id: 'guide-writing', kind: 'guide', titleEs: 'Guía de Writing', title: 'Writing paper guide', summaryEs: 'Qué se pide.', tags: ['writing'] },
];

describe('groupTopics', () => {
  it('splits guides and grammar keeping the order', () => {
    const g = groupTopics(topics);
    expect(g.guides.map((t) => t.id)).toEqual(['guide-writing']);
    expect(g.grammar.map((t) => t.id)).toEqual(['grammar-conditionals', 'grammar-passive']);
  });
});

describe('filterTopics', () => {
  it('matches title, Spanish title, summary and tags ignoring case and accents', () => {
    expect(filterTopics(topics, 'PASIVA').map((t) => t.id)).toEqual(['grammar-passive']);
    expect(filterTopics(topics, 'conditional').map((t) => t.id)).toEqual(['grammar-conditionals']);
    expect(filterTopics(topics, 'guia').map((t) => t.id)).toEqual(['guide-writing']);
    expect(filterTopics(topics, 'qué se').map((t) => t.id)).toEqual(['guide-writing']);
  });
  it('returns everything for an empty query', () => {
    expect(filterTopics(topics, '  ')).toHaveLength(3);
  });
});

describe('plainRich', () => {
  it('drops the bold and italic marks and keeps the words', () => {
    expect(plainRich('If it *rains*, we **stay** in.')).toBe('If it rains, we stay in.');
    expect(plainRich(undefined)).toBe('');
  });
});
