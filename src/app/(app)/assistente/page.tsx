import type { Metadata } from 'next';
import { AlertTriangle, Gauge, Lightbulb } from 'lucide-react';
import { AiChat } from '@/features/ai/components/chat';
import { computeInsights } from '@/features/ai/insights';
import { PageHeader } from '@/features/shared/components/page-header';

export const metadata: Metadata = { title: 'Assistente' };

const INSIGHT_ICON = { anomaly: AlertTriangle, summary: Gauge, saving_tip: Lightbulb } as const;

export default async function AssistantPage() {
  const insights = await computeInsights();

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_280px]">
      <div>
        <PageHeader
          title="Assistente"
          description="Converse sobre suas finanças — o contexto do mês já está carregado."
        />
        <AiChat />
      </div>
      <aside className="lg:pt-16">
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">Insights</h2>
        {insights.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            Nada fora do padrão neste mês. Insights aparecem aqui quando algo muda no seu
            comportamento de gastos.
          </p>
        ) : (
          <ul className="space-y-2">
            {insights.map((insight, i) => {
              const Icon = INSIGHT_ICON[insight.kind];
              return (
                <li key={i} className="rounded-lg border bg-card p-3">
                  <p className="flex items-center gap-1.5 text-sm font-medium">
                    <Icon className={`size-3.5 ${insight.kind === 'anomaly' ? 'text-pending' : 'text-muted-foreground'}`} />
                    {insight.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{insight.body}</p>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}
