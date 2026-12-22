import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Tables } from '@/lib/database.types';
import { createPluggyClient, type PluggyClient } from '@/lib/pluggy';
import { matchRule, type MatchableRule } from '@/core/categorization';
import { addDays } from '@/core/dates';
import { toCents } from '@/core/money';
import {
  DEDUPE_WINDOW_DAYS,
  findAdoptionCandidate,
  findShortcutDuplicate,
  mapPluggyTransaction,
  normalizeCardName,
  todayInSaoPaulo,
  type ExistingTx,
  type IncomingBankTx,
} from '@/core/bank-sync';

// Serviço de sincronização bancária. Roda com o client admin (service role),
// chamado só por rotas autenticadas por secret ou por server actions que já
// validaram a sessão e o household.

type Admin = SupabaseClient<Database>;
type BankLink = Tables<'bank_links'>;

/** Primeira sincronização busca 30 dias; as seguintes voltam 10 dias (o banco atrasa). */
const FIRST_SYNC_DAYS = 30;
const RESYNC_OVERLAP_DAYS = 10;

interface CategoryRule extends MatchableRule {
  kind: 'income' | 'expense';
}

async function loadRules(supabase: Admin, householdId: string): Promise<CategoryRule[]> {
  const { data } = await supabase
    .from('categorization_rules')
    .select('id, matcher, category_id, priority, categories(kind)')
    .eq('household_id', householdId);
  return (data ?? []).map((r) => ({
    id: r.id,
    matcher: r.matcher,
    categoryId: r.category_id,
    priority: r.priority,
    kind: ((r.categories as unknown as { kind: 'income' | 'expense' } | null)?.kind ?? 'expense'),
  }));
}

function categorize(description: string, type: 'income' | 'expense', rules: CategoryRule[]): string | null {
  return matchRule(description, rules.filter((r) => r.kind === type))?.categoryId ?? null;
}

function sourceColumn(link: Pick<BankLink, 'account_id' | 'card_id'>) {
  return link.card_id
    ? ({ column: 'card_id', id: link.card_id, kind: 'card' } as const)
    : ({ column: 'account_id', id: link.account_id!, kind: 'account' } as const);
}

async function loadCandidates(
  supabase: Admin,
  link: BankLink,
  from: string,
  to: string,
  amountCents?: number,
): Promise<ExistingTx[]> {
  const src = sourceColumn(link);
  let query = supabase
    .from('transactions')
    .select('id, date, description, amount_cents, type, origin, external_id, created_at')
    .eq('household_id', link.household_id)
    .eq(src.column, src.id)
    .gte('date', from)
    .lte('date', to)
    .limit(2000);
  if (amountCents !== undefined) query = query.eq('amount_cents', amountCents);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((t) => ({
    id: t.id,
    date: t.date,
    description: t.description,
    amountCents: t.amount_cents,
    type: t.type,
    origin: t.origin,
    externalId: t.external_id,
    createdAt: t.created_at,
  }));
}

async function insertTransaction(
  supabase: Admin,
  link: BankLink,
  tx: { date: string; description: string; amountCents: number; type: 'income' | 'expense'; categoryId: string | null; notes?: string | null },
  meta: { origin: 'pluggy' | 'apple_pay'; externalId: string | null },
): Promise<{ id: string } | { duplicate: true }> {
  const src = sourceColumn(link);
  let invoiceId: string | null = null;
  if (src.kind === 'card') {
    const { data, error } = await supabase.rpc('get_or_create_invoice', { p_card_id: src.id, p_date: tx.date });
    if (error) throw new Error(error.message);
    invoiceId = data;
  }
  const { data, error } = await supabase
    .from('transactions')
    .insert({
      household_id: link.household_id,
      type: tx.type,
      status: 'cleared',
      description: tx.description,
      amount_cents: tx.amountCents,
      date: tx.date,
      account_id: src.kind === 'account' ? src.id : null,
      card_id: src.kind === 'card' ? src.id : null,
      invoice_id: invoiceId,
      category_id: tx.categoryId,
      notes: tx.notes ?? null,
      origin: meta.origin,
      external_id: meta.externalId,
      created_by: link.created_by,
    })
    .select('id')
    .single();
  if (error) {
    if (error.code === '23505') return { duplicate: true }; // external_id já gravado (corrida)
    throw new Error(error.message);
  }
  return { id: data.id };
}

