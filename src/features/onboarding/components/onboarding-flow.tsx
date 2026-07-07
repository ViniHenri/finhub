'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { ArrowRight, Check, CreditCard, Landmark, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toCents } from '@/core/money';
import type { Institution } from '@/core/types';
import { completeOnboarding } from '../actions';

const STEPS = [
  { icon: Users, title: 'Seu espaço' },
  { icon: Landmark, title: 'Primeira conta' },
  { icon: CreditCard, title: 'Cartão (opcional)' },
] as const;

export function OnboardingFlow({
  institutions,
  suggestedName,
}: {
  institutions: Institution[];
  suggestedName: string;
}) {
  const [step, setStep] = useState(0);
  const [pending, startTransition] = useTransition();

  const [householdName, setHouseholdName] = useState(suggestedName);
  const [accountName, setAccountName] = useState('');
  const [accountType, setAccountType] = useState<'checking' | 'savings' | 'wallet' | 'other'>('checking');
  const [institutionId, setInstitutionId] = useState<string | null>(null);
  const [initialBalance, setInitialBalance] = useState('');
  const [wantsCard, setWantsCard] = useState(false);
  const [cardName, setCardName] = useState('');
  const [cardLimit, setCardLimit] = useState('');
  const [closingDay, setClosingDay] = useState('28');
  const [dueDay, setDueDay] = useState('7');

  function submit() {
    let initialBalanceCents = 0;
    let limitCents = 0;
    try {
      initialBalanceCents = initialBalance ? toCents(initialBalance) : 0;
      limitCents = cardLimit ? toCents(cardLimit) : 0;
    } catch {
      toast.error('Valor monetário inválido.');
      return;
    }
    startTransition(async () => {
      const result = await completeOnboarding({
        householdName,
        accountName,
        accountType,
        institutionId,
        initialBalanceCents,
        card:
          wantsCard && cardName
            ? { name: cardName, limitCents, closingDay: Number(closingDay), dueDay: Number(dueDay) }
            : null,
      });
      if (result && !result.ok) toast.error(result.error);
    });
  }

  const canAdvance =
    (step === 0 && householdName.trim().length > 0) ||
    (step === 1 && accountName.trim().length > 0) ||
    step === 2;

  return (
    <div className="w-full max-w-md space-y-8">
      {/* progresso */}
      <ol className="flex items-center gap-2">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex flex-1 items-center gap-2">
            <span
              className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium transition-colors ${
                i < step
                  ? 'border-primary bg-primary text-primary-foreground'
                  : i === step
                    ? 'border-primary text-primary'
                    : 'border-border text-muted-foreground'
              }`}
            >
              {i < step ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span className={`hidden text-xs sm:block ${i === step ? 'font-medium' : 'text-muted-foreground'}`}>
              {s.title}
            </span>
            {i < STEPS.length - 1 && <span className="h-px flex-1 bg-border" />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">Como chamamos seu espaço?</h1>
            <p className="text-sm text-muted-foreground">
              É o nome da sua família ou só seu — você pode convidar alguém depois.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="hh">Nome do espaço</Label>
            <Input id="hh" value={householdName} onChange={(e) => setHouseholdName(e.target.value)} placeholder="Família Grisotto" />
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">Sua primeira conta</h1>
            <p className="text-sm text-muted-foreground">Onde seu dinheiro vive hoje.</p>
          </div>
          <div className="space-y-2">
            <Label>Instituição</Label>
            <Select value={institutionId ?? 'none'} onValueChange={(v) => setInstitutionId(v === 'none' ? null : v)}>
              <SelectTrigger><SelectValue placeholder="Escolha o banco" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem instituição</SelectItem>
                {institutions.map((i) => (
                  <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="accName">Nome da conta</Label>
            <Input id="accName" value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="Nubank Vini" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select value={accountType} onValueChange={(v) => setAccountType(v as typeof accountType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="checking">Conta corrente</SelectItem>
                  <SelectItem value="savings">Poupança</SelectItem>
                  <SelectItem value="wallet">Dinheiro físico</SelectItem>
                  <SelectItem value="other">Outra</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="balance">Saldo atual</Label>
              <Input id="balance" inputMode="decimal" placeholder="0,00" value={initialBalance} onChange={(e) => setInitialBalance(e.target.value)} />
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">Tem cartão de crédito?</h1>
            <p className="text-sm text-muted-foreground">
              Com fechamento e vencimento, o FinHub monta suas faturas sozinho.
            </p>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant={wantsCard ? 'default' : 'outline'} size="sm" onClick={() => setWantsCard(true)}>
              Sim, cadastrar
            </Button>
            <Button type="button" variant={!wantsCard ? 'default' : 'outline'} size="sm" onClick={() => setWantsCard(false)}>
              Agora não
            </Button>
          </div>
          {wantsCard && (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="cardName">Nome do cartão</Label>
                <Input id="cardName" value={cardName} onChange={(e) => setCardName(e.target.value)} placeholder="Nubank Ultravioleta" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="limit">Limite</Label>
                  <Input id="limit" inputMode="decimal" placeholder="5.000,00" value={cardLimit} onChange={(e) => setCardLimit(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="closing">Fecha dia</Label>
                  <Input id="closing" type="number" min={1} max={28} value={closingDay} onChange={(e) => setClosingDay(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="due">Vence dia</Label>
                  <Input id="due" type="number" min={1} max={28} value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between">
        <Button type="button" variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || pending}>
          Voltar
        </Button>
        {step < 2 ? (
          <Button type="button" onClick={() => setStep((s) => s + 1)} disabled={!canAdvance}>
            Continuar <ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button type="button" onClick={submit} disabled={pending}>
            {pending ? 'Preparando…' : 'Começar a usar'}
          </Button>
        )}
      </div>
    </div>
  );
}
