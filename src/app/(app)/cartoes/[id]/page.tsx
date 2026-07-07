import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, ChevronLeft, ChevronRight, CreditCard, Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { addMonths, diffDays, formatDateBR, formatMonthLabel, monthStart, todayISO } from '@/core/dates';
import { invoiceCycle, resolveReferenceMonth } from '@/core/invoices';
import { formatBRL, percent } from '@/core/money';
import { listAccounts } from '@/features/accounts/queries';
import { getCard, listInvoices } from '@/features/cards/queries';
import { PayInvoiceDialog } from '@/features/cards/components/pay-invoice-dialog';
import { ReopenInvoiceButton } from '@/features/cards/components/reopen-invoice-button';
import { listInvoiceTransactions } from '@/features/transactions/queries';
import { EmptyState } from '@/features/shared/components/empty-state';

export const metadata: Metadata = { title: 'Cartão' };

export default async function CardDetailPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await props.params;
  const sp = await props.searchParams;

  const card = await getCard(id);
  if (!card) notFound();

  const today = todayISO();
  const currentRef = resolveReferenceMonth(today, card.closingDay);
  const f = typeof sp.f === 'string' && /^\d{4}-\d{2}$/.test(sp.f) ? `${sp.f}-01` : currentRef;
  const refMonth = monthStart(f);

  const [invoices, accounts] = await Promise.all([listInvoices(card.id), listAccounts()]);
  const invoice = invoices.find((i) => i.referenceMonth === refMonth) ?? null;
  const cycle = invoice
    ? { referenceMonth: invoice.referenceMonth, closingDate: invoice.closingDate, dueDate: invoice.dueDate }
    : invoiceCycle(refMonth, card.closingDay, card.dueDay);
  const transactions = invoice ? await listInvoiceTransactions(invoice.id) : [];

  const status: 'open' | 'closed' | 'paid' = invoice?.status ?? (cycle.closingDate < today ? 'closed' : 'open');
  const total = invoice?.totalCents ?? 0;
  const daysToClose = diffDays(today, cycle.closingDate);
  const daysToDue = diffDays(today, cycle.dueDate);
  const usage = percent(card.usedLimitCents, card.limitCents);

  const nav = (month: string) => `/cartoes/${card.id}?f=${month.slice(0, 7)}`;

  return (
    <div className="mx-auto max-w-3xl">
      {/* cabeçalho do cartão */}
      <div className="mb-6 flex items-center gap-3">
        <span
          className="flex size-10 items-center justify-center rounded-lg text-white"
          style={{ backgroundColor: card.color ?? card.institution?.color ?? '#8b8b8b' }}
        >
          <CreditCard className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold tracking-tight">{card.name}</h1>
          <p className="text-sm text-muted-foreground">
            Fecha dia {card.closingDay} · vence dia {card.dueDay}
          </p>
        </div>
        {card.limitCents > 0 && (
          <div className="hidden w-48 space-y-1 sm:block">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Limite</span>
              <span className="tabular-nums">
                {formatBRL(card.limitCents - card.usedLimitCents)} livre
              </span>
            </div>
            <Progress value={Math.min(100, usage * 100)} />
          </div>
        )}
      </div>

      {/* navegador de fatura */}
      <div className="rounded-lg border bg-card">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <Button asChild variant="ghost" size="icon" aria-label="Fatura anterior">
            <Link href={nav(addMonths(refMonth, -1))}><ChevronLeft className="size-4" /></Link>
          </Button>
          <div className="text-center">
            <p className="text-sm font-medium capitalize">Fatura de {formatMonthLabel(refMonth)}</p>
            <p className="text-xs text-muted-foreground">
              {status === 'open' && daysToClose >= 0 && `fecha em ${daysToClose} dia${daysToClose === 1 ? '' : 's'} (${formatDateBR(cycle.closingDate)})`}
              {status === 'closed' && daysToDue >= 0 && `fechada · vence em ${daysToDue} dia${daysToDue === 1 ? '' : 's'} (${formatDateBR(cycle.dueDate)})`}
              {status === 'closed' && daysToDue < 0 && `fechada · venceu ${formatDateBR(cycle.dueDate)}`}
              {status === 'paid' && invoice?.paidAt && `paga em ${formatDateBR(invoice.paidAt.slice(0, 10))}`}
            </p>
          </div>
          <Button asChild variant="ghost" size="icon" aria-label="Próxima fatura">
            <Link href={nav(addMonths(refMonth, 1))}><ChevronRight className="size-4" /></Link>
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div>
            <p className="text-2xl font-semibold tabular-nums">{formatBRL(total)}</p>
            <div className="mt-0.5">
              {status === 'paid' ? (
                <Badge className="gap-1 bg-income text-white"><CheckCircle2 className="size-3" /> Paga</Badge>
              ) : status === 'closed' ? (
                <Badge variant="secondary" className="gap-1"><Lock className="size-3" /> Fechada</Badge>
              ) : (
                <Badge variant="outline">Aberta</Badge>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            {invoice && status !== 'paid' && total > 0 && (
              <PayInvoiceDialog
                invoice={invoice}
                accounts={accounts}
                defaultAccountId={card.paymentAccountId}
                trigger={<Button size="sm">Pagar fatura</Button>}
              />
            )}
            {invoice && status === 'paid' && <ReopenInvoiceButton invoiceId={invoice.id} />}
          </div>
        </div>

        {transactions.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            Nenhum lançamento nesta fatura.
          </div>
        ) : (
          <ul className="divide-y">
            {transactions.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-2.5">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: t.category?.color ?? 'var(--border)' }}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    {t.description}
                    {t.installment && (
                      <span className="ml-1.5 text-xs text-muted-foreground">
                        {t.installment.number}/{t.installment.total}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateBR(t.date)} · {t.category?.name ?? 'Sem categoria'}
                  </p>
                </div>
                <span className={`text-sm font-medium tabular-nums ${t.type === 'income' ? 'text-income' : ''}`}>
                  {t.type === 'income' ? `+${formatBRL(t.amountCents)}` : formatBRL(t.amountCents)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {invoices.length === 0 && (
        <div className="mt-6">
          <EmptyState
            icon={CreditCard}
            title="Nenhuma fatura ainda"
            description="Registre uma despesa neste cartão e a fatura correta é criada automaticamente."
          />
        </div>
      )}
    </div>
  );
}
