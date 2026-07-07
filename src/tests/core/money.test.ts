import { describe, expect, it } from 'vitest';
import { formatBRL, percent, splitInstallments, sumCents, toCents } from '@/core/money';

describe('toCents', () => {
  it('interpreta formato brasileiro', () => {
    expect(toCents('1.234,56')).toBe(123456);
    expect(toCents('1234,56')).toBe(123456);
    expect(toCents('0,99')).toBe(99);
    expect(toCents('R$ 1.234,56')).toBe(123456);
  });

  it('interpreta formato com ponto decimal', () => {
    expect(toCents('1234.56')).toBe(123456);
    expect(toCents('12.5')).toBe(1250);
  });

  it('trata ponto de milhar sem decimais como milhar', () => {
    expect(toCents('1.234')).toBe(123400);
    expect(toCents('12.345')).toBe(1234500);
  });

  it('inteiros e negativos', () => {
    expect(toCents('1234')).toBe(123400);
    expect(toCents('-50,25')).toBe(-5025);
  });

  it('rejeita lixo', () => {
    expect(() => toCents('abc')).toThrow();
    expect(() => toCents('')).toThrow();
    expect(() => toCents('12,345')).toThrow(); // 3 casas decimais com vírgula
  });
});

describe('formatBRL', () => {
  it('formata centavos', () => {
    expect(formatBRL(123456).replace(/\u00a0/g, ' ')).toBe('R$ 1.234,56');
    expect(formatBRL(-5025).replace(/\u00a0/g, ' ')).toBe('-R$ 50,25');
  });

  it('rejeita não-inteiros', () => {
    expect(() => formatBRL(10.5)).toThrow();
  });
});

describe('splitInstallments', () => {
  it('soma exatamente o total, resto na primeira parcela', () => {
    expect(splitInstallments(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitInstallments(100, 3)).toEqual([34, 33, 33]);
    expect(splitInstallments(1200, 12)).toEqual(Array(12).fill(100));
  });

  it('propriedade: soma == total para casos variados', () => {
    for (const total of [999, 10001, 123457, 77777]) {
      for (const n of [2, 3, 7, 12, 24]) {
        expect(sumCents(splitInstallments(total, n))).toBe(total);
      }
    }
  });

  it('valida entradas', () => {
    expect(() => splitInstallments(0, 3)).toThrow();
    expect(() => splitInstallments(100, 1)).toThrow();
  });
});

describe('percent', () => {
  it('divisão segura', () => {
    expect(percent(50, 200)).toBe(0.25);
    expect(percent(50, 0)).toBe(0);
  });
});
