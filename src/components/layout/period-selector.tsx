'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { addMonths, formatMonthLabel, monthStart, todayISO } from '@/core/dates';

/** Seletor global de mês (?m=YYYY-MM) — filtra todas as telas que o leem. */
export function PeriodSelector() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const raw = searchParams.get('m');
  const month = raw && /^\d{4}-\d{2}$/.test(raw) ? `${raw}-01` : monthStart(todayISO());
  const isCurrent = month === monthStart(todayISO());

  function go(next: string) {
    const params = new URLSearchParams(searchParams);
    if (next === monthStart(todayISO())) params.delete('m');
    else params.set('m', next.slice(0, 7));
    router.push(`${pathname}${params.size ? `?${params}` : ''}`);
  }

  return (
    <div className="flex items-center gap-0.5">
      <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => go(addMonths(month, -1))}>
        <ChevronLeft className="size-4" />
      </Button>
      <button
        type="button"
        onClick={() => go(monthStart(todayISO()))}
        className="min-w-32 rounded-md px-2 py-1 text-center text-sm font-medium capitalize hover:bg-accent"
        title={isCurrent ? 'Mês atual' : 'Voltar para o mês atual'}
      >
        {formatMonthLabel(month)}
      </button>
      <Button variant="ghost" size="icon" aria-label="Próximo mês" onClick={() => go(addMonths(month, 1))}>
        <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}
