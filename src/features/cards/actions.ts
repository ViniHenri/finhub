'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { errorMessage, failure, success, zodFailure } from '@/features/shared/action-utils';
import type { ActionResult } from '@/core/types';
import { cardSchema, cardUpdateSchema } from './schemas';

export async function createCard(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = cardSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const session = await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('credit_cards')
    .insert({
      household_id: session.householdId,
      name: parsed.data.name,
      institution_id: parsed.data.institutionId,
      payment_account_id: parsed.data.paymentAccountId,
      owner_user_id: parsed.data.ownerUserId,
      limit_cents: parsed.data.limitCents,
      closing_day: parsed.data.closingDay,
      due_day: parsed.data.dueDay,
      color: parsed.data.color,
    })
    .select('id')
    .single();
  if (error) return failure(errorMessage(error));

  revalidatePath('/cartoes');
  return success({ id: data.id });
}

export async function updateCard(input: unknown): Promise<ActionResult> {
  const parsed = cardUpdateSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);
  const { id, ...f } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from('credit_cards')
    .update({
      ...(f.name !== undefined && { name: f.name }),
      ...(f.institutionId !== undefined && { institution_id: f.institutionId }),
      ...(f.paymentAccountId !== undefined && { payment_account_id: f.paymentAccountId }),
      ...(f.ownerUserId !== undefined && { owner_user_id: f.ownerUserId }),
      ...(f.limitCents !== undefined && { limit_cents: f.limitCents }),
      ...(f.closingDay !== undefined && { closing_day: f.closingDay }),
      ...(f.dueDay !== undefined && { due_day: f.dueDay }),
      ...(f.color !== undefined && { color: f.color }),
    })
    .eq('id', id);
  if (error) return failure(errorMessage(error));

  revalidatePath('/cartoes');
  revalidatePath(`/cartoes/${id}`);
  return success(undefined);
}

export async function setCardArchived(id: string, archived: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from('credit_cards')
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) return failure(errorMessage(error));

  revalidatePath('/cartoes');
  return success(undefined);
}

const payInvoiceSchema = z.object({
  invoiceId: z.string().uuid(),
  accountId: z.string().uuid('Escolha a conta de pagamento'),
  amountCents: z.number().int().positive('Valor deve ser positivo'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function payInvoice(input: unknown): Promise<ActionResult> {
  const parsed = payInvoiceSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc('pay_invoice', {
    p_invoice_id: parsed.data.invoiceId,
    p_account_id: parsed.data.accountId,
    p_amount_cents: parsed.data.amountCents,
    p_date: parsed.data.date,
  });
  if (error) return failure(errorMessage(error));

  revalidatePath('/cartoes');
  revalidatePath('/contas');
  revalidatePath('/dashboard');
  revalidatePath('/transacoes');
  return success(undefined);
}

export async function reopenInvoice(invoiceId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('reopen_invoice', { p_invoice_id: invoiceId });
  if (error) return failure(errorMessage(error));

  revalidatePath('/cartoes');
  revalidatePath('/transacoes');
  return success(undefined);
}
