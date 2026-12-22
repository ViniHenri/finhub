// Sincronização bancária automática — regras puras (sem Supabase/HTTP).
//
// Duas fontes alimentam a mesma conta/cartão:
//   * Pluggy (Open Finance): completo e confiável, mas chega 1×/dia e com dias de atraso.
//   * Atalho do iPhone (Carteira/Apple Pay): na hora, mas só compras por aproximação.
// O filtro de duplicadas garante que a mesma compra vire UM lançamento:
//   1. Pluggy → lançamento já existente (do Atalho, digitado à mão ou importado):
//      `findAdoptionCandidate` escolhe o lançamento a "adotar" (recebe o external_id).
//   2. Atalho disparado duas vezes, ou depois do Pluggy: `findShortcutDuplicate`.

import { normalizeDescription } from './categorization';
import { diffDays } from './dates';
import type { Cents, ISODate } from './types';

/** Janela (em dias) entre a data da compra no Atalho e a data que o banco informa. */
export const DEDUPE_WINDOW_DAYS = 5;
/** Disparos repetidos do Atalho para a mesma compra chegam dentro deste intervalo. */
export const SHORTCUT_REPEAT_WINDOW_MS = 10 * 60 * 1000;

export type BankTxType = 'income' | 'expense';
export type SourceKind = 'account' | 'card';

/** Transação como a API v2 do Pluggy devolve (só os campos usados). */
export interface PluggyTransaction {
  id: string;
  description: string;
  descriptionRaw?: string | null;
  amount: number; // em reais, com sinal
  date: string; // ISO 8601
  status?: 'POSTED' | 'PENDING' | string | null;
  category?: string | null;
  creditCardMetadata?: { purchaseDate?: string | null; totalInstallments?: number | null } | null;
}

export interface IncomingBankTx {
  externalId: string;
  date: ISODate;
  description: string;
  amountCents: Cents;
  type: BankTxType;
  /** Total de parcelas (cartão), quando o banco informa. */
  totalInstallments: number | null;
}

export type MapSkipReason = 'pending' | 'zero' | 'invoice_payment';

/**
 * Converte uma transação do Pluggy para o formato do FinHub.
 * Sinal: conta corrente → negativo é saída; cartão → positivo é compra.
 * Pula: lançamentos PENDING (o id pode mudar quando o banco confirma),
 * valor zero e pagamento de fatura (o FinHub registra o pagamento pelo
 * fluxo "Pagar fatura"; importar dos dois lados contaria o gasto em dobro).
 */
export function mapPluggyTransaction(
  tx: PluggyTransaction,
  source: SourceKind,
): { ok: true; tx: IncomingBankTx } | { ok: false; reason: MapSkipReason } {
  if (tx.status && tx.status.toUpperCase() === 'PENDING') return { ok: false, reason: 'pending' };
  const amountCents = Math.round(Math.abs(tx.amount) * 100);
  if (amountCents === 0) return { ok: false, reason: 'zero' };
  if (isInvoicePayment(tx)) return { ok: false, reason: 'invoice_payment' };

  const outflow = source === 'card' ? tx.amount > 0 : tx.amount < 0;
  const purchaseDate = tx.creditCardMetadata?.purchaseDate;
  const date = (source === 'card' && purchaseDate ? purchaseDate : tx.date).slice(0, 10);
  const total = tx.creditCardMetadata?.totalInstallments ?? null;

  return {
    ok: true,
    tx: {
      externalId: tx.id,
      date,
      description: (tx.description || tx.descriptionRaw || 'Lançamento').trim(),
      amountCents,
      type: outflow ? 'expense' : 'income',
      totalInstallments: total && total > 1 ? total : null,
    },
  };
}

const INVOICE_PAYMENT_CATEGORY = /credit card payment|pagamento de cart|pagamento de fatura/i;
const INVOICE_PAYMENT_DESCRIPTION = /pagamento (de |da )?fatura|pagamento recebido|pgto fatura/i;

export function isInvoicePayment(tx: Pick<PluggyTransaction, 'category' | 'description'>): boolean {
  return (
    INVOICE_PAYMENT_CATEGORY.test(tx.category ?? '') ||
    INVOICE_PAYMENT_DESCRIPTION.test(tx.description ?? '')
  );
}

/** Lançamento já gravado, visto pelo filtro de duplicadas. */
export interface ExistingTx {
  id: string;
  date: ISODate;
  description: string;
  amountCents: Cents;
  type: string;
  origin: 'pluggy' | 'apple_pay' | null;
  externalId: string | null;
  createdAt: string; // ISO timestamp
}

