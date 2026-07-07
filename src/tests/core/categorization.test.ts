import { describe, expect, it } from 'vitest';
import { deriveMatcher, matchRule, normalizeDescription } from '@/core/categorization';
import { importHash } from '@/core/import-hash';
import { upcomingOccurrences } from '@/core/recurrence';

describe('normalizeDescription', () => {
  it('minúsculas, sem acento, espaços colapsados', () => {
    expect(normalizeDescription('  IFOOD *Restaurante São João  ')).toBe('ifood *restaurante sao joao');
    expect(normalizeDescription('PADARIA-DO-ZÉ 123')).toBe('padaria do ze 123');
  });
});

describe('matchRule', () => {
  const rules = [
    { id: '1', matcher: 'ifood', categoryId: 'alimentacao', priority: 100 },
    { id: '2', matcher: 'uber', categoryId: 'transporte', priority: 100 },
    { id: '3', matcher: 'posto shell', categoryId: 'combustivel', priority: 50 },
  ];

  it('match por substring da descrição normalizada', () => {
    expect(matchRule('IFOOD *RESTAURANTE', rules)?.categoryId).toBe('alimentacao');
    expect(matchRule('Uber Trip 8391', rules)?.categoryId).toBe('transporte');
  });

  it('respeita prioridade (menor primeiro)', () => {
    const ambiguous = [
      { id: 'a', matcher: 'mercado', categoryId: 'cat-generica', priority: 100 },
      { id: 'b', matcher: 'mercado livre', categoryId: 'cat-compras', priority: 100 },
      { id: 'c', matcher: 'mercado livre', categoryId: 'cat-prioritaria', priority: 10 },
    ];
    expect(matchRule('MERCADO LIVRE*BR', ambiguous)?.categoryId).toBe('cat-prioritaria');
  });

  it('sem match retorna null', () => {
    expect(matchRule('Farmácia Droga Raia', rules)).toBeNull();
  });
});

describe('deriveMatcher', () => {
  it('remove números e asteriscos', () => {
    expect(deriveMatcher('UBER *TRIP 8391')).toBe('uber trip');
    expect(deriveMatcher('NETFLIX.COM 06/12')).toBe('netflix com');
  });
});

describe('importHash', () => {
  it('determinístico e sensível a cada campo', () => {
    const base = importHash('2026-07-01', 5000, 'IFOOD *X', 'acc-1');
    expect(importHash('2026-07-01', 5000, 'ifood  *x', 'acc-1')).toBe(base); // normaliza descrição
    expect(importHash('2026-07-02', 5000, 'IFOOD *X', 'acc-1')).not.toBe(base);
    expect(importHash('2026-07-01', 5001, 'IFOOD *X', 'acc-1')).not.toBe(base);
    expect(importHash('2026-07-01', 5000, 'IFOOD *X', 'acc-2')).not.toBe(base);
  });
});

describe('upcomingOccurrences', () => {
  it('mensal com clamp de fim de mês', () => {
    expect(upcomingOccurrences('2026-01-31', 'monthly', 1, 3)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-28',
    ]);
  });

  it('respeita end_date', () => {
    expect(upcomingOccurrences('2026-01-01', 'weekly', 2, 10, '2026-01-31')).toEqual([
      '2026-01-01',
      '2026-01-15',
      '2026-01-29',
    ]);
  });
});
