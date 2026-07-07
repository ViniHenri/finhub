'use client';

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { formatBRL, percent, sumCents } from '@/core/money';
import type { CategorySlice } from '../queries';
import { ChartTooltip } from './chart-bits';

const MAX_SLICES = 7;

/**
 * Gastos por categoria: donut + lista lateral (rótulos diretos e valores —
 * a lista é a "tabela" que o validador exige como reforço de identidade;
 * as cores seguem a identidade da categoria escolhida pelo usuário).
 */
export function CategoryDonut({ categories }: { categories: CategorySlice[] }) {
  const top = categories.slice(0, MAX_SLICES);
  const rest = categories.slice(MAX_SLICES);
  const slices =
    rest.length > 0
      ? [...top, { id: 'other', name: 'Outras', color: '#8b8b8b', totalCents: sumCents(rest.map((r) => r.totalCents)) }]
      : top;
  const total = sumCents(slices.map((s) => s.totalCents));

  return (
    <div className="flex items-center gap-6">
      <div className="h-44 w-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices.map((s) => ({ name: s.name, value: s.totalCents }))}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="100%"
              paddingAngle={2}
              strokeWidth={0}
            >
              {slices.map((s) => (
                <Cell key={s.id} fill={s.color} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="min-w-0 flex-1 space-y-1.5">
        {slices.map((s) => (
          <li key={s.id} className="flex items-center gap-2 text-sm">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
            <span className="min-w-0 flex-1 truncate">{s.name}</span>
            <span className="tabular-nums text-muted-foreground">
              {(percent(s.totalCents, total) * 100).toFixed(0)}%
            </span>
            <span className="w-24 text-right font-medium tabular-nums">{formatBRL(s.totalCents)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
