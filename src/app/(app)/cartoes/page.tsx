import type { Metadata } from 'next';
import Link from 'next/link';
import { CreditCard, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { formatBRL, percent } from '@/core/money';
import { listAccounts, listInstitutions } from '@/features/accounts/queries';
import { listCards } from '@/features/cards/queries';
import { CardFormDialog } from '@/features/cards/components/card-form-dialog';
import { CardRowMenu } from '@/features/cards/components/card-row-menu';
import { requireSession } from '@/features/shared/session';
import { PageHeader } from '@/features/shared/components/page-header';
import { EmptyState } from '@/features/shared/components/empty-state';

export const metadata: Metadata = { title: 'Cartões' };

export default async function CardsPage() {
  const [session, cards, accounts, institutions] = await Promise.all([
    requireSession(),
    listCards({ includeArchived: true }),
    listAccounts(),
    listInstitutions(),
  ]);

  const active = cards.filter((c) => !c.archived);
  const archived = cards.filter((c) => c.archived);

  const newButton = (
    <CardFormDialog
      institutions={institutions}
      accounts={accounts}
      members={session.members}
      trigger={
        <Button size="sm">
          <Plus className="size-4" /> Novo cartão
        </Button>
      }
    />
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Cartões" description="Faturas montadas automaticamente pelo ciclo de fechamento." actions={newButton} />

      {active.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="Nenhum cartão cadastrado"
          description="Cadastre seus cartões de crédito para controlar faturas e parcelas."
          action={newButton}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {active.map((card) => {
            const usage = percent(card.usedLimitCents, card.limitCents);
            return (
              <li key={card.id} className="group relative rounded-lg border bg-card p-4 transition-colors hover:bg-accent/40">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/cartoes/${card.id}`} className="min-w-0 flex-1">
                    <span
                      className="mb-3 flex size-9 items-center justify-center rounded-md text-white"
                      style={{ backgroundColor: card.color ?? card.institution?.color ?? '#8b8b8b' }}
                    >
                      <CreditCard className="size-4" />
                    </span>
                    <p className="truncate text-sm font-medium">{card.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Fecha dia {card.closingDay} · vence dia {card.dueDay}
                    </p>
                  </Link>
                  <div className="opacity-0 transition-opacity group-hover:opacity-100">
                    <CardRowMenu card={card} institutions={institutions} accounts={accounts} members={session.members} />
                  </div>
                </div>
                {card.limitCents > 0 && (
                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">Limite usado</span>
                      <span className="tabular-nums">
                        {formatBRL(card.usedLimitCents)} / {formatBRL(card.limitCents)}
                      </span>
                    </div>
                    <Progress value={Math.min(100, usage * 100)} className={usage > 0.85 ? '[&>[data-slot=progress-indicator]]:bg-expense' : ''} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {archived.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
            Arquivados ({archived.length})
          </summary>
          <ul className="mt-2 divide-y rounded-lg border bg-card opacity-70">
            {archived.map((card) => (
              <li key={card.id} className="flex items-center gap-3 px-4 py-3">
                <CreditCard className="size-4 text-muted-foreground" />
                <p className="min-w-0 flex-1 truncate text-sm">{card.name}</p>
                <CardRowMenu card={card} institutions={institutions} accounts={accounts} members={session.members} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
