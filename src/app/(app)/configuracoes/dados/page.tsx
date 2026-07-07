import type { Metadata } from 'next';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { todayISO } from '@/core/dates';

export const metadata: Metadata = { title: 'Dados' };

export default function DataSettingsPage() {
  return (
    <div className="max-w-md space-y-8">
      <section className="space-y-2">
        <h3 className="text-sm font-medium">Exportar dados</h3>
        <p className="text-sm text-muted-foreground">
          Todos os lançamentos em CSV (abre no Excel/Sheets). Os dados são seus.
        </p>
        <Button asChild variant="outline" size="sm">
          <a href={`/api/export?from=2000-01-01&to=${todayISO()}`} download>
            <Download className="size-4" /> Exportar tudo (CSV)
          </a>
        </Button>
      </section>

      <section className="space-y-2 rounded-lg border border-destructive/30 p-4">
        <h3 className="text-sm font-medium text-destructive">Zona de perigo</h3>
        <p className="text-sm text-muted-foreground">
          Excluir o espaço apaga todas as contas, cartões e lançamentos de todos os membros. Sem
          interface por enquanto — de propósito: se realmente precisar, faça pelo painel do Supabase.
        </p>
      </section>
    </div>
  );
}
