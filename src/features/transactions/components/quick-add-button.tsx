'use client';

import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Member } from '@/core/types';
import { TransactionDialog, type TransactionDialogData } from './transaction-dialog';
import { createClient } from '@/lib/supabase/client';

/**
 * Botão global "Novo lançamento" (topbar) + atalho N.
 * Carrega os dados do formulário sob demanda no primeiro uso (client fetch),
 * para não pesar o layout em toda navegação.
 */
export function QuickAddButton({ members }: { members: Member[] }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<TransactionDialogData | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable;
      if (e.key.toLowerCase() === 'n' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        void openDialog();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  async function openDialog() {
    if (!data) {
      const supabase = createClient();
      const [accounts, cards, categories, tags] = await Promise.all([
        supabase.from('accounts').select('*').is('archived_at', null).order('display_order'),
        supabase.from('credit_cards').select('*').is('archived_at', null).order('display_order'),
        supabase.from('categories').select('*').is('archived_at', null).order('name'),
        supabase.from('tags').select('id, name, color').order('name'),
      ]);
      setData({
        accounts: (accounts.data ?? []).map((a) => ({
          id: a.id, name: a.name, type: a.type, institution: null, ownerUserId: a.owner_user_id,
          initialBalanceCents: a.initial_balance_cents, balanceCents: 0, currency: a.currency,
          color: a.color, icon: a.icon, displayOrder: a.display_order, archived: false,
        })),
        cards: (cards.data ?? []).map((c) => ({
          id: c.id, name: c.name, institution: null, ownerUserId: c.owner_user_id,
          limitCents: c.limit_cents, usedLimitCents: 0, closingDay: c.closing_day, dueDay: c.due_day,
          paymentAccountId: c.payment_account_id, color: c.color, displayOrder: c.display_order, archived: false,
        })),
        categories: (categories.data ?? []).map((c) => ({
          id: c.id, kind: c.kind, name: c.name, parentId: c.parent_id, color: c.color,
          icon: c.icon, isSystem: c.is_system, archived: false,
        })),
        members,
        tags: tags.data ?? [],
      });
    }
    setOpen(true);
  }

  return (
    <>
      <Button size="sm" onClick={() => void openDialog()}>
        <Plus className="size-4" />
        <span className="hidden sm:inline">Novo lançamento</span>
      </Button>
      {data && <TransactionDialog data={data} open={open} onOpenChange={setOpen} />}
    </>
  );
}
