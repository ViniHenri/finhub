import type { ISODate } from './types';
import { addMonths, monthStart, parseISO } from './dates';

// Espelho em TS da regra de fatura da RPC `get_or_create_invoice` (0002_functions.sql).
// A fonte de verdade transacional é o SQL; este módulo existe para UI e testes.
// Regra: compra até o dia de fechamento (inclusive) entra na fatura do mês;
// depois do fechamento, entra na fatura do mês seguinte.

export interface InvoiceCycle {
  referenceMonth: ISODate; // dia 1
  closingDate: ISODate;
  dueDate: ISODate;
}

export function resolveReferenceMonth(purchaseDate: ISODate, closingDay: number): ISODate {
  const { day } = parseISO(purchaseDate);
  const base = monthStart(purchaseDate);
  return day <= closingDay ? base : addMonths(base, 1);
}

export function invoiceCycle(referenceMonth: ISODate, closingDay: number, dueDay: number): InvoiceCycle {
  const ref = monthStart(referenceMonth);
  const prefix = ref.slice(0, 7);
  const closingDate: ISODate = `${prefix}-${String(closingDay).padStart(2, '0')}`;
  const dueDate: ISODate =
    dueDay > closingDay
      ? `${prefix}-${String(dueDay).padStart(2, '0')}`
      : `${addMonths(ref, 1).slice(0, 7)}-${String(dueDay).padStart(2, '0')}`;
  return { referenceMonth: ref, closingDate, dueDate };
}

export function cycleForPurchase(purchaseDate: ISODate, closingDay: number, dueDay: number): InvoiceCycle {
  return invoiceCycle(resolveReferenceMonth(purchaseDate, closingDay), closingDay, dueDay);
}

/** Status derivado para exibição quando a fatura ainda não existe no banco. */
export function derivedStatus(cycle: InvoiceCycle, today: ISODate): 'open' | 'closed' {
  return cycle.closingDate < today ? 'closed' : 'open';
}
