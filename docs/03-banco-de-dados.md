# 03 — Modelo de dados (Supabase / Postgres)

Fonte de verdade: `supabase/migrations/`. Este documento é o schema completo comentado. Convenções: dinheiro em `bigint` centavos (sempre positivo; direção vem do `type`), `date` para competência, `timestamptz` para eventos, nomes em inglês no banco / UI em pt-BR.

## 1. Diagrama (visão geral)

```
households ──< household_members >── auth.users ──1 profiles
    │
    ├──< accounts ──────────────┐
    ├──< credit_cards ──< card_invoices
    ├──< categories (árvore)    │
    ├──< transactions >─────────┴── (account OU card+invoice)
    │        │ transfer_group_id (par de transferência)
    │        │ installment_group_id ──> installment_groups
    │        │ recurring_rule_id ────> recurring_rules
    │        └──< transaction_tags >── tags
    │        └──< attachments
    ├──< budgets ──> categories
    ├──< goals ──< goal_contributions
    ├──< categorization_rules ──> categories
    ├──< import_batches
    └──< audit_logs
institutions (global, somente leitura)
```

## 2. Schema SQL

```sql
-- ============================================================
-- ENUMS
-- ============================================================
create type account_type       as enum ('checking', 'savings', 'wallet', 'other');
create type transaction_type   as enum ('income', 'expense', 'transfer_in', 'transfer_out');
create type transaction_status as enum ('pending', 'cleared');
create type invoice_status     as enum ('open', 'closed', 'paid');
create type category_kind      as enum ('income', 'expense');
create type member_role        as enum ('owner', 'member');
create type recurrence_freq    as enum ('daily', 'weekly', 'monthly', 'yearly');
create type rule_source        as enum ('user', 'ai', 'system');
create type import_format      as enum ('csv', 'ofx');
create type import_status      as enum ('reviewing', 'confirmed', 'discarded');

-- ============================================================
-- WORKSPACE / IDENTIDADE
-- ============================================================
create table households (
  id         uuid primary key default gen_random_uuid(),
  name       text not null default 'Minha família',
  currency   char(3) not null default 'BRL',
  created_at timestamptz not null default now()
);

create table household_members (
  household_id uuid not null references households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         member_role not null default 'member',
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  full_name    text not null,
  avatar_url   text,
  -- household ativo na sessão (usuário pode pertencer a mais de um no futuro)
  household_id uuid references households(id),
  created_at   timestamptz not null default now()
);

-- Instituições financeiras: catálogo global somente leitura (seed)
create table institutions (
  id       uuid primary key default gen_random_uuid(),
  slug     text not null unique,       -- 'nubank', 'inter', 'c6', 'itau'...
  name     text not null,
  color    text,                       -- hex da marca
  logo_url text
);

-- ============================================================
-- CADASTROS
-- ============================================================
create table accounts (
  id                   uuid primary key default gen_random_uuid(),
  household_id         uuid not null references households(id) on delete cascade,
  owner_user_id        uuid references auth.users(id),  -- null = compartilhada
  institution_id       uuid references institutions(id),
  name                 text not null,
  type                 account_type not null default 'checking',
  initial_balance_cents bigint not null default 0,
  currency             char(3) not null default 'BRL',
  color                text,
  icon                 text,
  display_order        int not null default 0,
  archived_at          timestamptz,
  created_at           timestamptz not null default now()
);

create table credit_cards (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references households(id) on delete cascade,
  owner_user_id  uuid references auth.users(id),
  institution_id uuid references institutions(id),
  -- conta padrão usada para pagar a fatura
  payment_account_id uuid references accounts(id),
  name           text not null,
  limit_cents    bigint not null default 0,
  closing_day    smallint not null check (closing_day between 1 and 28),
  due_day        smallint not null check (due_day between 1 and 28),
  color          text,
  display_order  int not null default 0,
  archived_at    timestamptz,
  created_at     timestamptz not null default now()
);

create table card_invoices (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references households(id) on delete cascade,
  card_id         uuid not null references credit_cards(id) on delete cascade,
  reference_month date not null,            -- sempre dia 1 (ex.: 2026-07-01)
  closing_date    date not null,
  due_date        date not null,
  status          invoice_status not null default 'open',
  paid_at         timestamptz,
  -- transação de pagamento na conta corrente (criada ao pagar)
  payment_transaction_id uuid,              -- FK adicionada após transactions
  unique (card_id, reference_month)
);

create table categories (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  parent_id    uuid references categories(id) on delete cascade,
  kind         category_kind not null,
  name         text not null,
  color        text not null default '#8b8b8b',
  icon         text,
  is_system    boolean not null default false,  -- seed inicial, não deletável
  archived_at  timestamptz,
  created_at   timestamptz not null default now()
);

create table tags (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name         text not null,
  color        text,
  unique (household_id, name)
);

-- ============================================================
-- LANÇAMENTOS
-- ============================================================
create table installment_groups (
  id                 uuid primary key default gen_random_uuid(),
  household_id       uuid not null references households(id) on delete cascade,
  description        text not null,
  total_amount_cents bigint not null check (total_amount_cents > 0),
  installments_count smallint not null check (installments_count between 2 and 120),
  created_at         timestamptz not null default now()
);

create table recurring_rules (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references households(id) on delete cascade,
  -- template do lançamento gerado
  description   text not null,
  amount_cents  bigint not null check (amount_cents > 0),
  type          transaction_type not null check (type in ('income', 'expense')),
  category_id   uuid references categories(id),
  account_id    uuid references accounts(id),
  card_id       uuid references credit_cards(id),
  responsible_user_id uuid references auth.users(id),
  -- regra de repetição
  frequency     recurrence_freq not null default 'monthly',
  interval      smallint not null default 1,       -- a cada N períodos
  start_date    date not null,
  end_date      date,
  next_occurrence date not null,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  check (account_id is not null or card_id is not null)
);

create table transactions (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references households(id) on delete cascade,
  type          transaction_type not null,
  status        transaction_status not null default 'cleared',
  description   text not null,
  amount_cents  bigint not null check (amount_cents > 0),
  date          date not null,               -- competência
  due_date      date,                        -- contas a pagar/receber
  -- origem do dinheiro: conta OU cartão (nunca ambos)
  account_id    uuid references accounts(id),
  card_id       uuid references credit_cards(id),
  invoice_id    uuid references card_invoices(id),
  category_id   uuid references categories(id),
  -- vínculos
  transfer_group_id    uuid,                 -- par de transferência
  installment_group_id uuid references installment_groups(id) on delete cascade,
  installment_number   smallint,             -- 3 (de 12)
  recurring_rule_id    uuid references recurring_rules(id) on delete set null,
  responsible_user_id  uuid references auth.users(id),   -- null = compartilhado
  notes         text,
  import_hash   text,                        -- dedup de importação
  created_by    uuid not null references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  -- invariantes de domínio
  check (num_nonnulls(account_id, card_id) = 1),
  check (card_id is null or invoice_id is not null),          -- gasto no cartão sempre tem fatura
  check (type not in ('transfer_in','transfer_out') or transfer_group_id is not null),
  check (type not in ('transfer_in','transfer_out') or category_id is null),
  check (type in ('transfer_in','transfer_out') or transfer_group_id is null),
  check (card_id is null or type = 'expense')                 -- cartão só tem despesa (estorno = despesa negativa? não: estorno é income na fatura — ver nota §3)
);

alter table card_invoices
  add constraint fk_invoice_payment_tx
  foreign key (payment_transaction_id) references transactions(id) on delete set null;

create table transaction_tags (
  transaction_id uuid not null references transactions(id) on delete cascade,
  tag_id         uuid not null references tags(id) on delete cascade,
  primary key (transaction_id, tag_id)
);

create table attachments (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references households(id) on delete cascade,
  transaction_id uuid not null references transactions(id) on delete cascade,
  storage_path   text not null,              -- bucket 'attachments'
  file_name      text not null,
  mime_type      text not null,
  size_bytes     int not null,
  created_at     timestamptz not null default now()
);

-- ============================================================
-- PLANEJAMENTO
-- ============================================================
create table budgets (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  category_id  uuid not null references categories(id) on delete cascade,
  month        date not null,                -- dia 1 do mês
  amount_cents bigint not null check (amount_cents > 0),
  unique (household_id, category_id, month)
);

create table goals (
  id                  uuid primary key default gen_random_uuid(),
  household_id        uuid not null references households(id) on delete cascade,
  name                text not null,
  icon                text,
  color               text,
  target_amount_cents bigint not null check (target_amount_cents > 0),
  target_date         date,
  archived_at         timestamptz,
  created_at          timestamptz not null default now()
);

create table goal_contributions (
  id             uuid primary key default gen_random_uuid(),
  goal_id        uuid not null references goals(id) on delete cascade,
  household_id   uuid not null references households(id) on delete cascade,
  amount_cents   bigint not null,             -- pode ser negativo (resgate)
  date           date not null,
  transaction_id uuid references transactions(id) on delete set null,
  created_at     timestamptz not null default now()
);

-- ============================================================
-- CATEGORIZAÇÃO E IMPORTAÇÃO
-- ============================================================
create table categorization_rules (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  matcher      text not null,                -- texto normalizado (lower, sem acento)
  category_id  uuid not null references categories(id) on delete cascade,
  source       rule_source not null default 'user',
  priority     int not null default 100,     -- menor = avaliada antes
  hits         int not null default 0,
  created_at   timestamptz not null default now(),
  unique (household_id, matcher)
);

create table import_batches (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references households(id) on delete cascade,
  account_id    uuid references accounts(id),
  card_id       uuid references credit_cards(id),
  file_name     text not null,
  format        import_format not null,
  status        import_status not null default 'reviewing',
  rows_total    int not null default 0,
  rows_imported int not null default 0,
  created_by    uuid not null references auth.users(id),
  created_at    timestamptz not null default now()
);

-- ============================================================
-- AUDITORIA
-- ============================================================
create table audit_logs (
  id           bigint generated always as identity primary key,
  household_id uuid not null,
  user_id      uuid,
  table_name   text not null,
  record_id    uuid,
  action       text not null,                -- insert | update | delete
  diff         jsonb,
  created_at   timestamptz not null default now()
);

-- ============================================================
-- ÍNDICES
-- ============================================================
create index idx_tx_household_date  on transactions (household_id, date desc);
create index idx_tx_account         on transactions (account_id) where account_id is not null;
create index idx_tx_invoice         on transactions (invoice_id) where invoice_id is not null;
create index idx_tx_category        on transactions (category_id);
create index idx_tx_pending_due     on transactions (household_id, due_date) where status = 'pending';
create unique index idx_tx_import_hash on transactions (household_id, import_hash) where import_hash is not null;
create index idx_invoices_card      on card_invoices (card_id, reference_month desc);
create index idx_rules_household    on categorization_rules (household_id, priority);
create index idx_audit_household    on audit_logs (household_id, created_at desc);
```