// ============================================================
// Open Finance (Pluggy)
// ============================================================

export interface LinkSyncResult {
  linkId: string;
  label: string;
  fetched: number;
  created: number;
  adopted: number; // casou com lançamento existente (Atalho, manual ou importado)
  alreadyKnown: number;
  skipped: number; // pendentes, pagamento de fatura, valor zero
  error?: string;
}

async function syncLink(supabase: Admin, client: PluggyClient, link: BankLink, rules: CategoryRule[]): Promise<LinkSyncResult> {
  const result: LinkSyncResult = {
    linkId: link.id, label: link.label, fetched: 0, created: 0, adopted: 0, alreadyKnown: 0, skipped: 0,
  };
  const src = sourceColumn(link);
  const dateTo = todayInSaoPaulo();
  const dateFrom = link.last_synced_at
    ? addDays(link.last_synced_at.slice(0, 10), -RESYNC_OVERLAP_DAYS)
    : addDays(dateTo, -FIRST_SYNC_DAYS);

  const raw = await client.transactions(link.external_id, { dateFrom, dateTo });
  result.fetched = raw.length;

  const incoming: IncomingBankTx[] = [];
  for (const r of raw) {
    const mapped = mapPluggyTransaction(r, src.kind);
    if (mapped.ok) incoming.push(mapped.tx);
    else result.skipped++;
  }
  if (incoming.length === 0) return result;

  // 1) já gravados por id externo → nada a fazer
  const known = new Set<string>();
  const ids = incoming.map((t) => t.externalId);
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await supabase
      .from('transactions')
      .select('external_id')
      .eq('household_id', link.household_id)
      .in('external_id', ids.slice(i, i + 200));
    for (const row of data ?? []) if (row.external_id) known.add(row.external_id);
  }
  const fresh = incoming.filter((t) => !known.has(t.externalId));
  result.alreadyKnown = incoming.length - fresh.length;
  if (fresh.length === 0) return result;

  // 2) filtro de duplicadas: candidatos na mesma conta/cartão, sem id externo, perto das datas
  const dates = fresh.map((t) => t.date).sort();
  const candidates = (
    await loadCandidates(
      supabase,
      link,
      addDays(dates[0], -DEDUPE_WINDOW_DAYS),
      addDays(dates[dates.length - 1], DEDUPE_WINDOW_DAYS),
    )
  ).filter((c) => c.externalId === null);

  for (const tx of fresh) {
    const match = findAdoptionCandidate(tx, candidates);
    if (match) {
      candidates.splice(candidates.indexOf(match), 1); // um lançamento só adota uma compra
      const { error } = await supabase
        .from('transactions')
        .update({ external_id: tx.externalId, status: 'cleared' })
        .eq('id', match.id);
      if (error && error.code !== '23505') throw new Error(error.message);
      result.adopted++;
      continue;
    }
    const inserted = await insertTransaction(
      supabase,
      link,
      {
        date: tx.date,
        description: tx.description,
        amountCents: tx.amountCents,
        type: tx.type,
        categoryId: categorize(tx.description, tx.type, rules),
        notes: tx.totalInstallments ? `Parcelado em ${tx.totalInstallments}× (Open Finance)` : null,
      },
      { origin: 'pluggy', externalId: tx.externalId },
    );
    if ('duplicate' in inserted) result.alreadyKnown++;
    else result.created++;
  }
  return result;
}

