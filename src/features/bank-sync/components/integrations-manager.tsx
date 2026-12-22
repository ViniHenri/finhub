'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Link2, RefreshCw, Search, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  deleteBankLink, discoverPluggyAccounts, linkApplePayCard, linkPluggyAccount, syncBankNow,
  type DiscoveredAccount,
} from '../actions';

export interface LinkRow {
  id: string;
  provider: 'pluggy' | 'apple_pay';
  label: string;
  targetName: string;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface TargetOption {
  value: string; // "account:<id>" | "card:<id>"
  label: string;
  kind: 'account' | 'card';
}

interface Props {
  links: LinkRow[];
  targets: TargetOption[];
  pluggyConfigured: boolean;
  shortcutConfigured: boolean;
  shortcutUrl: string;
}

function TargetSelect({ targets, value, onChange, kind }: {
  targets: TargetOption[]; value: string | undefined; onChange: (v: string) => void; kind?: 'account' | 'card';
}) {
  const options = kind ? targets.filter((t) => t.kind === kind) : targets;
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="min-w-48"><SelectValue placeholder="Conta ou cartão do FinHub" /></SelectTrigger>
      <SelectContent>
        {options.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function LinkList({ links, emptyText }: { links: LinkRow[]; emptyText: string }) {
  const [pending, startTransition] = useTransition();
  if (links.length === 0) return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <ul className="divide-y rounded-lg border">
      {links.map((l) => (
        <li key={l.id} className="flex items-center gap-3 px-3 py-2 text-sm">
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{l.label} → {l.targetName}</div>
            {l.provider === 'pluggy' && (
              <div className="text-xs text-muted-foreground">
                {l.lastError
                  ? <span className="text-destructive">Erro: {l.lastError}</span>
                  : l.lastSyncedAt
                    ? `Última sincronização: ${new Date(l.lastSyncedAt).toLocaleString('pt-BR')}`
                    : 'Ainda não sincronizado'}
              </div>
            )}
          </div>
          <Button
            variant="ghost" size="icon" disabled={pending} aria-label="Remover vínculo"
            onClick={() => startTransition(async () => {
              const r = await deleteBankLink(l.id);
              if (!r.ok) toast.error(r.error); else toast.success('Vínculo removido. Os lançamentos já importados continuam.');
            })}
          >
            <Trash2 className="size-4" />
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function IntegrationsManager({ links, targets, pluggyConfigured, shortcutConfigured, shortcutUrl }: Props) {
  const [pending, startTransition] = useTransition();
  const [itemId, setItemId] = useState('');
  const [discovered, setDiscovered] = useState<DiscoveredAccount[]>([]);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [cardName, setCardName] = useState('');
  const [cardTarget, setCardTarget] = useState<string>();

  const pluggyLinks = links.filter((l) => l.provider === 'pluggy');
  const walletLinks = links.filter((l) => l.provider === 'apple_pay');

  return (
    <div className="max-w-2xl space-y-10">
      {/* ---------- Open Finance ---------- */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h3 className="flex items-center gap-2 text-sm font-medium">
            Open Finance (Meu Pluggy)
            <Badge variant={pluggyConfigured ? 'secondary' : 'outline'}>{pluggyConfigured ? 'configurado' : 'sem chaves'}</Badge>
          </h3>
          <p className="text-sm text-muted-foreground">
            Conta e cartão do Nubank entram sozinhos uma vez por dia. Compras que já vieram pelo Atalho
            do iPhone, digitadas à mão ou importadas não são duplicadas.
          </p>
        </div>

        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const r = await discoverPluggyAccounts(itemId);
              if (!r.ok) toast.error(r.error);
              else {
                setDiscovered(r.data);
                if (r.data.length === 0) toast.info('Nenhuma conta nesse item. Confira o conector MeuPluggy na aplicação.');
              }
            });
          }}
        >
          <div className="min-w-64 flex-1 space-y-1.5">
            <Label htmlFor="pluggy-item">Item ID do banco (Dashboard do Pluggy)</Label>
            <Input id="pluggy-item" value={itemId} onChange={(e) => setItemId(e.target.value)} placeholder="00000000-0000-0000-0000-000000000000" />
          </div>
          <Button type="submit" variant="outline" disabled={pending || !pluggyConfigured}>
            <Search className="size-4" /> Buscar contas
          </Button>
        </form>

        {discovered.length > 0 && (
          <ul className="space-y-2">
            {discovered.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-48 flex-1">{a.label}</span>
                <TargetSelect
                  targets={targets} kind={a.kind} value={choice[a.id]}
                  onChange={(v) => setChoice((c) => ({ ...c, [a.id]: v }))}
                />
                <Button
                  size="sm" disabled={pending || !choice[a.id]}
                  onClick={() => startTransition(async () => {
                    const r = await linkPluggyAccount({ pluggyAccountId: a.id, label: a.label, target: choice[a.id] });
                    if (!r.ok) toast.error(r.error); else toast.success('Vinculado.');
                  })}
                >
                  <Link2 className="size-4" /> Vincular
                </Button>
              </li>
            ))}
          </ul>
        )}

        <LinkList links={pluggyLinks} emptyText="Nenhuma conta do Open Finance vinculada ainda." />

        {pluggyLinks.length > 0 && (
          <Button
            variant="outline" size="sm" disabled={pending || !pluggyConfigured}
            onClick={() => startTransition(async () => {
              const r = await syncBankNow();
              if (!r.ok) return void toast.error(r.error);
              const created = r.data.reduce((s, x) => s + x.created, 0);
              const adopted = r.data.reduce((s, x) => s + x.adopted, 0);
              const errors = r.data.filter((x) => x.error);
              if (errors.length) toast.error(`${errors.length} vínculo(s) com erro: ${errors[0].error}`);
              toast.success(`${created} lançamento(s) novo(s) · ${adopted} já registrado(s) e conciliado(s)`);
            })}
          >
            <RefreshCw className="size-4" /> Sincronizar agora
          </Button>
        )}
      </section>

      {/* ---------- Atalho do iPhone ---------- */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h3 className="flex items-center gap-2 text-sm font-medium">
            Atalho do iPhone (Apple Pay)
            <Badge variant={shortcutConfigured ? 'secondary' : 'outline'}>{shortcutConfigured ? 'configurado' : 'sem SHORTCUT_SECRET'}</Badge>
          </h3>
          <p className="text-sm text-muted-foreground">
            Cada compra por aproximação entra na hora. Use exatamente o nome do cartão que aparece na Carteira.
            O Atalho chama <code className="rounded bg-muted px-1">{shortcutUrl}</code>.
          </p>
        </div>

        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const r = await linkApplePayCard({ cardName, target: cardTarget });
              if (!r.ok) toast.error(r.error);
              else {
                toast.success('Cartão vinculado.');
                setCardName('');
              }
            });
          }}
        >
          <div className="min-w-48 flex-1 space-y-1.5">
            <Label htmlFor="wallet-card">Nome do cartão na Carteira</Label>
            <Input id="wallet-card" value={cardName} onChange={(e) => setCardName(e.target.value)} placeholder="Nubank Ultravioleta" />
          </div>
          <TargetSelect targets={targets} value={cardTarget} onChange={setCardTarget} />
          <Button type="submit" disabled={pending}><Link2 className="size-4" /> Vincular</Button>
        </form>

        <LinkList links={walletLinks} emptyText="Nenhum cartão da Carteira vinculado ainda." />
      </section>
    </div>
  );
}
