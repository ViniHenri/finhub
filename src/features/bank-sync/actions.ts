'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createPluggyClient, isPluggyConfigured } from '@/lib/pluggy';
import { requireSession } from '@/features/shared/session';
import { errorMessage, failure, success, zodFailure } from '@/features/shared/action-utils';
import { normalizeCardName } from '@/core/bank-sync';
import type { ActionResult } from '@/core/types';
import { syncPluggyLinks, type LinkSyncResult } from './service';

const PATH = '/configuracoes/integracoes';

// destino codificado como "account:<uuid>" ou "card:<uuid>"
const targetSchema = z
  .string()
  .regex(/^(account|card):[0-9a-f-]{36}$/i, 'Escolha a conta ou o cartão do FinHub')
  .transform((t) => {
    const [kind, id] = t.split(':');
    return kind === 'card' ? { account_id: null, card_id: id } : { account_id: id, card_id: null };
  });

export interface DiscoveredAccount {
  id: string;
  label: string;
  kind: 'account' | 'card';
}

/** Lista as contas de um item (banco) conectado no Meu Pluggy. */
export async function discoverPluggyAccounts(itemId: string): Promise<ActionResult<DiscoveredAccount[]>> {
  const parsed = z.string().trim().uuid('Item ID inválido — copie o UUID do Dashboard do Pluggy').safeParse(itemId);
  if (!parsed.success) return zodFailure(parsed.error);
  if (!isPluggyConfigured()) return failure('Configure PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET nas variáveis de ambiente.');
  await requireSession();

  try {
    const client = await createPluggyClient();
    const accounts = await client.accounts(parsed.data);
    return success(
      accounts.map((a) => ({
        id: a.id,
        kind: a.type === 'CREDIT' ? ('card' as const) : ('account' as const),
        label: [a.marketingName || a.name, a.number ? `•••${a.number.slice(-4)}` : null, a.type === 'CREDIT' ? '(cartão)' : '(conta)']
          .filter(Boolean)
          .join(' '),
      })),
    );
  } catch (err) {
    return failure(errorMessage(err));
  }
}

export async function linkPluggyAccount(input: unknown): Promise<ActionResult> {
  const parsed = z
    .object({ pluggyAccountId: z.string().uuid(), label: z.string().trim().min(1).max(120), target: targetSchema })
    .safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);
  return saveLink('pluggy', parsed.data.pluggyAccountId, parsed.data.label, parsed.data.target);
}

export async function linkApplePayCard(input: unknown): Promise<ActionResult> {
  const parsed = z
    .object({ cardName: z.string().trim().min(2, 'Digite o nome do cartão como aparece na Carteira').max(120), target: targetSchema })
    .safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);
  const key = normalizeCardName(parsed.data.cardName);
  if (!key) return failure('Nome do cartão inválido.');
  return saveLink('apple_pay', key, parsed.data.cardName, parsed.data.target);
}

async function saveLink(
  provider: 'pluggy' | 'apple_pay',
  externalId: string,
  label: string,
  target: { account_id: string | null; card_id: string | null },
): Promise<ActionResult> {
  const session = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from('bank_links').upsert(
    {
      household_id: session.householdId,
      provider,
      external_id: externalId,
      label,
      ...target,
      created_by: session.userId,
    },
    { onConflict: 'household_id,provider,external_id' },
  );
  if (error) return failure(errorMessage(error));
  revalidatePath(PATH);
  return success(undefined);
}

export async function deleteBankLink(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from('bank_links').delete().eq('id', id);
  if (error) return failure(errorMessage(error));
  revalidatePath(PATH);
  return success(undefined);
}

/** "Sincronizar agora": mesma rotina do cron, só para o household da sessão (com RLS). */
export async function syncBankNow(): Promise<ActionResult<LinkSyncResult[]>> {
  if (!isPluggyConfigured()) return failure('Configure PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET nas variáveis de ambiente.');
  const session = await requireSession();
  const supabase = await createClient();
  try {
    const results = await syncPluggyLinks(supabase, { householdId: session.householdId });
    revalidatePath(PATH);
    revalidatePath('/transacoes');
    revalidatePath('/dashboard');
    return success(results);
  } catch (err) {
    return failure(errorMessage(err));
  }
}
