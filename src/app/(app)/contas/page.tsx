import type { Metadata } from 'next';
import Link from 'next/link';
import { Landmark, Plus, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatBRL, sumCents } from '@/core/money';
import { listAccounts, listInstitutions } from '@/features/accounts/queries';
import { AccountFormDialog } from '@/features/accounts/components/account-form-dialog';
import { AccountRowMenu } from '@/features/accounts/components/account-row-menu';
import { requireSession } from '@/features/shared/session';
import { PageHeader } from '@/features/shared/components/page-header';
import { EmptyState } from '@/features/shared/components/empty-state';

export const metadata: Metadata = { title: 'Contas' };

export default async function AccountsPage() {
  const [session, accounts, institutions] = await Promise.all([
    requireSession(),
    listAccounts({ includeArchived: true }),
    listInstitutions(),
  ]);

  const active = accounts.filter((a) => !a.archived);
  const archived = accounts.filter((a) => a.archived);
  const total = sumCents(active.map((a) => a.balanceCents));

  const newButton = (
    <AccountFormDialog
      institutions={institutions}
      members={session.members}
      trigger={
        <Button size="sm">
          <Plus className="size-4" /> Nova conta
        </Button>
      }
    />
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Contas"
        description={`Saldo consolidado: ${formatBRL(total)}`}
        actions={newButton}
      />

      {active.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Nenhuma conta ativa"
          description="Cadastre suas contas para acompanhar saldos e lançamentos."
          action={newButton}
        />
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {active.map((account) => {
            const owner = account.ownerUserId
              ? session.members.find((m) => m.userId === account.ownerUserId)?.fullName
              : 'Compartilhada';
            return (
              <li key={account.id} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40">
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-md text-white"
                  style={{ backgroundColor: account.color ?? account.institution?.color ?? '#8b8b8b' }}
                >
                  <Landmark className="size-4" />
                </span>
                <Link href={`/contas/${account.id}`} className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{account.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {account.institution?.name ?? 'Sem instituição'} · {owner}
                  </p>
                </Link>
                <p className={`text-sm font-semibold tabular-nums ${account.balanceCents < 0 ? 'text-expense' : ''}`}>
                  {formatBRL(account.balanceCents)}
                </p>
                <div className="opacity-0 transition-opacity group-hover:opacity-100">
                  <AccountRowMenu account={account} institutions={institutions} members={session.members} />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {archived.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
            Arquivadas ({archived.length})
          </summary>
          <ul className="mt-2 divide-y rounded-lg border bg-card opacity-70">
            {archived.map((account) => (
              <li key={account.id} className="flex items-center gap-3 px-4 py-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
                  <Landmark className="size-4 text-muted-foreground" />
                </span>
                <p className="min-w-0 flex-1 truncate text-sm">{account.name}</p>
                <p className="text-sm tabular-nums text-muted-foreground">{formatBRL(account.balanceCents)}</p>
                <AccountRowMenu account={account} institutions={institutions} members={session.members} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
