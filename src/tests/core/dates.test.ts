import { describe, expect, it } from 'vitest';
import { addDays, addMonths, diffDays, lastMonths, monthRange, monthStart } from '@/core/dates';

describe('addMonths', () => {
  it('soma simples', () => {
    expect(addMonths('2026-01-15', 1)).toBe('2026-02-15');
    expect(addMonths('2026-11-10', 3)).toBe('2027-02-10');
  });

  it('clampa fim de mês', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29'); // bissexto
    expect(addMonths('2026-03-31', 1)).toBe('2026-04-30');
  });

  it('meses negativos', () => {
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
  });
});

describe('addDays / diffDays', () => {
  it('atravessa meses e anos', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('diff coerente', () => {
    expect(diffDays('2026-07-01', '2026-07-06')).toBe(5);
    expect(diffDays('2026-07-06', '2026-07-01')).toBe(-5);
  });
});

describe('monthRange / monthStart / lastMonths', () => {
  it('intervalo do mês', () => {
    expect(monthRange('2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthRange('2024-02-10')).toEqual({ from: '2024-02-01', to: '2024-02-29' });
  });

  it('monthStart', () => {
    expect(monthStart('2026-07-06')).toBe('2026-07-01');
  });

  it('lastMonths em ordem cronológica', () => {
    expect(lastMonths('2026-02-01', 3)).toEqual(['2025-12-01', '2026-01-01', '2026-02-01']);
  });
});
