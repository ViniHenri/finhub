'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMonthShort } from '@/core/dates';
import { formatBRLCompact } from '@/core/money';
import type { CashFlowPoint } from '@/core/types';
import { ChartLegend, ChartTooltip } from './chart-bits';

/**
 * Receita × despesa por mês. Specs dataviz: barras finas com topo 4px ancorado
 * na base, gap entre barras, grid horizontal hairline, legenda (2 séries),
 * tooltip com rótulos — cores do par validado --chart-income/--chart-expense.
 */
export function CashflowChart({ data }: { data: CashFlowPoint[] }) {
  const chartData = data.map((p) => ({
    label: formatMonthShort(p.month),
    Receitas: p.incomeCents,
    Despesas: p.expenseCents,
  }));

  return (
    <div className="space-y-3">
      <ChartLegend
        items={[
          { label: 'Receitas', color: 'var(--chart-income)' },
          { label: 'Despesas', color: 'var(--chart-expense)' },
        ]}
      />
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} barGap={2} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: 'var(--border)' }}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
            />
            <YAxis
              width={52}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
              tickFormatter={(v: number) => formatBRLCompact(v)}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--accent)', opacity: 0.5 }} />
            <Bar dataKey="Receitas" fill="var(--chart-income)" radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="Despesas" fill="var(--chart-expense)" radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
