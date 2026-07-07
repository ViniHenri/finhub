'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, MoreHorizontal, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Account, Institution, Member } from '@/core/types';
import { setAccountArchived } from '../actions';
import { AccountFormDialog } from './account-form-dialog';

export function AccountRowMenu({
  account,
  institutions,
  members,
}: {
  account: Account;
  institutions: Institution[];
  members: Member[];
}) {
  const [pending, startTransition] = useTransition();

  function toggleArchive() {
    startTransition(async () => {
      const result = await setAccountArchived(account.id, !account.archived);
      if (!result.ok) toast.error(result.error);
      else toast.success(account.archived ? 'Conta reativada.' : 'Conta arquivada.');
    });
  }

  return (
    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
      <AccountFormDialog
        account={account}
        institutions={institutions}
        members={members}
        trigger={
          <Button variant="ghost" size="icon" aria-label="Editar conta">
            <Pencil className="size-4" />
          </Button>
        }
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Mais ações" disabled={pending}>
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={toggleArchive}>
            {account.archived ? (
              <><ArchiveRestore className="size-4" /> Reativar</>
            ) : (
              <><Archive className="size-4" /> Arquivar</>
            )}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
