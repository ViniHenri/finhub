'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { errorMessage, failure, success, zodFailure } from '@/features/shared/action-utils';
import { addMonths, monthStart } from '@/core/dates';
import type { ActionResult } from '@/core/types';

function revalidate() {
  revalidatePath('/orcamentos');
  revalidatePath('/dashboard');
}

export async function upsertBudget(input: unknown): Promise<ActionResult> {
  const parsed = z
    .object({
      categoryId: z.string().uuid(),
      month: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      amountCents: z.number().int().positive('Valor deve ser positivo'),
    })
    .safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const session = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from('budgets').upsert(
    {
      household_id: session.householdId,
      category_id: parsed.data.categoryId,
      month: monthStart(parsed.data.month),
      amount_cents: parsed.data.amountCents,
    },
    { onConflict: 'household_id,category_id,month' },
  );
  if (error) return failure(errorMessage(error));

  revalidate();
  return success(undefined);
}

export async function deleteBudget(categoryId: string, month: string): Promise<ActionResult> {
  const session = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase
    .from('budgets')
    .delete()
    .eq('household_id', session.householdId)
    .eq('category_id', categoryId)
    .eq('month', monthStart(month));
  if (error) return failure(errorMessage(error));

  revalidate();
  return success(undefined);
}

/** Copia os orçamentos do mês anterior para o mês dado (sem sobrescrever). */
export async function copyBudgetsFromPreviousMonth(month: string): Promise<ActionResult<{ copied: number }>> {
  const session = await requireSession();
  const supabase = await createClient();
  const target = monthStart(month);
  const source = addMonths(target, -1);

  const [{ data: sourceBudgets }, { data: existing }] = await Promise.all([
    supabase
      .from('budgets')
      .select('category_id, amount_cents')
      .eq('household_id', session.householdId)
      .eq('month', source),
    supabase
      .from('budgets')
      .select('category_id')
      .eq('household_id', session.householdId)
      .eq('month', target),
  ]);

  const existingIds = new Set((existing ?? []).map((b) => b.category_id));
  const toInsert = (sourceBudgets ?? [])
    .filter((b) => !existingIds.has(b.category_id))
    .map((b) => ({
      household_id: session.householdId,
      category_id: b.category_id,
      month: target,
      amount_cents: b.amount_cents,
    }));

  if (toInsert.length === 0) return success({ copied: 0 });

  const { error } = await supabase.from('budgets').insert(toInsert);
  if (error) return failure(errorMessage(error));

  revalidate();
  return success({ copied: toInsert.length });
}
