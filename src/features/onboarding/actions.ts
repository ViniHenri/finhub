'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { errorMessage, failure, zodFailure } from '@/features/shared/action-utils';
import type { ActionResult } from '@/core/types';

const onboardingSchema = z.object({
  householdName: z.string().trim().min(1, 'Dê um nome ao seu espaço'),
  accountName: z.string().trim().min(1, 'Dê um nome à conta'),
  accountType: z.enum(['checking', 'savings', 'wallet', 'other']),
  initialBalanceCents: z.number().int(),
  institutionId: z.string().uuid().nullable(),
  card: z
    .object({
      name: z.string().trim().min(1),
      limitCents: z.number().int().min(0),
      closingDay: z.number().int().min(1).max(28),
      dueDay: z.number().int().min(1).max(28),
    })
    .nullable(),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;

export async function completeOnboarding(input: unknown): Promise<ActionResult> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const session = await requireSession();
  const supabase = await createClient();
  const data = parsed.data;

  const { error: hhError } = await supabase
    .from('households')
    .update({ name: data.householdName })
    .eq('id', session.householdId);
  if (hhError) return failure(errorMessage(hhError));

  const { data: account, error: accError } = await supabase
    .from('accounts')
    .insert({
      household_id: session.householdId,
      name: data.accountName,
      type: data.accountType,
      initial_balance_cents: data.initialBalanceCents,
      institution_id: data.institutionId,
    })
    .select('id')
    .single();
  if (accError) return failure(errorMessage(accError));

  if (data.card) {
    const { error: cardError } = await supabase.from('credit_cards').insert({
      household_id: session.householdId,
      name: data.card.name,
      limit_cents: data.card.limitCents,
      closing_day: data.card.closingDay,
      due_day: data.card.dueDay,
      payment_account_id: account.id,
    });
    if (cardError) return failure(errorMessage(cardError));
  }

  redirect('/dashboard');
}
