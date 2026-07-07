import type { Cents } from './types';

/** Garante inteiro seguro; toda função de dinheiro passa por aqui. */
export function assertCents(value: number): Cents {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`Valor monetário inválido (esperado inteiro em centavos): ${value}`);
  }
  return value;
}

/**
 * Converte entrada do usuário em centavos. Aceita "1.234,56", "1234,56",
 * "1234.56", "R$ 1.234,56", "1234". Lança em entrada inválida.
 */
export function toCents(input: string): Cents {
  const raw = input.replace(/[R$\s]/g, '');
  if (!raw) throw new Error('Valor vazio');

  const negative = raw.startsWith('-');
  const digits = negative ? raw.slice(1) : raw;

  // Decide o separador decimal: o ÚLTIMO . ou , presente
  const lastComma = digits.lastIndexOf(',');
  const lastDot = digits.lastIndexOf('.');
  const sepIndex = Math.max(lastComma, lastDot);

  let intPart: string;
  let decPart: string;
  if (sepIndex === -1) {
    intPart = digits;
    decPart = '';
  } else {
    const candidateDec = digits.slice(sepIndex + 1);
    // "1.234" (3 dígitos após o ponto, sem vírgula) é milhar, não decimal
    if (candidateDec.length === 3 && lastComma === -1 && lastDot !== -1) {
      intPart = digits;
      decPart = '';
    } else {
      intPart = digits.slice(0, sepIndex);
      decPart = candidateDec;
    }
  }

  intPart = intPart.replace(/[.,]/g, '');
  if (!/^\d*$/.test(intPart) || !/^\d{0,2}$/.test(decPart)) {
    throw new Error(`Valor inválido: ${input}`);
  }
  const cents = Number(intPart || '0') * 100 + Number(decPart.padEnd(2, '0') || '0');
  return assertCents(negative ? -cents : cents);
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatBRL(cents: Cents): string {
  return brl.format(assertCents(cents) / 100);
}

/** Formato compacto para eixos de gráfico: R$ 1,2 mil / R$ 3,4 mi. */
export function formatBRLCompact(cents: Cents): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(assertCents(cents) / 100);
}

/**
 * Divide um total em N parcelas inteiras cuja soma é EXATAMENTE o total.
 * O resto da divisão vai na primeira parcela (mesma regra da RPC SQL).
 */
export function splitInstallments(totalCents: Cents, count: number): Cents[] {
  assertCents(totalCents);
  if (totalCents <= 0) throw new Error('Total deve ser positivo');
  if (!Number.isInteger(count) || count < 2) throw new Error('Mínimo de 2 parcelas');
  const base = Math.floor(totalCents / count);
  const rest = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => (i === 0 ? base + rest : base));
}

/** Percentual (0–1) com divisão segura. */
export function percent(partCents: Cents, wholeCents: Cents): number {
  assertCents(partCents);
  assertCents(wholeCents);
  if (wholeCents === 0) return 0;
  return partCents / wholeCents;
}

export function sumCents(values: Cents[]): Cents {
  return assertCents(values.reduce((acc, v) => acc + assertCents(v), 0));
}
