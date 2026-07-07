'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { errorMessage, failure, success, zodFailure } from '@/features/shared/action-utils';
import type { ActionResult } from '@/core/types';
import { categorySchema, categoryUpdateSchema, mergeCategoriesSchema } from './schemas';

function revalidate() {
  revalidatePath('/configuracoes/categorias');
  revalidatePath('/transacoes');
  revalidatePath('/orcamentos');
  revalidatePath('/dashboard');
}

export async function createCategory(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const session = await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('categories')
    .insert({
      household_id: session.householdId,
      name: parsed.data.name,
      kind: parsed.data.kind,
      color: parsed.data.color,
      parent_id: parsed.data.parentId,
    })
    .select('id')
    .single();
  if (error) return failure(errorMessage(error));

  revalidate();
  return success({ id: data.id });
}

export async function updateCategory(input: unknown): Promise<ActionResult> {
  const parsed = categoryUpdateSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);
  const { id, ...f } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from('categories')
    .update({
      ...(f.name !== undefined && { name: f.name }),
      ...(f.color !== undefined && { color: f.color }),
      ...(f.parentId !== undefined && { parent_id: f.parentId }),
    })
    .eq('id', id);
  if (error) return failure(errorMessage(error));

  revalidate();
  return success(undefined);
}

export async function setCategoryArchived(id: string, archived: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from('categories')
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) return failure(errorMessage(error));

  revalidate();
  return success(undefined);
}

/**
 * Mescla a categoria origem na destino: recategoriza transações, orçamentos
 * e regras, depois arquiva a origem.
 */
export async function mergeCategories(input: unknown): Promise<ActionResult> {
  const parsed = mergeCategoriesSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);
  const { sourceId, targetId } = parsed.data;
  if (sourceId === targetId) return failure('Escolha categorias diferentes.');

  const supabase = await createClient();

  const { error: txError } = await supabase
    .from('transactions')
    .update({ category_id: targetId })
    .eq('category_id', sourceId);
  if (txError) return failure(errorMessage(txError));

  await supabase.from('categorization_rules').update({ category_id: targetId }).eq('category_id', sourceId);
  await supabase.from('recurring_rules').update({ category_id: targetId }).eq('category_id', sourceId);
  // Orçamentos da origem são removidos (o destino pode já ter orçamento no mês)
  await supabase.from('budgets').delete().eq('category_id', sourceId);

  const { error: archiveError } = await supabase
    .from('categories')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', sourceId);
  if (archiveError) return failure(errorMessage(archiveError));

  revalidate();
  return success(undefined);
}
