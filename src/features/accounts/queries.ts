import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import type { Account, Institution } from '@/core/types';

function mapInstitution(i: { id: string; slug: string; name: string; color: string | null; logo_url: string | null } | null): Institution | null {
  if (!i) return null;
  return { id: i.id, slug: i.slug, name: i.name, color: i.color, logoUrl: i.logo_url };
}

export async function listInstitutions(): Promise<Institution[]> {
  const supabase = await createClient();
  const { data } = await supabase.from('institutions').select('*').order('name');
  return (data ?? []).map((i) => mapInstitution(i)!) as Institution[];
}

export async function listAccounts(options?: { includeArchived?: boolean }): Promise<Account[]> {
  const session = await requireSession();
  const supabase = await createClient();

  const [{ data: rows }, { data: balances }] = await Promise.all([
    supabase
      .from('accounts')
      .select('*, institutions(*)')
      .eq('household_id', session.householdId)
      .order('display_order')
      .order('created_at'),
    supabase.from('account_balances').select('*').eq('household_id', session.householdId),
  ]);

  const balanceMap = new Map((balances ?? []).map((b) => [b.account_id, b.balance_cents]));

  return (rows ?? [])
    .filter((a) => options?.includeArchived || !a.archived_at)
    .map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      institution: mapInstitution(a.institutions as never),
      ownerUserId: a.owner_user_id,
      initialBalanceCents: a.initial_balance_cents,
      balanceCents: balanceMap.get(a.id) ?? a.initial_balance_cents,
      currency: a.currency,
      color: a.color,
      icon: a.icon,
      displayOrder: a.display_order,
      archived: a.archived_at !== null,
    }));
}

export async function getAccount(id: string): Promise<Account | null> {
  const accounts = await listAccounts({ includeArchived: true });
  return accounts.find((a) => a.id === id) ?? null;
}
