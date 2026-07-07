import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import type { CardInvoice, CreditCard, Institution } from '@/core/types';

function mapInstitution(i: { id: string; slug: string; name: string; color: string | null; logo_url: string | null } | null): Institution | null {
  if (!i) return null;
  return { id: i.id, slug: i.slug, name: i.name, color: i.color, logoUrl: i.logo_url };
}

export async function listCards(options?: { includeArchived?: boolean }): Promise<CreditCard[]> {
  const session = await requireSession();
  const supabase = await createClient();

  const [{ data: rows }, { data: usage }] = await Promise.all([
    supabase
      .from('credit_cards')
      .select('*, institutions(*)')
      .eq('household_id', session.householdId)
      .order('display_order')
      .order('created_at'),
    supabase.from('card_used_limits').select('*').eq('household_id', session.householdId),
  ]);

  const usedMap = new Map((usage ?? []).map((u) => [u.card_id, u.used_cents]));

  return (rows ?? [])
    .filter((c) => options?.includeArchived || !c.archived_at)
    .map((c) => ({
      id: c.id,
      name: c.name,
      institution: mapInstitution(c.institutions as never),
      ownerUserId: c.owner_user_id,
      limitCents: c.limit_cents,
      usedLimitCents: usedMap.get(c.id) ?? 0,
      closingDay: c.closing_day,
      dueDay: c.due_day,
      paymentAccountId: c.payment_account_id,
      color: c.color,
      displayOrder: c.display_order,
      archived: c.archived_at !== null,
    }));
}

export async function getCard(id: string): Promise<CreditCard | null> {
  const cards = await listCards({ includeArchived: true });
  return cards.find((c) => c.id === id) ?? null;
}

/** Faturas existentes do cartão com total, mais recente primeiro. */
export async function listInvoices(cardId: string): Promise<CardInvoice[]> {
  const session = await requireSession();
  const supabase = await createClient();

  const [{ data: invoices }, { data: totals }] = await Promise.all([
    supabase
      .from('card_invoices')
      .select('*')
      .eq('household_id', session.householdId)
      .eq('card_id', cardId)
      .order('reference_month', { ascending: false }),
    supabase.from('invoice_totals').select('*').eq('household_id', session.householdId),
  ]);

  const totalMap = new Map((totals ?? []).map((t) => [t.invoice_id, t.total_cents]));

  return (invoices ?? []).map((i) => ({
    id: i.id,
    cardId: i.card_id,
    referenceMonth: i.reference_month,
    closingDate: i.closing_date,
    dueDate: i.due_date,
    status: i.status,
    totalCents: totalMap.get(i.id) ?? 0,
    paidAt: i.paid_at,
  }));
}
