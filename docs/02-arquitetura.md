# 02 — Arquitetura e decisões técnicas

## 1. Princípio geral

Clean Architecture **pragmática para Next.js**, não a versão Java com 5 camadas de indireção. O que preservamos do Clean Architecture: regras de negócio puras e isoladas, dependências apontando para dentro, infraestrutura substituível. O que descartamos: repositórios abstratos, DTOs duplicados e use-cases de uma linha — em um produto solo, indireção sem segundo consumidor é custo puro.

Três camadas reais:

```
core/       → domínio puro (tipos, dinheiro, datas, regras de fatura/parcela/recorrência). Zero imports de framework.
features/   → fatias verticais por funcionalidade (queries + actions + componentes + schemas Zod).
app/ + lib/ → infraestrutura: rotas, layout, clients Supabase, providers.
```

Regra de dependência: `app → features → core`. `core` não importa nada de fora; `features` não importam umas às outras (composição acontece em `app/`); exceção documentada: qualquer feature pode importar `features/shared`.

## 2. Decisões técnicas (com justificativa)

| # | Decisão | Justificativa |
|---|---|---|
| D1 | **Next.js App Router, Server Components para leitura, Server Actions para escrita** | Elimina uma API REST inteira a manter. Menos código, menos latência, cache do framework. Rotas HTTP só onde há consumidor externo (webhooks n8n, cron, streaming de IA, upload). |
| D2 | **Dinheiro em `bigint` centavos** | Ver análise §3.3. Utilitário único `core/money.ts` para parse/format/aritmética. |
| D3 | **Household (workspace) desde o dia 1** | Ver análise §3.1. RLS por membership, não por `user_id` direto. |
| D4 | **Fatura de cartão como entidade** | Ver análise §3.2. Regras de fechamento/parcela em `core/invoices.ts` (funções puras, testáveis). |
| D5 | **Zod em toda borda** | Todo input de Server Action/route valida com schema Zod compartilhado com o form (react-hook-form + zodResolver). Uma fonte de verdade por operação. |
| D6 | **Tipos do banco gerados** (`supabase gen types typescript`) | Zero drift entre schema e código. Tipos de domínio em `core/types.ts` mapeiam os gerados para nomes ricos. |
| D7 | **RLS como única autorização** | Server Actions usam o client com sessão do usuário (nunca service role para operações de usuário). Service role só em cron/webhooks, com escopo mínimo. |
| D8 | **TanStack Query apenas onde há interatividade intensa** (tabela de transações, quick-add com optimistic update) | RSC cobre leitura padrão; não duplicar cache layer sem necessidade. |
| D9 | **IA provider-agnostic** | Interface `core/ai/provider.ts` com implementação Claude; troca de provider é um arquivo. Categorização em camadas (regras → IA fallback). |
| D10 | **n8n orquestra, o app expõe** | O app expõe endpoints internos autenticados por secret (`/api/webhooks/n8n`, `/api/cron/*`); n8n agenda e conecta WhatsApp/e-mail. O app não conhece Evolution API diretamente — se o n8n sumir, o app continua íntegro. |
| D11 | **Datas: `date` para competência, `timestamptz` para eventos** | Lançamento pertence a um dia contábil (sem timezone drama); auditoria usa timestamp completo. |
| D12 | **UI: shadcn/ui + tokens de design próprios** | Tema claro/escuro via CSS variables; identidade visual definida na Fase 3 com direção "Linear/Notion/Stripe" (denso, rápido, tipografia forte, sem cartões flutuantes genéricos). |
| D13 | **i18n adiado, pt-BR hardcoded com strings centralizadas por feature** | SaaS BR primeiro; centralizar strings barateia i18n futura sem pagar o custo agora. |

## 3. Árvore de pastas

