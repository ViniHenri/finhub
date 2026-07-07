import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { todayISO } from '@/core/dates';
import { sumCents } from '@/core/money';
import type { Tag, Transaction } from '@/core/types';
import type { TransactionFilters } from './schemas';

const TRANSACTION_SELECT = `
  *,
  accounts(id, name, color),
  credit_cards(id, name, color),
  categories(id, name, color, icon),
  transaction_tags(tags(id, name, color)),
  installment_groups(installments_count),
  attachments(count)
` as const;

type Row = Record<string, unknown> & {
  id: string;
  type: Transaction['type'];
  status: Transaction['status'];
  description: string;
  amount_cents: number;
  date: string;
  due_date: string | null;
  invoice_id: string | null;
  transfer_group_id: string | null;
  installment_group_id: string | null;
  installment_number: number | null;
  recurring_rule_id: string | null;
  responsible_user_id: string | null;
  notes: string | null;
  accounts: { id: string; name: string; color: string | null } | null;
  credit_cards: { id: string; name: string; color: string | null } | null;
  categories: { id: string; name: string; color: string; icon: string | null } | null;
  transaction_tags: Array<{ tags: Tag | null }> | null;
  installment_groups: { installments_count: number } | null;
  attachments: Array<{ count: number }> | null;
};

export function mapTransaction(row: Row): Transaction {
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    description: row.description,
    amountCents: row.amount_cents,
    date: row.date,
    dueDate: row.due_date,
    account: row.accounts,
    card: row.credit_cards,
    invoiceId: row.invoice_id,
    category: row.categories,
    transferGroupId: row.transfer_group_id,
    installment:
      row.installment_group_id && row.installment_number
        ? {
            groupId: row.installment_group_id,
            number: row.installment_number,
            total: row.installment_groups?.installments_count ?? 0,
          }
        : null,
    recurringRuleId: row.recurring_rule_id,
    responsibleUserId: row.responsible_user_id,
    tags: (row.transaction_tags ?? []).map((t) => t.tags).filter((t): t is Tag => t !== null),
    notes: row.notes,
    attachmentsCount: row.attachments?.[0]?.count ?? 0,
  };
}

export interface TransactionListResult {
  transactions: Transaction[];
  totals: { incomeCents: number; expenseCents: number; netCents: number };
}

export async function listTransactions(filters: TransactionFilters): Promise<TransactionListResult> {
  const session = await requireSession();
  const supabase = await createClient();

  let query = supabase
    .from('transactions')
    .select(TRANSACTION_SELECT)
    .eq('household_id', session.householdId)
    .gte('date', filters.from)
    .lte('date', filters.to)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(500);

  if (filters.type === 'transfer') query = query.in('type', ['transfer_in', 'transfer_out']);
  else if (filters.type) query = query.eq('type', filters.type);
  if (filters.accountId) query = query.eq('account_id', filters.accountId);
  if (filters.cardId) query = query.eq('card_id', filters.cardId);
  if (filters.categoryId) query = query.eq('category_id', filters.categoryId);
  if (filters.responsible === 'shared') query = query.is('responsible_user_id', null);
  else if (filters.responsible) query = query.eq('responsible_user_id', filters.responsible);
  if (filters.status === 'overdue') query = query.eq('status', 'pending').lt('due_date', todayISO());
  else if (filters.status) query = query.eq('status', filters.status);
  if (filters.q) query = query.ilike('description', `%${filters.q}%`);

  const { data, error } = await query;
  if (error) throw error;

  let transactions = (data as unknown as Row[]).map(mapTransaction);
  if (filters.tagId) {
    transactions = transactions.filter((t) => t.tags.some((tag) => tag.id === filters.tagId));
  }

  const incomeCents = sumCents(transactions.filter((t) => t.type === 'income').map((t) => t.amountCents));
  const expenseCents = sumCents(transactions.filter((t) => t.type === 'expense').map((t) => t.amountCents));

  return {
    transactions,
    totals: { incomeCents, expenseCents, netCents: incomeCents - expenseCents },
  };
}

/** Lançamentos de uma fatura específica (tela do cartão). */
export async function listInvoiceTransactions(invoiceId: string): Promise<Transaction[]> {
  const session = await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('transactions')
    .select(TRANSACTION_SELECT)
    .eq('household_id', session.householdId)
    .eq('invoice_id', invoiceId)
    .order('date', { ascending: false });
  if (error) throw error;
  return (data as unknown as Row[]).map(mapTransaction);
}

export async function listTags(): Promise<Tag[]> {
  const session = await requireSession();
  const supabase = await createClient();
  const { data } = await supabase
    .from('tags')
    .select('id, name, color')
    .eq('household_id', session.householdId)
    .order('name');
  return data ?? [];
}

export async function listMatchableRules() {
  const session = await requireSession();
  const supabase = await createClient();
  const { data } = await supabase
    .from('categorization_rules')
    .select('id, matcher, category_id, priority')
    .eq('household_id', session.householdId)
    .order('priority');
  return (data ?? []).map((r) => ({
    id: r.id,
    matcher: r.matcher,
    categoryId: r.category_id,
    priority: r.priority,
  }));
}

export interface RecurringRuleRow {
  id: string;
  description: string;
  amountCents: number;
  type: 'income' | 'expense';
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  intervalCount: number;
  startDate: string;
  endDate: string | null;
  nextOccurrence: string;
  active: boolean;
  accountName: string | null;
  cardName: string | null;
  categoryName: string | null;
}

export async function listRecurringRules(): Promise<RecurringRuleRow[]> {
  const session = await requireSession();
  const supabase = await createClient();
  const { data } = await supabase
    .from('recurring_rules')
    .select('*, accounts(name), credit_cards(name), categories(name)')
    .eq('household_id', session.householdId)
    .order('created_at', { ascending: false });

  return (data ?? []).map((r) => ({
    id: r.id,
    description: r.description,
    amountCents: r.amount_cents,
    type: r.type as 'income' | 'expense',
    frequency: r.frequency,
    intervalCount: r.interval_count,
    startDate: r.start_date,
    endDate: r.end_date,
    nextOccurrence: r.next_occurrence,
    active: r.active,
    accountName: (r.accounts as unknown as { name: string } | null)?.name ?? null,
    cardName: (r.credit_cards as unknown as { name: string } | null)?.name ?? null,
    categoryName: (r.categories as unknown as { name: string } | null)?.name ?? null,
  }));
}
