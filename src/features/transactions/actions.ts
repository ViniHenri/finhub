'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { errorMessage, failure, success, zodFailure } from '@/features/shared/action-utils';
import { deriveMatcher } from '@/core/categorization';
import { nextOccurrence } from '@/core/recurrence';
import type { ActionResult } from '@/core/types';
import {
  installmentSchema,
  recurringSchema,
  transactionSchema,
  transactionUpdateSchema,
  transferSchema,
} from './schemas';

function revalidateFinancials() {
  revalidatePath('/transacoes');
  revalidatePath('/dashboard');
  revalidatePath('/contas');
  revalidatePath('/cartoes');
  revalidatePath('/orcamentos');
  revalidatePath('/relatorios');
}

async function setTags(transactionId: string, tagIds: string[]) {
  const supabase = await createClient();
  await supabase.from('transaction_tags').delete().eq('transaction_id', transactionId);
  if (tagIds.length > 0) {
    await supabase
      .from('transaction_tags')
      .insert(tagIds.map((tagId) => ({ transaction_id: transactionId, tag_id: tagId })));
  }
}

export async function createTransaction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);
  const d = parsed.data;

  const session = await requireSession();
  const supabase = await createClient();

  let invoiceId: string | null = null;
  if (d.cardId) {
    const { data, error } = await supabase.rpc('get_or_create_invoice', {
      p_card_id: d.cardId,
      p_date: d.date,
    });
    if (error) return failure(errorMessage(error));
    invoiceId = data;
  }

  const { data: tx, error } = await supabase
    .from('transactions')
    .insert({
      household_id: session.householdId,
      type: d.type,
      status: d.cardId ? 'cleared' : d.status,
      description: d.description,
      amount_cents: d.amountCents,
      date: d.date,
      due_date: d.dueDate,
      account_id: d.accountId,
      card_id: d.cardId,
      invoice_id: invoiceId,
      category_id: d.categoryId,
      responsible_user_id: d.responsibleUserId,
      notes: d.notes,
      created_by: session.userId,
    })
    .select('id')
    .single();
  if (error) return failure(errorMessage(error));

  if (d.tagIds.length > 0) await setTags(tx.id, d.tagIds);

  revalidateFinancials();
  return success({ id: tx.id });
}

export async function updateTransaction(input: unknown): Promise<ActionResult> {
  const parsed = transactionUpdateSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);
  const { id, tagIds, ...f } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from('transactions')
    .update({
      ...(f.description !== undefined && { description: f.description }),
      ...(f.amountCents !== undefined && { amount_cents: f.amountCents }),
      ...(f.date !== undefined && { date: f.date }),
      ...(f.dueDate !== undefined && { due_date: f.dueDate }),
      ...(f.status !== undefined && { status: f.status }),
      ...(f.categoryId !== undefined && { category_id: f.categoryId }),
      ...(f.responsibleUserId !== undefined && { responsible_user_id: f.responsibleUserId }),
      ...(f.notes !== undefined && { notes: f.notes }),
    })
    .eq('id', id);
  if (error) return failure(errorMessage(error));

  if (tagIds !== undefined) await setTags(id, tagIds);

  revalidateFinancials();
  return success(undefined);
}

export async function toggleTransactionStatus(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: tx, error: readError } = await supabase
    .from('transactions')
    .select('status')
    .eq('id', id)
    .single();
  if (readError) return failure(errorMessage(readError));

  const { error } = await supabase
    .from('transactions')
    .update({ status: tx.status === 'pending' ? 'cleared' : 'pending' })
    .eq('id', id);
  if (error) return failure(errorMessage(error));

  revalidateFinancials();
  return success(undefined);
}

export type DeleteScope = 'single' | 'installment_group' | 'transfer_pair';

export async function deleteTransaction(id: string, scope: DeleteScope = 'single'): Promise<ActionResult> {
  const supabase = await createClient();

  const { data: tx, error: readError } = await supabase
    .from('transactions')
    .select('transfer_group_id, installment_group_id')
    .eq('id', id)
    .single();
  if (readError) return failure(errorMessage(readError));

  let error;
  if (scope === 'transfer_pair' || tx.transfer_group_id) {
    ({ error } = await supabase.from('transactions').delete().eq('transfer_group_id', tx.transfer_group_id!));
  } else if (scope === 'installment_group' && tx.installment_group_id) {
    // apagar o grupo cascateia para todas as parcelas
    ({ error } = await supabase.from('installment_groups').delete().eq('id', tx.installment_group_id));
  } else {
    ({ error } = await supabase.from('transactions').delete().eq('id', id));
  }
  if (error) return failure(errorMessage(error));

  revalidateFinancials();
  return success(undefined);
}

/**
 * Exclusão em massa por ids. Se algum selecionado for transferência, apaga
 * também a contraparte (evita metade órfã). Escopo garantido pela RLS.
 */
export async function deleteManyTransactions(ids: string[]): Promise<ActionResult<{ removed: number }>> {
  if (ids.length === 0) return success({ removed: 0 });

  const supabase = await createClient();
  const { data: rows } = await supabase
    .from('transactions')
    .select('transfer_group_id')
    .in('id', ids);
  const groupIds = [...new Set((rows ?? []).map((r) => r.transfer_group_id).filter((g): g is string => g !== null))];

  const { error, count } = await supabase.from('transactions').delete({ count: 'exact' }).in('id', ids);
  if (error) return failure(errorMessage(error));

  if (groupIds.length > 0) {
    await supabase.from('transactions').delete().in('transfer_group_id', groupIds);
  }

  revalidateFinancials();
  return success({ removed: count ?? ids.length });
}

