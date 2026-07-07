'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import type { Account, Category, CreditCard, Member, Tag } from '@/core/types';

const ALL = 'all';

/** Filtros persistidos na URL — o link da tela filtrada é compartilhável. */
export function FiltersBar({
  accounts,
  cards,
  categories,
  members,
  tags,
}: {
  accounts: Account[];
  cards: CreditCard[];
  categories: Category[];
  members: Member[];
  tags: Tag[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') ?? '');

  function setParam(key: string, value: string | null) {
    const params = new URLSearchParams(searchParams);
    if (value === null || value === ALL) params.delete(key);
    else params.set(key, value);
    router.push(`${pathname}${params.size ? `?${params}` : ''}`);
  }

  // busca com debounce
  useEffect(() => {
    const current = searchParams.get('q') ?? '';
    if (q === current) return;
    const timer = setTimeout(() => setParam('q', q || null), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const hasFilters = ['type', 'src', 'cat', 'resp', 'status', 'tag', 'q'].some((k) => searchParams.has(k));
  const src = searchParams.get('src') ?? ALL;

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar descrição…"
          className="h-8 w-48 pl-8 text-sm"
        />
      </div>

      <Select value={searchParams.get('type') ?? ALL} onValueChange={(v) => setParam('type', v)}>
        <SelectTrigger size="sm" className="w-32"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Tudo</SelectItem>
          <SelectItem value="expense">Despesas</SelectItem>
          <SelectItem value="income">Receitas</SelectItem>
          <SelectItem value="transfer">Transferências</SelectItem>
        </SelectContent>
      </Select>

      <Select value={src} onValueChange={(v) => setParam('src', v)}>
        <SelectTrigger size="sm" className="w-40"><SelectValue placeholder="Conta/cartão" /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todas as origens</SelectItem>
          <SelectGroup>
            <SelectLabel>Contas</SelectLabel>
            {accounts.map((a) => (
              <SelectItem key={a.id} value={`acc:${a.id}`}>{a.name}</SelectItem>
            ))}
          </SelectGroup>
          <SelectGroup>
            <SelectLabel>Cartões</SelectLabel>
            {cards.map((c) => (
              <SelectItem key={c.id} value={`card:${c.id}`}>{c.name}</SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>

      <Select value={searchParams.get('cat') ?? ALL} onValueChange={(v) => setParam('cat', v)}>
        <SelectTrigger size="sm" className="w-40"><SelectValue placeholder="Categoria" /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todas as categorias</SelectItem>
          {categories
            .filter((c) => !c.archived)
            .map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
        </SelectContent>
      </Select>

      {members.length > 1 && (
        <Select value={searchParams.get('resp') ?? ALL} onValueChange={(v) => setParam('resp', v)}>
          <SelectTrigger size="sm" className="w-36"><SelectValue placeholder="Responsável" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos</SelectItem>
            <SelectItem value="shared">Compartilhado</SelectItem>
            {members.map((m) => (
              <SelectItem key={m.userId} value={m.userId}>{m.fullName}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <Select value={searchParams.get('status') ?? ALL} onValueChange={(v) => setParam('status', v)}>
        <SelectTrigger size="sm" className="w-32"><SelectValue placeholder="Status" /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Qualquer status</SelectItem>
          <SelectItem value="cleared">Efetivadas</SelectItem>
          <SelectItem value="pending">Pendentes</SelectItem>
          <SelectItem value="overdue">Vencidas</SelectItem>
        </SelectContent>
      </Select>

      {tags.length > 0 && (
        <Select value={searchParams.get('tag') ?? ALL} onValueChange={(v) => setParam('tag', v)}>
          <SelectTrigger size="sm" className="w-32"><SelectValue placeholder="Etiqueta" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas</SelectItem>
            {tags.map((t) => (
              <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQ('');
            const params = new URLSearchParams(searchParams);
            ['type', 'src', 'cat', 'resp', 'status', 'tag', 'q'].forEach((k) => params.delete(k));
            router.push(`${pathname}${params.size ? `?${params}` : ''}`);
          }}
        >
          <X className="size-3.5" /> Limpar
        </Button>
      )}
    </div>
  );
}
