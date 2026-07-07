import type { Cents, ISODate } from '../types';
import { toCents } from '../money';

export interface ParsedStatementRow {
  date: ISODate;
  description: string;
  amountCents: Cents; // sempre positivo
  type: 'income' | 'expense';
}

export interface ParseError {
  line: number;
  message: string;
}

export interface ParseResult {
  rows: ParsedStatementRow[];
  errors: ParseError[];
}

/** Split de linha CSV com suporte a aspas ("a,b",c). */
export function splitCsvLine(line: string, separator: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === separator && !inQuotes) {
      out.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out.map((c) => c.trim());
}

function detectSeparator(header: string): string {
  const counts: Array<[string, number]> = [
    [';', (header.match(/;/g) ?? []).length],
    [',', (header.match(/,/g) ?? []).length],
    ['\t', (header.match(/\t/g) ?? []).length],
  ];
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ';';
}

const DATE_PATTERNS: Array<{ re: RegExp; toISO: (m: RegExpMatchArray) => ISODate }> = [
  { re: /^(\d{4})-(\d{2})-(\d{2})/, toISO: (m) => `${m[1]}-${m[2]}-${m[3]}` },
  { re: /^(\d{2})\/(\d{2})\/(\d{4})/, toISO: (m) => `${m[3]}-${m[2]}-${m[1]}` },
  { re: /^(\d{2})-(\d{2})-(\d{4})/, toISO: (m) => `${m[3]}-${m[2]}-${m[1]}` },
  { re: /^(\d{2})\/(\d{2})\/(\d{2})$/, toISO: (m) => `20${m[3]}-${m[2]}-${m[1]}` },
];

export function parseStatementDate(raw: string): ISODate | null {
  const value = raw.trim();
  for (const { re, toISO } of DATE_PATTERNS) {
    const m = value.match(re);
    if (m) return toISO(m);
  }
  return null;
}

function findColumn(header: string[], candidates: string[]): number {
  const normalized = header.map((h) => h.toLowerCase().normalize('NFD').replace(new RegExp('[\\u0300-\\u036f]', 'g'), ''));
  for (const candidate of candidates) {
    const idx = normalized.findIndex((h) => h.includes(candidate));
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Parser de extrato CSV genérico (Nubank, Inter e afins).
 * Detecta separador e colunas de data/descrição/valor pelo cabeçalho.
 * Valor negativo = despesa; positivo = receita.
 */
export function parseCsvStatement(content: string): ParseResult {
  const lines = content.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], errors: [{ line: 0, message: 'Arquivo vazio ou sem linhas de dados' }] };

  const separator = detectSeparator(lines[0]);
  const header = splitCsvLine(lines[0], separator);

  const dateCol = findColumn(header, ['data', 'date', 'dt ']);
  const descCol = findColumn(header, ['descricao', 'description', 'titulo', 'historico', 'lancamento', 'estabelecimento', 'title']);
  const amountCol = findColumn(header, ['valor', 'amount', 'value', 'montante']);

  if (dateCol === -1 || amountCol === -1) {
    return {
      rows: [],
      errors: [{ line: 1, message: `Cabeçalho não reconhecido (esperado colunas de data e valor): ${lines[0]}` }],
    };
  }

  const rows: ParsedStatementRow[] = [];
  const errors: ParseError[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], separator);
    const date = parseStatementDate(cols[dateCol] ?? '');
    if (!date) {
      errors.push({ line: i + 1, message: `Data inválida: "${cols[dateCol] ?? ''}"` });
      continue;
    }
    let cents: Cents;
    try {
      cents = toCents(cols[amountCol] ?? '');
    } catch {
      errors.push({ line: i + 1, message: `Valor inválido: "${cols[amountCol] ?? ''}"` });
      continue;
    }
    if (cents === 0) continue;
    const description = (descCol !== -1 ? cols[descCol] : '') || 'Lançamento importado';
    rows.push({
      date,
      description,
      amountCents: Math.abs(cents),
      type: cents < 0 ? 'expense' : 'income',
    });
  }

  return { rows, errors };
}
