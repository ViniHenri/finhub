import type { Metadata } from 'next';
import Link from 'next/link';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  CashflowReport, CategoryEvolutionReport, ProjectionReport, ResponsibleReport,
} from '@/features/reports/components/report-charts';
import { getReportData } from '@/features/reports/queries';
import { PageHeader } from '@/features/shared/components/page-header';
import { monthRange, resolveMonth } from '@/features/shared/period';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Relatórios' };

const TABS = [
  { id: 'fluxo', label: 'Fluxo de caixa' },
  { id: 'categorias', label: 'Categorias' },
  { id: 'responsaveis', label: 'Responsáveis' },
  { id: 'projecao', label: 'Projeção' },
] as const;

export default async function ReportsPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await props.searchParams;
  const month = resolveMonth(sp.m);
  const { from, to } = monthRange(month);
  const tab = typeof sp.tab === 'string' && TABS.some((t) => t.id === sp.tab) ? sp.tab : 'fluxo';

  const data = await getReportData(month);

  const tabHref = (id: string) => {
    const params = new URLSearchParams();
    if (typeof sp.m === 'string') params.set('m', sp.m);
    params.set('tab', id);
    return `/relatorios?${params}`;
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Relatórios"
        actions={
          <Button asChild variant="outline" size="sm">
            <a href={`/api/export?from=${from}&to=${to}`} download>
              <Download className="size-4" /> Exportar CSV
            </a>
          </Button>
        }
      />

      <nav className="mb-6 flex gap-1 overflow-x-auto border-b">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={tabHref(t.id)}
            className={cn(
              '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors',
              tab === t.id
                ? 'border-primary font-medium text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <div className="rounded-lg border bg-card p-4">
        {tab === 'fluxo' && <CashflowReport data={data.cashFlow} />}
        {tab === 'categorias' && <CategoryEvolutionReport series={data.categoryEvolution} />}
        {tab === 'responsaveis' && <ResponsibleReport data={data.responsibles} />}
        {tab === 'projecao' && <ProjectionReport data={data.projection} />}
      </div>
    </div>
  );
}