/** Similaridade simples por palavras em comum (0..1) — só para desempatar. */
export function descriptionSimilarity(a: string, b: string): number {
  const wa = new Set(normalizeDescription(a).split(' ').filter((w) => w.length > 2));
  const wb = new Set(normalizeDescription(b).split(' ').filter((w) => w.length > 2));
  if (wa.size === 0 || wb.size === 0) return 0;
  let common = 0;
  for (const w of wa) if (wb.has(w)) common++;
  return common / Math.min(wa.size, wb.size);
}

/**
 * Para uma transação nova do Pluggy, encontra o lançamento existente que é a
 * mesma compra: mesma conta/cartão (o chamador já filtrou), mesmo tipo e valor,
 * data a até DEDUPE_WINDOW_DAYS dias e ainda sem external_id.
 * Preferência: veio do Atalho → data mais próxima → descrição mais parecida → mais antigo.
 */
export function findAdoptionCandidate(incoming: IncomingBankTx, existing: ExistingTx[]): ExistingTx | null {
  const candidates = existing.filter(
    (e) =>
      e.externalId === null &&
      e.type === incoming.type &&
      e.amountCents === incoming.amountCents &&
      Math.abs(diffDays(e.date, incoming.date)) <= DEDUPE_WINDOW_DAYS,
  );
  if (candidates.length === 0) return null;

  const score = (e: ExistingTx) => ({
    shortcut: e.origin === 'apple_pay' ? 0 : 1,
    distance: Math.abs(diffDays(e.date, incoming.date)),
    similarity: descriptionSimilarity(e.description, incoming.description),
  });
  return [...candidates].sort((a, b) => {
    const sa = score(a);
    const sb = score(b);
    return (
      sa.shortcut - sb.shortcut ||
      sa.distance - sb.distance ||
      sb.similarity - sa.similarity ||
      a.createdAt.localeCompare(b.createdAt)
    );
  })[0];
}

export interface IncomingShortcutTx {
  date: ISODate;
  merchant: string;
  amountCents: Cents;
}

export type ShortcutDuplicate =
  | { kind: 'repeat'; tx: ExistingTx } // o Atalho disparou de novo para a mesma compra
  | { kind: 'already_synced'; tx: ExistingTx }; // o Pluggy já trouxe essa compra

/**
 * Decide se uma compra do Atalho já está registrada.
 * - repeat: outro lançamento do Atalho com mesmo valor, data e estabelecimento,
 *   criado há menos de SHORTCUT_REPEAT_WINDOW_MS.
 * - already_synced: lançamento só do Pluggy (origin 'pluggy') com mesmo valor e data
 *   próxima — o chamador marca esse lançamento como "pareado" (origin 'apple_pay'),
 *   para que uma segunda compra idêntica não case com ele de novo.
 */
export function findShortcutDuplicate(
  incoming: IncomingShortcutTx,
  existing: ExistingTx[],
  now: Date,
): ShortcutDuplicate | null {
  const merchant = normalizeDescription(incoming.merchant);
  const sameAmount = existing.filter((e) => e.type === 'expense' && e.amountCents === incoming.amountCents);

  const repeat = sameAmount.find(
    (e) =>
      e.origin === 'apple_pay' &&
      e.date === incoming.date &&
      normalizeDescription(e.description) === merchant &&
      now.getTime() - new Date(e.createdAt).getTime() < SHORTCUT_REPEAT_WINDOW_MS,
  );
  if (repeat) return { kind: 'repeat', tx: repeat };

  const synced = sameAmount
    .filter((e) => e.origin === 'pluggy' && Math.abs(diffDays(e.date, incoming.date)) <= DEDUPE_WINDOW_DAYS)
    .sort((a, b) => Math.abs(diffDays(a.date, incoming.date)) - Math.abs(diffDays(b.date, incoming.date)))[0];
  if (synced) return { kind: 'already_synced', tx: synced };

  return null;
}

/** Nome do cartão na Carteira → chave de vínculo ("Nubank Ultravioleta" → "nubank ultravioleta"). */
export function normalizeCardName(name: string): string {
  return normalizeDescription(name);
}

/** Data de hoje no fuso de Brasília (o servidor da Vercel roda em UTC). */
export function todayInSaoPaulo(now: Date = new Date()): ISODate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
