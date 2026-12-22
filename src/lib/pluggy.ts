import 'server-only';
import type { PluggyTransaction } from '@/core/bank-sync';

// Cliente mínimo da API do Pluggy, compatível com o plano pessoal gratuito (Meu Pluggy).
// Particularidades do plano pessoal (verificadas pela comunidade em out/2026):
//   * transações só em GET /v2/transactions?accountId=&dateFrom=&dateTo=
//   * paginação: a resposta traz `next`, uma query string pronta (repetir dateFrom/dateTo)
//   * GET /items não funciona — o Item ID é copiado do Dashboard do Pluggy

const BASE_URL = 'https://api.pluggy.ai';
const MAX_PAGES = 50;

export interface PluggyAccount {
  id: string;
  itemId: string;
  type: 'BANK' | 'CREDIT' | string;
  subtype: string;
  name: string;
  marketingName?: string | null;
  number?: string | null;
  balance?: number | null;
}

export class PluggyError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function isPluggyConfigured(): boolean {
  return Boolean(process.env.PLUGGY_CLIENT_ID && process.env.PLUGGY_CLIENT_SECRET);
}

export async function createPluggyClient() {
  const clientId = process.env.PLUGGY_CLIENT_ID;
  const clientSecret = process.env.PLUGGY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new PluggyError('PLUGGY_CLIENT_ID/PLUGGY_CLIENT_SECRET ausentes', 500);
  }

  const auth = await fetch(`${BASE_URL}/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId, clientSecret }),
    cache: 'no-store',
  });
  if (!auth.ok) throw new PluggyError(`Pluggy recusou as credenciais (${auth.status})`, auth.status);
  const { apiKey } = (await auth.json()) as { apiKey: string };

  async function get<T>(path: string): Promise<T> {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers: { 'X-API-KEY': apiKey },
      cache: 'no-store',
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new PluggyError(`Pluggy ${path.split('?')[0]} respondeu ${res.status} ${body.slice(0, 200)}`, res.status);
    }
    return (await res.json()) as T;
  }

  return {
    async accounts(itemId: string): Promise<PluggyAccount[]> {
      const data = await get<{ results?: PluggyAccount[] }>(`/accounts?itemId=${encodeURIComponent(itemId)}`);
      return data.results ?? [];
    },

    async transactions(accountId: string, range: { dateFrom: string; dateTo: string }): Promise<PluggyTransaction[]> {
      const dates = `dateFrom=${range.dateFrom}&dateTo=${range.dateTo}`;
      let path: string | null = `/v2/transactions?accountId=${encodeURIComponent(accountId)}&${dates}`;
      const all: PluggyTransaction[] = [];
      for (let page = 0; path && page < MAX_PAGES; page++) {
        const data: { results?: PluggyTransaction[]; next?: string | null } = await get(path);
        all.push(...(data.results ?? []));
        path = data.next ? `/v2/transactions${data.next.startsWith('?') ? '' : '?'}${data.next}&${dates}` : null;
      }
      return all;
    },
  };
}

export type PluggyClient = Awaited<ReturnType<typeof createPluggyClient>>;
