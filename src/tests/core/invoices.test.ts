import { describe, expect, it } from 'vitest';
import { cycleForPurchase, invoiceCycle, resolveReferenceMonth } from '@/core/invoices';

// Cartão exemplo: fecha dia 28, vence dia 7 do mês seguinte
const CLOSING = 28;
const DUE = 7;

describe('resolveReferenceMonth', () => {
  it('compra até o fechamento (inclusive) entra na fatura do mês', () => {
    expect(resolveReferenceMonth('2026-07-10', CLOSING)).toBe('2026-07-01');
    expect(resolveReferenceMonth('2026-07-28', CLOSING)).toBe('2026-07-01');
  });

  it('compra após o fechamento vai para o mês seguinte', () => {
    expect(resolveReferenceMonth('2026-07-29', CLOSING)).toBe('2026-08-01');
    expect(resolveReferenceMonth('2026-12-31', CLOSING)).toBe('2027-01-01');
  });
});

describe('invoiceCycle', () => {
  it('vencimento no mês seguinte quando due_day <= closing_day', () => {
    expect(invoiceCycle('2026-07-01', CLOSING, DUE)).toEqual({
      referenceMonth: '2026-07-01',
      closingDate: '2026-07-28',
      dueDate: '2026-08-07',
    });
  });

  it('vencimento no mesmo mês quando due_day > closing_day', () => {
    expect(invoiceCycle('2026-07-01', 10, 17)).toEqual({
      referenceMonth: '2026-07-01',
      closingDate: '2026-07-10',
      dueDate: '2026-07-17',
    });
  });

  it('virada de ano', () => {
    expect(invoiceCycle('2026-12-01', CLOSING, DUE).dueDate).toBe('2027-01-07');
  });
});

describe('cycleForPurchase (integração das duas regras)', () => {
  it('compra 29/07 → fatura de agosto, vence 07/09', () => {
    expect(cycleForPurchase('2026-07-29', CLOSING, DUE)).toEqual({
      referenceMonth: '2026-08-01',
      closingDate: '2026-08-28',
      dueDate: '2026-09-07',
    });
  });
});
