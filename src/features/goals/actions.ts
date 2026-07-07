'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { errorMessage, failure, success, zodFailure } from '@/features/shared/action-utils';
import type { ActionResult } from '@/core/types';

const goalSchema = z.object({
  name: z.string().trim().min(1, 'Dê um nome à meta').max(60),
  targetAmountCents: z.number().int().positive('Valor deve ser positivo'),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  color: z.string().nullable(),
});

function revalidate() {
  revalidatePath('/metas');
  revalidatePath('/dashboard');
}

export async function createGoal(input: unknown): Promise<ActionResult> {
  const parsed = goalSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const session = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from('goals').insert({
    household_id: session.householdId,
    name: parsed.data.name,
    target_amount_cents: parsed.data.targetAmountCents,
    target_date: parsed.data.targetDate,
    color: parsed.data.color,
  });
  if (error) return failure(errorMessage(error));

  revalidate();
  return success(undefined);
}

export async function updateGoal(input: unknown): Promise<ActionResult> {
  const parsed = goalSchema.partial().extend({ id: z.string().uuid() }).safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);
  const { id, ...f } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from('goals')
    .update({
      ...(f.name !== undefined && { name: f.name }),
      ...(f.targetAmountCents !== undefined && { target_amount_cents: f.targetAmountCents }),
      ...(f.targetDate !== undefined && { target_date: f.targetDate }),
      ...(f.color !== undefined && { color: f.color }),
    })
    .eq('id', id);
  if (error) return failure(errorMessage(error));

  revalidate();
  return success(undefined);
}

export async function archiveGoal(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from('goals')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id);
  if (error) return failure(errorMessage(error));

  revalidate();
  return success(undefined);
}

/** Aporte (positivo) ou resgate (negativo). */
export async function addContribution(input: unknown): Promise<ActionResult> {
  const parsed = z
    .object({
      goalId: z.string().uuid(),
      amountCents: z.number().int().refine((v) => v !== 0, 'Valor não pode ser zero'),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    })
    .safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const session = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from('goal_contributions').insert({
    household_id: session.householdId,
    goal_id: parsed.data.goalId,
    amount_cents: parsed.data.amountCents,
    date: parsed.data.date,
  });
  if (error) return failure(errorMessage(error));

  revalidate();
  return success(undefined);
}