/** Sincroniza todos os vínculos Pluggy (ou só os de um household). Um vínculo com erro não derruba os outros. */
export async function syncPluggyLinks(supabase: Admin, opts: { householdId?: string } = {}): Promise<LinkSyncResult[]> {
  let query = supabase.from('bank_links').select('*').eq('provider', 'pluggy');
  if (opts.householdId) query = query.eq('household_id', opts.householdId);
  const { data: links, error } = await query;
  if (error) throw new Error(error.message);
  if (!links || links.length === 0) return [];

  const client = await createPluggyClient();
  const rulesByHousehold = new Map<string, CategoryRule[]>();
  const results: LinkSyncResult[] = [];

  for (const link of links) {
    if (!rulesByHousehold.has(link.household_id)) {
      rulesByHousehold.set(link.household_id, await loadRules(supabase, link.household_id));
    }
    try {
      const r = await syncLink(supabase, client, link, rulesByHousehold.get(link.household_id)!);
      await supabase.from('bank_links').update({ last_synced_at: new Date().toISOString(), last_error: null }).eq('id', link.id);
      results.push(r);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await supabase.from('bank_links').update({ last_error: message.slice(0, 500) }).eq('id', link.id);
      results.push({
        linkId: link.id, label: link.label, fetched: 0, created: 0, adopted: 0, alreadyKnown: 0, skipped: 0, error: message,
      });
    }
  }
  return results;
}

// ============================================================
// Atalho do iPhone (Carteira → "Transação")
// ============================================================

export interface ShortcutInput {
  card: string;
  merchant: string;
  amount: string | number;
  householdId?: string;
}

export type ShortcutResult =
  | { status: 'created'; id: string; description: string; amountCents: number; categorized: boolean }
  | { status: 'duplicate'; id: string }
  | { status: 'already_synced'; id: string }
  | { status: 'error'; httpStatus: number; error: string };

export async function ingestShortcutPurchase(supabase: Admin, input: ShortcutInput): Promise<ShortcutResult> {
  let amountCents: number;
  try {
    amountCents = Math.abs(typeof input.amount === 'number' ? Math.round(input.amount * 100) : toCents(input.amount));
  } catch {
    return { status: 'error', httpStatus: 400, error: `Valor não reconhecido: ${input.amount}` };
  }
  if (amountCents === 0) return { status: 'error', httpStatus: 400, error: 'Valor zero' };

  let query = supabase
    .from('bank_links')
    .select('*')
    .eq('provider', 'apple_pay')
    .eq('external_id', normalizeCardName(input.card));
  if (input.householdId) query = query.eq('household_id', input.householdId);
  const { data: links, error } = await query;
  if (error) return { status: 'error', httpStatus: 500, error: error.message };
  if (!links || links.length === 0) {
    return {
      status: 'error',
      httpStatus: 404,
      error: `Cartão "${input.card}" não está vinculado. Vincule em Configurações → Integrações.`,
    };
  }
  if (links.length > 1) {
    return { status: 'error', httpStatus: 409, error: 'Cartão vinculado em mais de um espaço — envie householdId.' };
  }
  const link = links[0];

  const date = todayInSaoPaulo();
  const existing = await loadCandidates(
    supabase, link, addDays(date, -DEDUPE_WINDOW_DAYS), addDays(date, DEDUPE_WINDOW_DAYS), amountCents,
  );
  const description = input.merchant.trim() || 'Compra Apple Pay';
  const dup = findShortcutDuplicate({ date, merchant: description, amountCents }, existing, new Date());
  if (dup?.kind === 'repeat') return { status: 'duplicate', id: dup.tx.id };
  if (dup?.kind === 'already_synced') {
    // marca como pareado: uma segunda compra igual não casará com este lançamento
    await supabase.from('transactions').update({ origin: 'apple_pay' }).eq('id', dup.tx.id);
    return { status: 'already_synced', id: dup.tx.id };
  }

  const rules = await loadRules(supabase, link.household_id);
  const categoryId = categorize(description, 'expense', rules);
  const inserted = await insertTransaction(
    supabase,
    link,
    { date, description, amountCents, type: 'expense', categoryId },
    { origin: 'apple_pay', externalId: null },
  );
  if ('duplicate' in inserted) return { status: 'error', httpStatus: 409, error: 'Conflito ao gravar' };
  return { status: 'created', id: inserted.id, description, amountCents, categorized: categoryId !== null };
}
