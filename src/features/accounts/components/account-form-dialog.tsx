'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toCents, formatBRL } from '@/core/money';
import type { Account, Institution, Member } from '@/core/types';
import { ColorPicker } from '@/features/shared/components/color-picker';
import { MoneyInput } from '@/features/shared/components/money-input';
import { createAccount, updateAccount } from '../actions';

const TYPE_LABELS: Record<Account['type'], string> = {
  checking: 'Conta corrente',
  savings: 'Poupança',
  wallet: 'Dinheiro físico',
  other: 'Outra',
};

export function AccountFormDialog({
  account,
  institutions,
  members,
  trigger,
}: {
  account?: Account;
  institutions: Institution[];
  members: Member[];
  trigger: React.ReactNode;
}) {
  const editing = Boolean(account);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<Account['type']>(account?.type ?? 'checking');
  const [institutionId, setInstitutionId] = useState<string | null>(account?.institution?.id ?? null);
  const [ownerUserId, setOwnerUserId] = useState<string | null>(account?.ownerUserId ?? null);
  const [color, setColor] = useState<string | null>(account?.color ?? null);
  const [initialBalance, setInitialBalance] = useState(
    account ? (account.initialBalanceCents / 100).toFixed(2).replace('.', ',') : '',
  );

  function submit() {
    let initialBalanceCents = 0;
    try {
      initialBalanceCents = initialBalance ? toCents(initialBalance) : 0;
    } catch {
      toast.error('Saldo inicial inválido.');
      return;
    }
    startTransition(async () => {
      const payload = { name, type, institutionId, ownerUserId, color, initialBalanceCents };
      const result = editing
        ? await updateAccount({ id: account!.id, ...payload })
        : await createAccount(payload);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(editing ? 'Conta atualizada.' : `Conta "${name}" criada.`);
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar conta' : 'Nova conta'}</DialogTitle>
          <DialogDescription>
            {editing
              ? 'Ajuste os dados da conta.'
              : 'Contas guardam seu dinheiro: corrente, poupança ou a carteira física.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="acc-name">Nome</Label>
            <Input id="acc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nubank Vini" autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select value={type} onValueChange={(v) => setType(v as Account['type'])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(TYPE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Instituição</Label>
              <Select value={institutionId ?? 'none'} onValueChange={(v) => setInstitutionId(v === 'none' ? null : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhuma</SelectItem>
                  {institutions.map((i) => (
                    <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="acc-balance">Saldo inicial</Label>
              <MoneyInput id="acc-balance" value={initialBalance} onChange={(e) => setInitialBalance(e.target.value)} />
              {editing && (
                <p className="text-xs text-muted-foreground">
                  Atual: {formatBRL(account!.balanceCents)} (saldo inicial + lançamentos)
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>De quem é</Label>
              <Select value={ownerUserId ?? 'shared'} onValueChange={(v) => setOwnerUserId(v === 'shared' ? null : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="shared">Compartilhada</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m.userId} value={m.userId}>{m.fullName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Cor</Label>
            <ColorPicker value={color} onChange={setColor} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={pending || !name.trim()}>
            {pending ? 'Salvando…' : editing ? 'Salvar' : 'Criar conta'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
