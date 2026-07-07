'use client';

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { formatDateBR, formatMonthShort } from '@/core/dates';
import { formatBRL, formatBRLCompact } from '@/core/money';
import type { CashFlowPoint } from '@/core/types';
import { ChartLegend, ChartTooltip } from '@/features/dashboard/components/chart-bits';
import type { CategoryEvolutionSeries, ProjectionPoint, ResponsibleBreakdown } from '../queries';

const AXIS_TICK = { fill: 'var(--muted-foreground)', fontSize: 11 } as const;

/** Fluxo de caixa 12 meses + linha de resultado acumulado (mesma unidade, um eixo). */
export function CashflowReport({ data }: { data: CashFlowPoint[] }) {
  const chartData = data.map((p, i) => ({
    label: formatMonthShort(p.month),
    Receitas: p.incomeCents,
    Despesas: p.expenseCents,
    Acumulado: data
      .slice(0, i + 1)
      .reduce((sum, q) => sum + q.incomeCents - q.expenseCents, 0),
  }));

  return (
    <div className="space-y-3">
      <ChartLegend
        items={[
          { label: 'Receitas', color: 'var(--chart-income)' },
          { label: 'Despesas', color: 'var(--chart-expense)' },
          { label: 'Resultado acumulado', color: 'var(--chart-1)' },
        ]}
      />
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} barGap={2} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--border)' }} tick={AXIS_TICK} />
            <YAxis width={56} tickLine={false} axisLine={false} tick={AXIS_TICK} tickFormatter={(v: number) => formatBRLCompact(v)} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--accent)', opacity: 0.5 }} />
            <ReferenceLine y={0} stroke="var(--border)" />
            <Bar dataKey="Receitas" fill="var(--chart-income)" radius={[4, 4, 0, 0]} maxBarSize={16} />
            <Bar dataKey="Despesas" fill="var(--chart-expense)" radius={[4, 4, 0, 0]} maxBarSize={16} />
            <Line type="monotone" dataKey="Acumulado" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Evolução mensal das 5 maiores categorias (cores seguem a identidade da categoria). */
export function CategoryEvolutionReport({ series }: { series: CategoryEvolutionSeries[] }) {
  if (series.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Sem despesas categorizadas na janela.</p>;
  }
  const months = series[0].points.map((p) => p.month);
  const chartData = months.map((m, i) => {
    const row: Record<string, number | string> = { label: formatMonthShort(m) };
    for (const s of series) row[s.name] = s.points[i].totalCents;
    return row;
  });

  return (
    <div className="space-y-3">
      <ChartLegend items={series.map((s) => ({ label: s.name, color: s.color }))} />
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--border)' }} tick={AXIS_TICK} />
            <YAxis width={56} tickLine={false} axisLine={false} tick={AXIS_TICK} tickFormatter={(v: number) => formatBRLCompact(v)} />
            <Tooltip content={<ChartTooltip />} />
            {series.map((s) => (
              <Line
                key={s.id}
                type="monotone"
                dataKey={s.name}
                stroke={s.color}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Comparativo por responsável (mês selecionado). */
export function ResponsibleReport({ data }: { data: ResponsibleBreakdown[] }) {
  if (data.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Sem lançamentos no mês.</p>;
  }
  return (
    <div className="space-y-4">
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data.map((d) => ({ label: d.label, Despesas: d.expenseCents }))}
            layout="vertical"
            margin={{ top: 4, right: 48, bottom: 0, left: 8 }}
          >
            <CartesianGrid horizontal={false} stroke="var(--border)" />
            <XAxis type="number" tickLine={false} axisLine={false} tick={AXIS_TICK} tickFormatter={(v: number) => formatBRLCompact(v)} />
            <YAxis type="category" dataKey="label" width={120} tickLine={false} axisLine={false} tick={AXIS_TICK} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--accent)', opacity: 0.5 }} />
            <Bar dataKey="Despesas" radius={[0, 4, 4, 0]} maxBarSize={22} label={{ position: 'right', fill: 'var(--muted-foreground)', fontSize: 11, formatter: (v: unknown) => formatBRLCompact(Number(v ?? 0)) }}>
              {data.map((d) => (
                <Cell key={d.key} fill="var(--chart-expense)" />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="py-1.5 font-medium">Responsável</th>
            <th className="py-1.5 text-right font-medium">Receitas</th>
            <th className="py-1.5 text-right font-medium">Despesas</th>
            <th className="py-1.5 text-right font-medium">Saldo</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key} className="border-b last:border-0">
              <td className="py-1.5">{d.label}</td>
              <td className="py-1.5 text-right tabular-nums text-income">{formatBRL(d.incomeCents)}</td>
              <td className="py-1.5 text-right tabular-nums text-expense">{formatBRL(d.expenseCents)}</td>
              <td className={`py-1.5 text-right font-medium tabular-nums ${d.incomeCents - d.expenseCents < 0 ? 'text-expense' : ''}`}>
                {formatBRL(d.incomeCents - d.expenseCents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Projeção de saldo 90 dias (pendências + faturas + recorrências). */
export function ProjectionReport({ data }: { data: ProjectionPoint[] }) {
  const chartData = data.map((p) => ({ label: formatDateBR(p.date).slice(0, 5), Saldo: p.balanceCents }));
  const min = Math.min(...data.map((p) => p.balanceCents));

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Saldo consolidado projetado com contas a pagar/receber, faturas fechadas e recorrências ativas.
        {min < 0 && <span className="ml-1 font-medium text-expense">Atenção: a projeção fica negativa no período.</span>}
      </p>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
            <defs>
              <linearGradient id="proj" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.25} />
                <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--border)' }} tick={AXIS_TICK} minTickGap={24} />
            <YAxis width={56} tickLine={false} axisLine={false} tick={AXIS_TICK} tickFormatter={(v: number) => formatBRLCompact(v)} />
            <Tooltip content={<ChartTooltip />} />
            <ReferenceLine y={0} stroke="var(--expense)" strokeDasharray="4 4" />
            <Area type="monotone" dataKey="Saldo" stroke="var(--chart-1)" strokeWidth={2} fill="url(#proj)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
