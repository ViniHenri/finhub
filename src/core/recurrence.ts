import type { ISODate, RecurrenceFreq } from './types';
import { addDays, addMonths } from './dates';

// Espelho em TS de `app_materialize_recurrences` para pré-visualização na UI.

export function nextOccurrence(current: ISODate, frequency: RecurrenceFreq, intervalCount: number): ISODate {
  switch (frequency) {
    case 'daily':
      return addDays(current, intervalCount);
    case 'weekly':
      return addDays(current, intervalCount * 7);
    case 'monthly':
      return addMonths(current, intervalCount);
    case 'yearly':
      return addMonths(current, intervalCount * 12);
  }
}

/** Próximas N ocorrências a partir de (e incluindo) `from`. */
export function upcomingOccurrences(
  from: ISODate,
  frequency: RecurrenceFreq,
  intervalCount: number,
  count: number,
  endDate: ISODate | null = null,
): ISODate[] {
  const out: ISODate[] = [];
  let cursor = from;
  while (out.length < count && (endDate === null || cursor <= endDate)) {
    out.push(cursor);
    cursor = nextOccurrence(cursor, frequency, intervalCount);
  }
  return out;
}

export const FREQUENCY_LABELS: Record<RecurrenceFreq, string> = {
  daily: 'Diária',
  weekly: 'Semanal',
  monthly: 'Mensal',
  yearly: 'Anual',
};
