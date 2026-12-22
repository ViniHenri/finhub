import { describe, expect, it } from 'vitest';
import {
  findAdoptionCandidate,
  findShortcutDuplicate,
  isInvoicePayment,
  mapPluggyTransaction,
  normalizeCardName,
  todayInSaoPaulo,
  type ExistingTx,
  type IncomingBankTx,
} from '@/core/bank-sync';

const base: ExistingTx = {
  id: 'x',
  date: '2026-12-10',
  description: 'Padaria Pão Quente',
  amountCents: 1890,
  type: 'expense',
  origin: null,
  externalId: null,
  createdAt: '2026-12-10T12:00:00Z',
};
const tx = (over: Partial<ExistingTx>): ExistingTx => ({ ...base, ...over });

const incoming: IncomingBankTx = {
  externalId: 'pluggy-1',
  date: '2026-12-11',
  description: 'PADARIA PAO QUENTE LTDA',
  amountCents: 1890,
  type: 'expense',
  totalInstallments: null,
};

describe('mapPluggyTransaction', () => {
  it('conta corrente: negativo é despesa', () => {
    const r = mapPluggyTransaction({ id: 'a', description: 'Pix enviado', amount: -45.5, date: '2026-12-01T03:00:00Z', status: 'POSTED' }, 'account');
    expect(r).toEqual({ ok: true, tx: { externalId: 'a', date: '2026-12-01', description: 'Pix enviado', amountCents: 4550, type: 'expense', totalInstallments: null } });
  });

  it('conta corrente: positivo é receita', () => {
    const r = mapPluggyTransaction({ id: 'b', description: 'Salário', amount: 5000, date: '2026-12-05T00:00:00Z' }, 'account');
    expect(r.ok && r.tx.type).toBe('income');
  });

  it('cartão: positivo é compra, usa a data da compra e guarda parcelas', () => {
    const r = mapPluggyTransaction({
      id: 'c', description: 'Loja X', amount: 100, date: '2026-12-20T00:00:00Z',
      creditCardMetadata: { purchaseDate: '2026-12-18T00:00:00Z', totalInstallments: 3 },
    }, 'card');
    expect(r).toEqual({ ok: true, tx: { externalId: 'c', date: '2026-12-18', description: 'Loja X', amountCents: 10000, type: 'expense', totalInstallments: 3 } });
  });

  it('cartão: negativo (estorno) vira receita', () => {
    const r = mapPluggyTransaction({ id: 'd', description: 'Estorno Loja X', amount: -30, date: '2026-12-20' }, 'card');
    expect(r.ok && r.tx.type).toBe('income');
  });

  it('pula pendentes, valor zero e pagamento de fatura', () => {
    expect(mapPluggyTransaction({ id: 'e', description: 'x', amount: -1, date: '2026-12-01', status: 'PENDING' }, 'account')).toEqual({ ok: false, reason: 'pending' });
    expect(mapPluggyTransaction({ id: 'f', description: 'x', amount: 0, date: '2026-12-01' }, 'account')).toEqual({ ok: false, reason: 'zero' });
    expect(mapPluggyTransaction({ id: 'g', description: 'Pagamento de fatura', amount: -900, date: '2026-12-01' }, 'account')).toEqual({ ok: false, reason: 'invoice_payment' });
    expect(mapPluggyTransaction({ id: 'h', description: 'Pagamento recebido', amount: -900, date: '2026-12-01' }, 'card')).toEqual({ ok: false, reason: 'invoice_payment' });
  });

  it('não confunde centavos de ponto flutuante', () => {
    const r = mapPluggyTransaction({ id: 'i', description: 'x', amount: -0.29, date: '2026-12-01' }, 'account');
    expect(r.ok && r.tx.amountCents).toBe(29);
  });
});

describe('isInvoicePayment', () => {
  it('reconhece pela categoria do Pluggy', () => {
    expect(isInvoicePayment({ category: 'Credit card payment', description: 'NU PAGAMENTOS' })).toBe(true);
    expect(isInvoicePayment({ category: 'Groceries', description: 'Mercado' })).toBe(false);
  });
});

describe('findAdoptionCandidate (Pluggy → lançamento existente)', () => {
  it('adota a compra registrada pelo Atalho, mesmo com descrição diferente e data deslocada', () => {
    const shortcut = tx({ id: 's1', origin: 'apple_pay' });
    expect(findAdoptionCandidate(incoming, [shortcut])?.id).toBe('s1');
  });

  it('não adota valor diferente, tipo diferente, fora da janela ou já vinculado', () => {
    expect(findAdoptionCandidate(incoming, [tx({ amountCents: 1891 })])).toBeNull();
    expect(findAdoptionCandidate(incoming, [tx({ type: 'income' })])).toBeNull();
    expect(findAdoptionCandidate(incoming, [tx({ date: '2026-12-01' })])).toBeNull();
    expect(findAdoptionCandidate(incoming, [tx({ externalId: 'outro' })])).toBeNull();
  });

  it('prefere o lançamento do Atalho a um manual', () => {
    const manual = tx({ id: 'm', date: '2026-12-11' });
    const shortcut = tx({ id: 's', origin: 'apple_pay', date: '2026-12-09' });
    expect(findAdoptionCandidate(incoming, [manual, shortcut])?.id).toBe('s');
  });

  it('entre iguais, escolhe a data mais próxima', () => {
    const far = tx({ id: 'far', origin: 'apple_pay', date: '2026-12-07' });
    const near = tx({ id: 'near', origin: 'apple_pay', date: '2026-12-11' });
    expect(findAdoptionCandidate(incoming, [far, near])?.id).toBe('near');
  });
});

describe('findShortcutDuplicate (Atalho)', () => {
  const now = new Date('2026-12-10T12:05:00Z');
  const purchase = { date: '2026-12-10', merchant: 'Padaria Pão Quente', amountCents: 1890 };

  it('ignora o Atalho disparado duas vezes para a mesma compra', () => {
    const first = tx({ id: 'first', origin: 'apple_pay' });
    expect(findShortcutDuplicate(purchase, [first], now)).toEqual({ kind: 'repeat', tx: first });
  });

  it('duas compras iguais com mais de 10 minutos de diferença são duas compras', () => {
    const first = tx({ origin: 'apple_pay', createdAt: '2026-12-10T11:00:00Z' });
    expect(findShortcutDuplicate(purchase, [first], now)).toBeNull();
  });

  it('reconhece compra que o Pluggy já trouxe', () => {
    const synced = tx({ id: 'p', origin: 'pluggy', externalId: 'pluggy-9', date: '2026-12-08' });
    expect(findShortcutDuplicate(purchase, [synced], now)).toEqual({ kind: 'already_synced', tx: synced });
  });

  it('não casa com lançamento do Pluggy já pareado nem com valor diferente', () => {
    expect(findShortcutDuplicate(purchase, [tx({ origin: 'apple_pay', externalId: 'p', createdAt: '2026-12-01T00:00:00Z' })], now)).toBeNull();
    expect(findShortcutDuplicate(purchase, [tx({ origin: 'pluggy', amountCents: 999 })], now)).toBeNull();
  });
});

describe('utilitários', () => {
  it('normaliza o nome do cartão da Carteira', () => {
    expect(normalizeCardName('  Nubank   Ultravioleta ')).toBe('nubank ultravioleta');
  });

  it('data de hoje no fuso de Brasília', () => {
    // 02:00 UTC = 23:00 do dia anterior em São Paulo
    expect(todayInSaoPaulo(new Date('2026-12-20T02:00:00Z'))).toBe('2026-12-19');
  });
});
