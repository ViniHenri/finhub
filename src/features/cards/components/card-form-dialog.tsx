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
import { toCents } from '@/core/money';
import type { Account, CreditCard, Institution, Member } from '@/core/types';
import { ColorPicker } from '@/features/shared/components/color-picker';
import { MoneyInput } from '@/features/shared/components/money-input';
import { createCard, updateCard } from '../actions';

export function CardFormDialog({
  card,
  institutions,
  accounts,
  members,
  trigger,
}: {
  card?: CreditCard;
  institutions: Institution[];
  accounts: Account[];
  members: Member[];
  trigger: React.ReactNode;
}) {
  const editing = Boolean(card);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const [name, setName] = useState(card?.name ?? '');
  const [institutionId, setInstitutionId] = useState<string | null>(card?.institution?.id ?? null);
  const [paymentAccountId, setPaymentAccountId] = useState<string | null>(card?.paymentAccountId ?? null);
  const [ownerUserId, setOwnerUserId] = useState<string | null>(card?.ownerUserId ?? null);
  const [color, setColor] = useState<string | null>(card?.color ?? null);
  const [limit, setLimit] = useState(card ? (card.limitCents / 100).toFixed(2).replace('.', ',') : '');
  const [closingDay, setClosingDay] = useState(String(card?.closingDay ?? 28));
  const [dueDay, setDueDay] = useState(String(card?.dueDay ?? 7));

  function submit() {
    let limitCents = 0;
    try {
      limitCents = limit ? toCents(limit) : 0;
    } catch {
      toast.error('Limite inválido.');
      return;
    }
    startTransition(async () => {
      const payload = {
        name,
        institutionId,
        paymentAccountId,
        ownerUserId,
        color,
        limitCents,
        closingDay: Number(closingDay),
        dueDay: Number(dueDay),
      };
      const result = editing ? await updateCard({ id: card!.id, ...payload }) : await createCard(payload);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(editing ? 'Cartão atualizado.' : `Cartão "${name}" criado.`);
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar cartão' : 'Novo cartão'}</DialogTitle>
          <DialogDescription>
            Com fechamento e vencimento, as faturas são montadas automaticamente.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="card-name">Nome</Label>
            <Input id="card-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nubank Ultravioleta" autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-3">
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
            <div className="space-y-2">
              <Label htmlFor="card-limit">Limite</Label>
              <MoneyInput id="card-limit" value={limit} onChange={(e) => setLimit(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="closing-day">Fecha dia</Label>
              <Input id="closing-day" type="number" min={1} max={28} value={closingDay} onChange={(e) => setClosingDay(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="due-day">Vence dia</Label>
              <Input id="due-day" type="number" min={1} max={28} value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Conta de pagamento</Label>
              <Select value={paymentAccountId ?? 'none'} onValueChange={(v) => setPaymentAccountId(v === 'none' ? null : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Escolher ao pagar</SelectItem>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>De quem é</Label>
              <Select value={ownerUserId ?? 'shared'} onValueChange={(v) => setOwnerUserId(v === 'shared' ? null : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="shared">Compartilhado</SelectItem>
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
            {pending ? 'Salvando…' : editing ? 'Salvar' : 'Criar cartão'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
