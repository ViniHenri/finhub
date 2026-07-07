# FinHub — Hub Financeiro Pessoal com IA

Aplicação web que centraliza toda a vida financeira em um único sistema: contas, cartões, transações, faturas, orçamentos, metas, relatórios e assistente de IA. Projetada desde o início para evoluir para SaaS multiusuário (uso familiar/compartilhado).

> **Status atual: Fases 1–11 implementadas.** Código completo (typecheck, lint, 41 testes e build de produção passando). Falta apenas a configuração manual (Supabase, chaves, n8n) — siga o **[PENDENCIAS.md](PENDENCIAS.md)**.

## Rodando

```bash
npm install
npm run dev        # requer .env.local configurado — ver PENDENCIAS.md
npm test           # testes do domínio (vitest)
npm run typecheck  # tsc --noEmit
npm run build      # build de produção
```

## Origem do projeto

Este projeto funde duas especificações:

1. **`ESPECIFICACAO.md`** (legado) — sistema financeiro para casal com lembretes via WhatsApp (Evolution API), importação OFX/CSV e Open Finance via agregador (Pluggy/Belvo).
2. **PDF "Hub Financeiro Pessoal com IA"** (2026-07) — produto premium comparável a Mobills/Organizze/Monarch/Copilot Money, com IA, automações n8n e visual estilo Linear/Notion.

A visão consolidada, decisões e trade-offs estão em [`docs/01-analise-e-melhorias.md`](docs/01-analise-e-melhorias.md).

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend | Next.js (App Router) + React + TypeScript + TailwindCSS + shadcn/ui |
| Gráficos | Recharts |
| Backend | Supabase (Auth, Postgres, Storage, RLS) + Server Actions |
| Automações | n8n (+ Evolution API para WhatsApp, já em uso em outro projeto) |
| IA | Claude (categorização, insights, chat) — arquitetura provider-agnostic |
| Hospedagem | Vercel + Supabase Cloud |

## Documentação (ordem de leitura)

1. [`docs/01-analise-e-melhorias.md`](docs/01-analise-e-melhorias.md) — análise das especificações, lacunas e melhorias propostas
2. [`docs/02-arquitetura.md`](docs/02-arquitetura.md) — decisões técnicas e árvore de pastas
3. [`docs/03-banco-de-dados.md`](docs/03-banco-de-dados.md) — schema SQL completo com RLS
4. [`docs/04-tipos-e-contratos.md`](docs/04-tipos-e-contratos.md) — tipos TypeScript de domínio e contratos de API/Server Actions
5. [`docs/05-telas.md`](docs/05-telas.md) — especificação de cada tela do MVP
6. [`docs/06-roadmap.md`](docs/06-roadmap.md) — fases de desenvolvimento com critérios de aceite

## Como retomar o desenvolvimento

- A fase atual e o que falta estão em [`docs/06-roadmap.md`](docs/06-roadmap.md).
- Cada fase só começa quando a anterior está 100% funcional.
- Próximo passo: **Fase 2 — Fundação** (scaffold do Next.js + projeto Supabase + migrations).

## Variáveis de ambiente (previstas)

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# IA (Fase 10)
ANTHROPIC_API_KEY=

# Automações (Fase 11)
N8N_WEBHOOK_SECRET=
CRON_SECRET=
EVOLUTION_API_URL=
EVOLUTION_API_KEY=
EVOLUTION_INSTANCE_NAME=
```

Nunca commitar valores reais — usar `.env.local` ignorado pelo Git e manter `.env.example` atualizado.