/** Aplica uma categoria a vários lançamentos de uma vez. */
export async function categorizeManyTransactions(
  ids: string[],
  categoryId: string | null,
): Promise<ActionResult> {
  if (ids.length === 0) return success(undefined);

  const supabase = await createClient();
  const { error } = await supabase.from('transactions').update({ category_id: categoryId }).in('id', ids);
  if (error) return failure(errorMessage(error));

  revalidateFinancials();
  return success(undefined);
}

export async function createTransfer(input: unknown): Promise<ActionResult> {
  const parsed = transferSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc('create_transfer', {
    p_from_account: parsed.data.fromAccountId,
    p_to_account: parsed.data.toAccountId,
    p_amount_cents: parsed.data.amountCents,
    p_date: parsed.data.date,
    p_description: parsed.data.description,
  });
  if (error) return failure(errorMessage(error));

  revalidateFinancials();
  return success(undefined);
}

export async function createInstallmentPurchase(input: unknown): Promise<ActionResult> {
  const parsed = installmentSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc('create_installment_purchase', {
    p_card_id: parsed.data.cardId,
    p_description: parsed.data.description,
    p_total_cents: parsed.data.totalCents,
    p_count: parsed.data.count,
    p_first_date: parsed.data.firstDate,
    p_category_id: parsed.data.categoryId,
    p_responsible: parsed.data.responsibleUserId,
  });
  if (error) return failure(errorMessage(error));

  revalidateFinancials();
  return success(undefined);
}

/**
 * Aplica categoria e, opcionalmente, aprende uma regra para lançamentos
 * futuros com descrição semelhante.
 */
export async function applyCategory(input: unknown): Promise<ActionResult> {
  const parsed = z
    .object({
      transactionId: z.string().uuid(),
      categoryId: z.string().uuid(),
      learnRule: z.boolean().default(false),
    })
    .safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const session = await requireSession();
  const supabase = await createClient();

  const { data: tx, error: readError } = await supabase
    .from('transactions')
    .select('description')
    .eq('id', parsed.data.transactionId)
    .single();
  if (readError) return failure(errorMessage(readError));

  const { error } = await supabase
    .from('transactions')
    .update({ category_id: parsed.data.categoryId })
    .eq('id', parsed.data.transactionId);
  if (error) return failure(errorMessage(error));

  if (parsed.data.learnRule) {
    const matcher = deriveMatcher(tx.description);
    if (matcher) {
      await supabase
        .from('categorization_rules')
        .upsert(
          {
            household_id: session.householdId,
            matcher,
            category_id: parsed.data.categoryId,
            source: 'user',
          },
          { onConflict: 'household_id,matcher' },
        );
    }
  }

  revalidateFinancials();
  return success(undefined);
}

export async function createTag(name: string): Promise<ActionResult<{ id: string }>> {
  const trimmed = name.trim();
  if (!trimmed) return failure('Informe o nome da etiqueta.');

  const session = await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('tags')
    .insert({ household_id: session.householdId, name: trimmed })
    .select('id')
    .single();
  if (error) return failure(errorMessage(error));

  revalidatePath('/transacoes');
  return success({ id: data.id });
}

// ---------- recorrências ----------

export async function createRecurringRule(input: unknown): Promise<ActionResult> {
  const parsed = recurringSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);
  const d = parsed.data;

  const session = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from('recurring_rules').insert({
    household_id: session.householdId,
    description: d.description,
    amount_cents: d.amountCents,
    type: d.type,
    frequency: d.frequency,
    interval_count: d.intervalCount,
    start_date: d.startDate,
    end_date: d.endDate,
    next_occurrence: d.startDate,
    account_id: d.accountId,
    card_id: d.cardId,
    category_id: d.categoryId,
    responsible_user_id: d.responsibleUserId,
    created_by: session.userId,
  });
  if (error) return failure(errorMessage(error));

  revalidatePath('/transacoes');
  return success(undefined);
}

export async function setRecurringRuleActive(id: string, active: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from('recurring_rules').update({ active }).eq('id', id);
  if (error) return failure(errorMessage(error));
  revalidatePath('/transacoes');
  return success(undefined);
}

export async function deleteRecurringRule(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from('recurring_rules').delete().eq('id', id);
  if (error) return failure(errorMessage(error));
  revalidatePath('/transacoes');
  return success(undefined);
}

/** Pula a próxima ocorrência da regra (avança next_occurrence). */
export async function skipNextOccurrence(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: rule, error: readError } = await supabase
    .from('recurring_rules')
    .select('next_occurrence, frequency, interval_count')
    .eq('id', id)
    .single();
  if (readError) return failure(errorMessage(readError));

  const next = nextOccurrence(rule.next_occurrence, rule.frequency, rule.interval_count);
  const { error } = await supabase.from('recurring_rules').update({ next_occurrence: next }).eq('id', id);
  if (error) return failure(errorMessage(error));

  revalidatePath('/transacoes');
  return success(undefined);
}
