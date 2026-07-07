'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { errorMessage, failure, success, zodFailure } from '@/features/shared/action-utils';
import type { ActionResult } from '@/core/types';
import { accountSchema, accountUpdateSchema } from './schemas';

export async function createAccount(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const session = await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('accounts')
    .insert({
      household_id: session.householdId,
      name: parsed.data.name,
      type: parsed.data.type,
      institution_id: parsed.data.institutionId,
      initial_balance_cents: parsed.data.initialBalanceCents,
      owner_user_id: parsed.data.ownerUserId,
      color: parsed.data.color,
    })
    .select('id')
    .single();
  if (error) return failure(errorMessage(error));

  revalidatePath('/contas');
  revalidatePath('/dashboard');
  return success({ id: data.id });
}

export async function updateAccount(input: unknown): Promise<ActionResult> {
  const parsed = accountUpdateSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);
  const { id, ...fields } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from('accounts')
    .update({
      ...(fields.name !== undefined && { name: fields.name }),
      ...(fields.type !== undefined && { type: fields.type }),
      ...(fields.institutionId !== undefined && { institution_id: fields.institutionId }),
      ...(fields.initialBalanceCents !== undefined && { initial_balance_cents: fields.initialBalanceCents }),
      ...(fields.ownerUserId !== undefined && { owner_user_id: fields.ownerUserId }),
      ...(fields.color !== undefined && { color: fields.color }),
    })
    .eq('id', id);
  if (error) return failure(errorMessage(error));

  revalidatePath('/contas');
  revalidatePath(`/contas/${id}`);
  revalidatePath('/dashboard');
  return success(undefined);
}

export async function setAccountArchived(id: string, archived: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from('accounts')
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) return failure(errorMessage(error));

  revalidatePath('/contas');
  revalidatePath('/dashboard');
  return success(undefined);
}
