import type { ISODate } from './types';

// Datas de competência são strings 'YYYY-MM-DD' comparáveis lexicograficamente.
// Nunca converter para Date com timezone para aritmética de competência.

export function toISODate(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISO(): ISODate {
  return toISODate(new Date());
}

export function parseISO(date: ISODate): { year: number; month: number; day: number } {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) throw new Error(`Data inválida: ${date}`);
  return { year: y, month: m, day: d };
}

/** Primeiro dia do mês da data. */
export function monthStart(date: ISODate): ISODate {
  return `${date.slice(0, 7)}-01`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** Soma meses preservando "fim de mês" quando o dia não existe (31/01 + 1m = 28/02). */
export function addMonths(date: ISODate, months: number): ISODate {
  const { year, month, day } = parseISO(date);
  const total = year * 12 + (month - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const nd = Math.min(day, daysInMonth(ny, nm));
  return `${ny}-${String(nm).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
}

export function addDays(date: ISODate, days: number): ISODate {
  const { year, month, day } = parseISO(date);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return d.toISOString().slice(0, 10);
}

export function diffDays(from: ISODate, to: ISODate): number {
  const a = parseISO(from);
  const b = parseISO(to);
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / 86_400_000);
}

/** '2026-07-01' → 'julho de 2026' */
export function formatMonthLabel(month: ISODate): string {
  const { year, month: m } = parseISO(month);
  return new Date(year, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

/** 'jul/26' para eixos de gráfico. */
export function formatMonthShort(month: ISODate): string {
  const { year, month: m } = parseISO(month);
  return new Date(year, m - 1, 1)
    .toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' })
    .replace('. de ', '/');
}

export function formatDateBR(date: ISODate): string {
  const { year, month, day } = parseISO(date);
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}

/** Intervalo [início, fim] do mês de referência. */
export function monthRange(month: ISODate): { from: ISODate; to: ISODate } {
  const { year, month: m } = parseISO(monthStart(month));
  const last = daysInMonth(year, m);
  return { from: monthStart(month), to: `${month.slice(0, 7)}-${String(last).padStart(2, '0')}` };
}

/** Últimos N meses terminando no mês dado (inclusive), como dia 1 de cada. */
export function lastMonths(endMonth: ISODate, count: number): ISODate[] {
  const start = monthStart(endMonth);
  return Array.from({ length: count }, (_, i) => addMonths(start, i - (count - 1)));
}
