import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { formatBRL } from '@/core/money';
import { listAccounts } from '@/features/accounts/queries';
import { listCards } from '@/features/cards/queries';
import { listCategories } from '@/features/categories/queries';
import {
  listMatchableRules,
  listRecurringRules,
  listTags,
  listTransactions,
} from '@/features/transactions/queries';
import type { TransactionFilters } from '@/features/transactions/schemas';
import { FiltersBar } from '@/features/transactions/components/filters-bar';
import { NewTransactionFromUrl } from '@/features/transactions/components/new-from-url';
import { QuickAddInline } from '@/features/transactions/components/quick-add-inline';
import { RecurringManager } from '@/features/transactions/components/recurring-manager';
import { TransactionsTable } from '@/features/transactions/components/transactions-table';
import { SuggestCategoriesButton } from '@/features/ai/components/suggest-categories-button';
import { EmptyState } from '@/features/shared/components/empty-state';
import { PageHeader } from '@/features/shared/components/page-header';
import { monthRange, resolveMonth } from '@/features/shared/period';
import { requireSession } from '@/features/shared/session';

export const metadata: Metadata = { title: 'Transações' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function str(v: string | string[] | undefined): string | undefined {
  return typeof v === 'string' && v ? v : undefined;
}

export default async function TransactionsPage(props: { searchParams: SearchParams }) {
  const sp = await props.searchParams;
  const month = resolveMonth(sp.m);
  const { from, to } = monthRange(month);

  const src = str(sp.src);
  const filters: TransactionFilters = {
    from,
    to,
    type: str(sp.type) as TransactionFilters['type'],
    accountId: src?.startsWith('acc:') ? src.slice(4) : undefined,
    cardId: src?.startsWith('card:') ? src.slice(5) : undefined,
    categoryId: str(sp.cat),
    responsible: str(sp.resp),
    status: str(sp.status) as TransactionFilters['status'],
    tagId: str(sp.tag),
    q: str(sp.q),
  };

  const [session, accounts, cards, categories, tags, rules, recurringRules, result] =
    await Promise.all([
      requireSession(),
      listAccounts(),
      listCards(),
      listCategories(),
      listTags(),
      listMatchableRules(),
      listRecurringRules(),
      listTransactions(filters),
    ]);

  const dialogData = { accounts, cards, categories, members: session.members, tags };
  const { transactions, totals } = result;
  const uncategorizedCount = transactions.filter(
    (t) => !t.category && (t.type === 'income' || t.type === 'expense'),
  ).length;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Transações"
        actions={
          <>
            <SuggestCategoriesButton month={month} uncategorizedCount={uncategorizedCount} />
            <RecurringManager rules={recurringRules} />
          </>
        }
      />

      <QuickAddInline defaultAccount={accounts[0] ?? null} rules={rules} />

      <Suspense>
        <FiltersBar accounts={accounts} cards={cards} categories={categories} members={session.members} tags={tags} />
      </Suspense>

      {transactions.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="Nenhum lançamento neste recorte"
          description="Ajuste os filtros ou registre um novo lançamento — pela linha rápida acima, pelo botão no topo ou com a tecla N."
        />
      ) : (
        <>
          <TransactionsTable transactions={transactions} dialogData={dialogData} members={session.members} />
          <div className="mt-3 flex flex-wrap items-center justify-end gap-x-6 gap-y-1 px-1 text-sm tabular-nums">
            <span className="text-muted-foreground">
              Entradas: <span className="font-medium text-income">{formatBRL(totals.incomeCents)}</span>
            </span>
            <span className="text-muted-foreground">
              Saídas: <span className="font-medium text-expense">{formatBRL(totals.expenseCents)}</span>
            </span>
            <span className="text-muted-foreground">
              Resultado:{' '}
              <span className={`font-semibold ${totals.netCents >= 0 ? 'text-income' : 'text-expense'}`}>
                {formatBRL(totals.netCents)}
              </span>
            </span>
          </div>
        </>
      )}

      <Suspense>
        <NewTransactionFromUrl data={dialogData} />
      </Suspense>
    </div>
  );
}
