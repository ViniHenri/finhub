import { monthRange, monthStart, todayISO } from '@/core/dates';
import type { ISODate } from '@/core/types';

/** Resolve o mês global (?m=YYYY-MM) usado por todas as telas. */
export function resolveMonth(m: string | string[] | undefined): ISODate {
  if (typeof m === 'string' && /^\d{4}-\d{2}$/.test(m)) {
    return `${m}-01`;
  }
  return monthStart(todayISO());
}

export function monthParam(month: ISODate): string {
  return month.slice(0, 7);
}

export { monthRange };
