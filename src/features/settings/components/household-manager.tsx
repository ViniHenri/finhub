'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { UserMinus, UserPlus } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Member } from '@/core/types';
import { addMemberByEmail, removeMember, renameHousehold } from '../actions';

export function HouseholdManager({
  householdName,
  members,
  currentUserId,
}: {
  householdName: string;
  members: Member[];
  currentUserId: string;
}) {
  const [name, setName] = useState(householdName);
  const [inviteEmail, setInviteEmail] = useState('');
  const [pending, startTransition] = useTransition();

  const isOwner = members.find((m) => m.userId === currentUserId)?.role === 'owner';

  return (
    <div className="max-w-md space-y-8">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const result = await renameHousehold({ name });
            if (!result.ok) toast.error(result.error);
            else toast.success('Nome atualizado.');
          });
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="hh-name">Nome do espaço</Label>
          <Input id="hh-name" value={name} onChange={(e) => setName(e.target.value)} disabled={!isOwner} />
        </div>
        {isOwner && (
          <Button type="submit" disabled={pending || !name.trim()}>
            Salvar
          </Button>
        )}
      </form>

      <section className="space-y-3">
        <h3 className="text-sm font-medium">Membros</h3>
        <ul className="divide-y rounded-lg border bg-card">
          {members.map((member) => (
            <li key={member.userId} className="flex items-center gap-3 px-3 py-2.5">
              <Avatar className="size-7">
                {member.avatarUrl && <AvatarImage src={member.avatarUrl} />}
                <AvatarFallback className="text-[10px]">
                  {member.fullName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1 truncate text-sm">
                {member.fullName}
                {member.userId === currentUserId && <span className="text-muted-foreground"> (você)</span>}
              </span>
              <Badge variant={member.role === 'owner' ? 'default' : 'secondary'} className="text-[10px]">
                {member.role === 'owner' ? 'dono' : 'membro'}
              </Badge>
              {isOwner && member.userId !== currentUserId && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remover ${member.fullName}`}
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await removeMember(member.userId);
                      if (!result.ok) toast.error(result.error);
                      else toast.success('Membro removido.');
                    })
                  }
                >
                  <UserMinus className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>

        {isOwner && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const result = await addMemberByEmail({ email: inviteEmail });
                if (!result.ok) toast.error(result.error);
                else {
                  toast.success('Membro adicionado.');
                  setInviteEmail('');
                }
              });
            }}
          >
            <Input
              type="email"
              placeholder="email@dapessoa.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
            />
            <Button type="submit" variant="outline" disabled={pending || !inviteEmail}>
              <UserPlus className="size-4" /> Adicionar
            </Button>
          </form>
        )}
        <p className="text-xs text-muted-foreground">
          A pessoa precisa já ter uma conta no FinHub com este e-mail. Ao entrar no seu espaço, ela
          passa a ver e lançar os dados compartilhados.
        </p>
      </section>
    </div>
  );
}
