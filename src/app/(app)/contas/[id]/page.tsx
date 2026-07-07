import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Landmark } from 'lucide-react';
import { formatBRL } from '@/core/money';
import { getAccount, listAccounts, listInstitutions } from '@/features/accounts/queries';
import { AccountRowMenu } from '@/features/accounts/components/account-row-menu';
import { listCards } from '@/features/cards/queries';
import { listCategories } from '@/features/categories/queries';
import { listTags, listTransactions } from '@/features/transactions/queries';
import { TransactionsTable } from '@/features/transactions/components/transactions-table';
import { EmptyState } from '@/features/shared/components/empty-state';
import { monthRange, resolveMonth } from '@/features/shared/period';
import { requireSession } from '@/features/shared/session';

export const metadata: Metadata = { title: 'Conta' };

export default async function AccountDetailPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const month = resolveMonth(sp.m);
  const { from, to } = monthRange(month);

  const account = await getAccount(id);
  if (!account) notFound();

  const [session, accounts, cards, categories, tags, institutions, result] = await Promise.all([
    requireSession(),
    listAccounts(),
    listCards(),
    listCategories(),
    listTags(),
    listInstitutions(),
    listTransactions({ from, to, accountId: id }),
  ]);

  const dialogData = { accounts, cards, categories, members: session.members, tags };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex items-center gap-3">
        <span
          className="flex size-10 items-center justify-center rounded-lg text-white"
          style={{ backgroundColor: account.color ?? account.institution?.color ?? '#8b8b8b' }}
        >
          <Landmark className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold tracking-tight">{account.name}</h1>
          <p className="text-sm text-muted-foreground">
            {account.institution?.name ?? 'Sem instituição'}
            {account.archived && ' · arquivada'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Saldo atual</p>
          <p className={`text-xl font-semibold tabular-nums ${account.balanceCents < 0 ? 'text-expense' : ''}`}>
            {formatBRL(account.balanceCents)}
          </p>
        </div>
        <AccountRowMenu account={account} institutions={institutions} members={session.members} />
      </div>

      <h2 className="mb-3 text-sm font-medium text-muted-foreground">Extrato do mês</h2>
      {result.transactions.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="Sem movimentações neste mês"
          description="Os lançamentos desta conta aparecem aqui. Use o seletor de mês no topo para navegar."
        />
      ) : (
        <>
          <TransactionsTable
            transactions={result.transactions}
            dialogData={dialogData}
            members={session.members}
          />
          <div className="mt-3 flex justify-end gap-6 px-1 text-sm tabular-nums text-muted-foreground">
            <span>
              Entradas: <span className="font-medium text-income">{formatBRL(result.totals.incomeCents)}</span>
            </span>
            <span>
              Saídas: <span className="font-medium text-expense">{formatBRL(result.totals.expenseCents)}</span>
            </span>
          </div>
        </>
      )}
    </div>
  );
}