```
Financeiro/
├── README.md
├── ESPECIFICACAO.md            # legado, referência histórica
├── docs/                       # esta documentação
├── .env.example
├── supabase/
│   ├── config.toml
│   ├── migrations/             # SQL versionado (fonte de verdade do schema)
│   └── seed.sql                # instituições, categorias padrão
└── src/
    ├── app/
    │   ├── (auth)/
    │   │   ├── login/
    │   │   ├── cadastro/
    │   │   └── recuperar-senha/
    │   ├── (app)/              # layout autenticado: sidebar + topbar + ⌘K
    │   │   ├── dashboard/
    │   │   ├── contas/[id]/
    │   │   ├── cartoes/[id]/
    │   │   ├── transacoes/
    │   │   ├── orcamentos/
    │   │   ├── metas/
    │   │   ├── relatorios/
    │   │   ├── importar/
    │   │   ├── assistente/     # chat IA
    │   │   └── configuracoes/  # perfil, membros, categorias, regras, integrações
    │   ├── api/
    │   │   ├── webhooks/n8n/route.ts
    │   │   ├── cron/[job]/route.ts     # recorrências, fechamento de fatura, lembretes
    │   │   └── ai/chat/route.ts        # streaming
    │   ├── layout.tsx
    │   └── globals.css
    ├── core/                   # DOMÍNIO PURO — sem imports de React/Next/Supabase
    │   ├── types.ts            # tipos de domínio
    │   ├── money.ts            # centavos: parse, format, soma, percentual
    │   ├── dates.ts            # competência, mês de referência
    │   ├── invoices.ts         # regras de fatura: ciclo, fechamento, parcela → fatura
    │   ├── recurrence.ts       # cálculo de próximas ocorrências
    │   ├── categorization.ts   # engine de regras (match por descrição)
    │   └── ai/provider.ts      # interface do provider de IA
    ├── features/
    │   ├── shared/             # única feature importável pelas demais
    │   ├── accounts/
    │   │   ├── actions.ts      # Server Actions (create, update, archive)
    │   │   ├── queries.ts      # leituras (chamadas por RSC)
    │   │   ├── schemas.ts      # Zod
    │   │   └── components/
    │   ├── cards/              # + faturas
    │   ├── transactions/       # + transferências, parcelas, recorrências, quick-add
    │   ├── categories/
    │   ├── budgets/
    │   ├── goals/
    │   ├── reports/
    │   ├── imports/            # CSV/OFX, parser, dedup, revisão
    │   ├── ai/                 # categorização, insights, chat
    │   └── dashboard/          # widgets que agregam queries das outras features
    ├── components/
    │   ├── ui/                 # shadcn (gerado)
    │   └── layout/             # sidebar, topbar, command-palette, theme-toggle
    ├── lib/
    │   ├── supabase/           # clients: browser, server (RSC/actions), admin (cron)
    │   ├── database.types.ts   # gerado por supabase gen types
    │   └── utils.ts
    └── tests/
        └── core/               # unit tests do domínio (vitest)
```

## 4. Fluxos críticos

### Escrita (ex.: criar despesa)
`Form (react-hook-form + Zod) → Server Action → valida Zod de novo → client Supabase com sessão → RLS garante household → revalidatePath`.

### Fatura de cartão
`Compra → core/invoices.resolveInvoiceMonth(data, closing_day) → upsert card_invoice(open) → transação vinculada`. Cron diário fecha faturas cujo `closing_date` passou. Pagamento cria transação `expense` na conta + marca fatura `paid`.

### Recorrência
Cron diário chama `core/recurrence.nextOccurrences(rule, hoje)` e materializa transações `pending`. Nunca gerar meses à frente além do horizonte (1 ocorrência futura por regra).

### Importação
`Upload → route handler → parser (csv/ofx) → normalização + import_hash → tela de revisão (categorias sugeridas pelas regras) → confirmação grava em lote`.

### IA (categorização)
`Lote de transações sem categoria → engine de regras local → restantes vão em UMA chamada ao provider → sugestões viram categorização + regras aprendidas (source: 'ai')`.

## 5. Qualidade

- **TypeScript `strict`**, ESLint + Prettier.
- **Vitest** para `core/` (dinheiro, faturas, recorrência, dedup — onde bugs custam caro).
- **Testes de RLS** em SQL na Fase 2 (usuário A não lê household de B).
- CI simples (lint + typecheck + test) desde a Fase 2.
