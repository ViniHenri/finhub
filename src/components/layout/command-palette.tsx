'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Search } from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { Button } from '@/components/ui/button';
import { ALL_NAV } from './nav-items';

/**
 * Paleta de comandos global (Ctrl/⌘ K): navegação + ações de criação.
 * Ações de criação abrem a tela de transações com o modal pré-configurado
 * via query param (?new=expense|income|transfer).
 */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const run = useCallback(
    (fn: () => void) => {
      setOpen(false);
      fn();
    },
    [],
  );

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="hidden w-56 justify-between text-muted-foreground lg:flex"
        onClick={() => setOpen(true)}
      >
        <span className="flex items-center gap-2">
          <Search className="size-3.5" /> Buscar…
        </span>
        <kbd className="rounded border bg-muted px-1 font-mono text-[10px]">Ctrl K</kbd>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        aria-label="Buscar"
        onClick={() => setOpen(true)}
      >
        <Search className="size-4" />
      </Button>

      <CommandDialog open={open} onOpenChange={setOpen} title="Buscar e navegar">
        <CommandInput placeholder="Digite um comando ou busque…" />
        <CommandList>
          <CommandEmpty>Nada encontrado.</CommandEmpty>
          <CommandGroup heading="Criar">
            <CommandItem onSelect={() => run(() => router.push('/transacoes?new=expense'))}>
              <ArrowDownLeft className="size-4 text-expense" /> Nova despesa
            </CommandItem>
            <CommandItem onSelect={() => run(() => router.push('/transacoes?new=income'))}>
              <ArrowUpRight className="size-4 text-income" /> Nova receita
            </CommandItem>
            <CommandItem onSelect={() => run(() => router.push('/transacoes?new=transfer'))}>
              <ArrowLeftRight className="size-4 text-transfer" /> Nova transferência
            </CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Ir para">
            {ALL_NAV.map((item) => (
              <CommandItem key={item.href} onSelect={() => run(() => router.push(item.href))}>
                <item.icon className="size-4" /> {item.label}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
