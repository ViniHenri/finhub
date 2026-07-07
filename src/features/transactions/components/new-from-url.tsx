'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { TransactionDialog, type TransactionDialogData } from './transaction-dialog';

/** Abre o modal de lançamento quando a URL traz ?new=expense|income|transfer (⌘K). */
export function NewTransactionFromUrl({ data }: { data: TransactionDialogData }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // aberto ⇔ o param existe na URL: sem estado local, sem effects
  const requested = searchParams.get('new');
  const tab = requested === 'income' || requested === 'transfer' ? requested : 'expense';

  function onOpenChange(next: boolean) {
    if (!next) {
      const params = new URLSearchParams(searchParams);
      params.delete('new');
      router.replace(`${pathname}${params.size ? `?${params}` : ''}`);
    }
  }

  if (!requested) return null;
  return <TransactionDialog data={data} open onOpenChange={onOpenChange} initialTab={tab} />;
}
