'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, MoreHorizontal, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Account, CreditCard, Institution, Member } from '@/core/types';
import { setCardArchived } from '../actions';
import { CardFormDialog } from './card-form-dialog';

export function CardRowMenu({
  card,
  institutions,
  accounts,
  members,
}: {
  card: CreditCard;
  institutions: Institution[];
  accounts: Account[];
  members: Member[];
}) {
  const [pending, startTransition] = useTransition();

  function toggleArchive() {
    startTransition(async () => {
      const result = await setCardArchived(card.id, !card.archived);
      if (!result.ok) toast.error(result.error);
      else toast.success(card.archived ? 'Cartão reativado.' : 'Cartão arquivado.');
    });
  }

  return (
    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
      <CardFormDialog
        card={card}
        institutions={institutions}
        accounts={accounts}
        members={members}
        trigger={
          <Button variant="ghost" size="icon" aria-label="Editar cartão">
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
            {card.archived ? (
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
