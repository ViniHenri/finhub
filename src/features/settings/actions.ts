'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { errorMessage, failure, success, zodFailure } from '@/features/shared/action-utils';
import type { ActionResult } from '@/core/types';

export async function updateProfile(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ fullName: z.string().trim().min(2, 'Informe seu nome') }).safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const session = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase
    .from('profiles')
    .update({ full_name: parsed.data.fullName })
    .eq('id', session.userId);
  if (error) return failure(errorMessage(error));

  revalidatePath('/', 'layout');
  return success(undefined);
}

export async function renameHousehold(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ name: z.string().trim().min(1, 'Informe o nome') }).safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const session = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase
    .from('households')
    .update({ name: parsed.data.name })
    .eq('id', session.householdId);
  if (error) return failure(errorMessage(error));

  revalidatePath('/', 'layout');
  return success(undefined);
}

export async function addMemberByEmail(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ email: z.string().email('E-mail inválido') }).safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const session = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.rpc('add_member_by_email', {
    p_household: session.householdId,
    p_email: parsed.data.email,
  });
  if (error) return failure(errorMessage(error));

  revalidatePath('/configuracoes/familia');
  return success(undefined);
}

export async function removeMember(userId: string): Promise<ActionResult> {
  const session = await requireSession();
  if (userId === session.userId) return failure('Você não pode remover a si mesmo.');

  const supabase = await createClient();
  const { error } = await supabase
    .from('household_members')
    .delete()
    .eq('household_id', session.householdId)
    .eq('user_id', userId);
  if (error) return failure(errorMessage(error));

  revalidatePath('/configuracoes/familia');
  return success(undefined);
}
