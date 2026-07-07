import { createClient } from '@/lib/supabase/server';

function csvEscape(value: string): string {
  return /[";\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Exporta transações do período em CSV (autenticado via cookie de sessão). */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  if (!from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return new Response('Parâmetros from/to inválidos', { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response('Não autenticado', { status: 401 });

  const { data, error } = await supabase
    .from('transactions')
    .select('date, type, status, description, amount_cents, notes, accounts(name), credit_cards(name), categories(name)')
    .gte('date', from)
    .lte('date', to)
    .order('date')
    .limit(10000);
  if (error) return new Response('Erro ao exportar', { status: 500 });

  const TYPE_LABEL: Record<string, string> = {
    income: 'Receita',
    expense: 'Despesa',
    transfer_in: 'Transferência (entrada)',
    transfer_out: 'Transferência (saída)',
  };

  const header = 'data;tipo;status;descricao;valor;conta_ou_cartao;categoria;notas';
  const lines = (data ?? []).map((t) => {
    const account = (t.accounts as unknown as { name: string } | null)?.name;
    const card = (t.credit_cards as unknown as { name: string } | null)?.name;
    const category = (t.categories as unknown as { name: string } | null)?.name;
    const signed = t.type === 'income' || t.type === 'transfer_in' ? t.amount_cents : -t.amount_cents;
    return [
      t.date,
      TYPE_LABEL[t.type] ?? t.type,
      t.status === 'cleared' ? 'efetivada' : 'pendente',
      csvEscape(t.description),
      (signed / 100).toFixed(2).replace('.', ','),
      csvEscape(card ?? account ?? ''),
      csvEscape(category ?? ''),
      csvEscape(t.notes ?? ''),
    ].join(';');
  });

  // BOM para o Excel abrir com acentuação correta
  const csv = `﻿${header}\n${lines.join('\n')}`;
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="finhub-${from}-a-${to}.csv"`,
    },
  });
}