## 3. Notas de domínio

- **Estorno no cartão**: modelado como transação `income` com `card_id`? Não — o CHECK impede. Estorno entra como ajuste na fatura: transação `expense` com `amount_cents` positivo não representa; a solução adotada é permitir na Fase 6 um tipo dedicado OU relaxar o CHECK para `type in ('expense','income')` quando `card_id` presente. **Decisão adiada para a Fase 6 com teste real de fatura** — registrada aqui para não se perder.
- **Saldo de conta** = `initial_balance_cents` + Σ (`income` cleared) − Σ (`expense` cleared) − Σ (`transfer_out`) + Σ (`transfer_in`), via view `account_balances`. Sem coluna de saldo materializada no MVP (volume pequeno; otimizar só com evidência).
- **Fatura em aberto de um cartão** = Σ transações da invoice `open`/`closed` não paga.

## 4. RLS (Row Level Security)

Padrão único para todas as tabelas com `household_id`:

```sql
-- Helper: households do usuário logado
create or replace function private.user_household_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select household_id from public.household_members
  where user_id = (select auth.uid());
$$;

-- Exemplo (repetido por tabela):
alter table transactions enable row level security;

create policy "select own household" on transactions for select
  using (household_id in (select private.user_household_ids()));
create policy "insert own household" on transactions for insert
  with check (household_id in (select private.user_household_ids()));
create policy "update own household" on transactions for update
  using (household_id in (select private.user_household_ids()));
create policy "delete own household" on transactions for delete
  using (household_id in (select private.user_household_ids()));
```

Casos especiais:
- `profiles`: `id = auth.uid()` para escrita; leitura liberada para membros do mesmo household.
- `institutions`: leitura para `authenticated`, escrita bloqueada (seed via service role).
- `household_members`: membro lê os membros do próprio household; só `owner` insere/remove.
- `audit_logs`: insert via trigger (`security definer`); select só para membros; update/delete bloqueados.
- Storage bucket `attachments`: policy por prefixo `household_id/` no path.

## 5. Triggers e automações de banco

```sql
-- 1) Novo usuário → profile + household + membership(owner) + categorias seed
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- 2) updated_at automático em transactions
-- 3) audit_logs via trigger em transactions, accounts, credit_cards, budgets, goals
```

Categorias seed (kind/nome/ícone): Moradia, Alimentação, Mercado, Transporte, Saúde, Educação, Lazer, Assinaturas, Vestuário, Pets, Impostos, Outros (expense); Salário, Freelance, Rendimentos, Reembolso, Outros (income).

## 6. Testes de RLS (Fase 2)

Script SQL com dois usuários fake verificando: A não lê/escreve dados do household de B; membro não-owner não remove membros; anon não lê nada.
