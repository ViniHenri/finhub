import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowDownLeft, ArrowUpRight, CalendarClock, CreditCard, Flag, Landmark, PieChart, Scale, Wallet,
} from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { formatDateBR } from '@/core/dates';
import { formatBRL, percent, sumCents } from '@/core/money';
import { listAccounts } from '@/features/accounts/queries';
import { listCards } from '@/features/cards/queries';
import { getDashboardData } from '@/features/dashboard/queries';
import { CashflowChart } from '@/features/dashboard/components/cashflow-chart';
import { CategoryDonut } from '@/features/dashboard/components/category-donut';
import { MarkPaidButton } from '@/features/dashboard/components/mark-paid-button';
import { resolveMonth } from '@/features/shared/period';

export const metadata: Metadata = { title: 'Dashboard' };

function Delta({ current, previous, invert = false }: { current: number; previous: number; invert?: boolean }) {
  if (previous === 0) return null;
  const change = (current - previous) / previous;
  const good = invert ? change <= 0 : change >= 0;
  return (
    <span className={`text-xs font-medium tabular-nums ${good ? 'text-income' : 'text-expense'}`}>
      {change >= 0 ? '+' : ''}
      {(change * 100).toFixed(0)}% vs mês anterior
    </span>
  );
}

function Widget({
  title,
  icon: Icon,
  children,
  href,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  href?: string;
}) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <Icon className="size-4 text-muted-foreground" /> {title}
        </h2>
        {href && (
          <Link href={href} className="text-xs text-muted-foreground hover:text-foreground">
            ver tudo →
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export default async function DashboardPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await props.searchParams;
  const month = resolveMonth(sp.m);

  const [data, accounts, cards] = await Promise.all([
    getDashboardData(month),
    listAccounts(),
    listCards(),
  ]);

  const totalBalance = sumCents(accounts.map((a) => a.balanceCents));
  const net = data.monthIncomeCents - data.monthExpenseCents;
  const prevNet = data.prevIncomeCents - data.prevExpenseCents;

  const kpis = [
    { label: 'Saldo consolidado', value: totalBalance, icon: Wallet, delta: null },
    {
      label: 'Receitas do mês',
      value: data.monthIncomeCents,
      icon: ArrowUpRight,
      delta: <Delta current={data.monthIncomeCents} previous={data.prevIncomeCents} />,
      className: 'text-income',
    },
    {
      label: 'Despesas do mês',
      value: data.monthExpenseCents,
      icon: ArrowDownLeft,
      delta: <Delta current={data.monthExpenseCents} previous={data.prevExpenseCents} invert />,
      className: 'text-expense',
    },
    {
      label: 'Resultado do mês',
      value: net,
      icon: Scale,
      delta: <Delta current={net} previous={prevNet} />,
      className: net < 0 ? 'text-expense' : '',
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-lg border bg-card p-4">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <kpi.icon className="size-3.5" /> {kpi.label}
            </p>
            <p className={`mt-1 text-2xl font-semibold tabular-nums ${kpi.className ?? ''}`}>
              {formatBRL(kpi.value)}
            </p>
            {kpi.delta}
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Widget title="Fluxo de caixa" icon={Scale} href="/relatorios">
          <CashflowChart data={data.cashFlow} />
        </Widget>

        <Widget title="Gastos por categoria" icon={PieChart} href="/relatorios?tab=categorias">
          {data.categories.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Sem despesas neste mês ainda.
            </p>
          ) : (
            <CategoryDonut categories={data.categories} />
          )}
        </Widget>

        <Widget title="A vencer" icon={CalendarClock} href="/transacoes?status=pending">
          {data.upcoming.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nada a vencer. 🎉</p>
          ) : (
            <ul className="divide-y">
              {data.upcoming.slice(0, 6).map((due) => (
                <li key={`${due.kind}-${due.id}`} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{due.description}</p>
                    <p className={`text-xs ${due.overdue ? 'font-medium text-expense' : 'text-muted-foreground'}`}>
                      {due.overdue ? 'venceu ' : 'vence '}
                      {formatDateBR(due.dueDate)}
                    </p>
                  </div>
                  <span className="text-sm font-medium tabular-nums">{formatBRL(due.amountCents)}</span>
                  {due.kind === 'transaction' ? (
                    <MarkPaidButton transactionId={due.id} />
                  ) : (
                    <Link href="/cartoes" className="text-xs text-muted-foreground hover:text-foreground">
                      fatura →
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Widget>

        <Widget title="Contas" icon={Landmark} href="/contas">
          {accounts.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma conta.</p>
          ) : (
            <ul className="divide-y">
              {accounts.slice(0, 5).map((account) => (
                <li key={account.id} className="flex items-center gap-3 py-2">
                  <span
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: account.color ?? account.institution?.color ?? '#8b8b8b' }}
                  />
                  <Link href={`/contas/${account.id}`} className="min-w-0 flex-1 truncate text-sm hover:underline">
                    {account.name}
                  </Link>
                  <span className={`text-sm font-medium tabular-nums ${account.balanceCents < 0 ? 'text-expense' : ''}`}>
                    {formatBRL(account.balanceCents)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Widget>

        <Widget title="Faturas" icon={CreditCard} href="/cartoes">
          {cards.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nenhum cartão.</p>
          ) : (
            <ul className="space-y-3">
              {cards.slice(0, 4).map((card) => {
                const usage = percent(card.usedLimitCents, card.limitCents);
                return (
                  <li key={card.id}>
                    <div className="flex items-center justify-between text-sm">
                      <Link href={`/cartoes/${card.id}`} className="truncate hover:underline">
                        {card.name}
                      </Link>
                      <span className="font-medium tabular-nums">{formatBRL(card.usedLimitCents)}</span>
                    </div>
                    {card.limitCents > 0 && (
                      <Progress value={Math.min(100, usage * 100)} className="mt-1 h-1.5" />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Widget>

        <Widget title="Orçamentos e metas" icon={Flag} href="/orcamentos">
          {data.budgets.length === 0 && data.goals.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Defina orçamentos por categoria e metas de economia.
            </p>
          ) : (
            <div className="space-y-3">
              {data.budgets.slice(0, 3).map((budget) => {
                const usage = percent(budget.spentCents, budget.amountCents);
                return (
                  <div key={budget.categoryId}>
                    <div className="flex justify-between text-sm">
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-full" style={{ backgroundColor: budget.categoryColor }} />
                        {budget.categoryName}
                      </span>
                      <span className={`tabular-nums text-xs ${usage > 1 ? 'font-medium text-expense' : usage >= 0.8 ? 'text-pending' : 'text-muted-foreground'}`}>
                        {formatBRL(budget.spentCents)} / {formatBRL(budget.amountCents)}
                      </span>
                    </div>
                    <Progress
                      value={Math.min(100, usage * 100)}
                      className={`mt-1 h-1.5 ${usage > 1 ? '[&>[data-slot=progress-indicator]]:bg-expense' : usage >= 0.8 ? '[&>[data-slot=progress-indicator]]:bg-pending' : ''}`}
                    />
                  </div>
                );
              })}
              {data.goals.slice(0, 2).map((goal) => {
                const progress = percent(goal.currentCents, goal.targetCents);
                return (
                  <div key={goal.id}>
                    <div className="flex justify-between text-sm">
                      <span className="flex items-center gap-1.5">
                        <Flag className="size-3 text-muted-foreground" /> {goal.name}
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {(progress * 100).toFixed(0)}%
                      </span>
                    </div>
                    <Progress value={Math.min(100, progress * 100)} className="mt-1 h-1.5" />
                  </div>
                );
              })}
            </div>
          )}
        </Widget>
      </div>
    </div>
  );
}
