import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { isPluggyConfigured } from '@/lib/pluggy';
import { listAccounts } from '@/features/accounts/queries';
import { listCards } from '@/features/cards/queries';
import { requireSession } from '@/features/shared/session';
import {
  IntegrationsManager, type LinkRow, type TargetOption,
} from '@/features/bank-sync/components/integrations-manager';

export const metadata: Metadata = { title: 'Integrações' };

export default async function IntegrationsSettingsPage() {
  const session = await requireSession();
  const supabase = await createClient();

  const [{ data: links }, accounts, cards] = await Promise.all([
    supabase
      .from('bank_links')
      .select('id, provider, label, account_id, card_id, last_synced_at, last_error')
      .eq('household_id', session.householdId)
      .order('created_at'),
    listAccounts(),
    listCards(),
  ]);

  const targets: TargetOption[] = [
    ...accounts.map((a) => ({ value: `account:${a.id}`, label: `Conta · ${a.name}`, kind: 'account' as const })),
    ...cards.map((c) => ({ value: `card:${c.id}`, label: `Cartão · ${c.name}`, kind: 'card' as const })),
  ];
  const nameOf = (accountId: string | null, cardId: string | null) =>
    (accountId ? accounts.find((a) => a.id === accountId)?.name : cards.find((c) => c.id === cardId)?.name) ?? '—';

  const rows: LinkRow[] = (links ?? []).map((l) => ({
    id: l.id,
    provider: l.provider,
    label: l.label,
    targetName: nameOf(l.account_id, l.card_id),
    lastSyncedAt: l.last_synced_at,
    lastError: l.last_error,
  }));

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://seu-dominio';

  return (
    <IntegrationsManager
      links={rows}
      targets={targets}
      pluggyConfigured={isPluggyConfigured()}
      shortcutConfigured={Boolean(process.env.SHORTCUT_SECRET)}
      shortcutUrl={`${siteUrl.replace(/\/$/, '')}/api/webhooks/apple-pay`}
    />
  );
}
