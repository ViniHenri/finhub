-- ============================================================
-- FinHub — 0001: enums e tabelas
-- Aplicar na ordem: 0001 → 0002 → 0003 → seed.sql
-- ============================================================

create schema if not exists private;

-- ---------- ENUMS ----------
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

-- ---------- WORKSPACE / IDENTIDADE ----------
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
  household_id uuid references households(id),
  created_at   timestamptz not null default now()
);

create table institutions (
  id       uuid primary key default gen_random_uuid(),
  slug     text not null unique,
  name     text not null,
  color    text,
  logo_url text
);

-- ---------- CADASTROS ----------
create table accounts (
  id                    uuid primary key default gen_random_uuid(),
  household_id          uuid not null references households(id) on delete cascade,
  owner_user_id         uuid references auth.users(id),
  institution_id        uuid references institutions(id),
  name                  text not null,
  type                  account_type not null default 'checking',
  initial_balance_cents bigint not null default 0,
  currency              char(3) not null default 'BRL',
  color                 text,
  icon                  text,
  display_order         int not null default 0,
  archived_at           timestamptz,
  created_at            timestamptz not null default now()
);

create table credit_cards (
  id                 uuid primary key default gen_random_uuid(),
  household_id       uuid not null references households(id) on delete cascade,
  owner_user_id      uuid references auth.users(id),
  institution_id     uuid references institutions(id),
  payment_account_id uuid references accounts(id),
  name               text not null,
  limit_cents        bigint not null default 0,
  closing_day        smallint not null check (closing_day between 1 and 28),
  due_day            smallint not null check (due_day between 1 and 28),
  color              text,
  display_order      int not null default 0,
  archived_at        timestamptz,
  created_at         timestamptz not null default now()
);

create table card_invoices (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references households(id) on delete cascade,
  card_id         uuid not null references credit_cards(id) on delete cascade,
  reference_month date not null,
  closing_date    date not null,
  due_date        date not null,
  status          invoice_status not null default 'open',
  paid_at         timestamptz,
  payment_transaction_id uuid,
  unique (card_id, reference_month),
  check (reference_month = date_trunc('month', reference_month)::date)
);

create table categories (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  parent_id    uuid references categories(id) on delete cascade,
  kind         category_kind not null,
  name         text not null,
  color        text not null default '#8b8b8b',
  icon         text,
  is_system    boolean not null default false,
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

-- ---------- LANÇAMENTOS ----------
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
  description   text not null,
  amount_cents  bigint not null check (amount_cents > 0),
  type          transaction_type not null check (type in ('income', 'expense')),
  category_id   uuid references categories(id) on delete set null,
  account_id    uuid references accounts(id) on delete cascade,
  card_id       uuid references credit_cards(id) on delete cascade,
  responsible_user_id uuid references auth.users(id),
  frequency     recurrence_freq not null default 'monthly',
  interval_count smallint not null default 1 check (interval_count between 1 and 60),
  start_date    date not null,
  end_date      date,
  next_occurrence date not null,
  active        boolean not null default true,
  created_by    uuid not null references auth.users(id),
  created_at    timestamptz not null default now(),
  check (num_nonnulls(account_id, card_id) = 1)
);

create table transactions (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references households(id) on delete cascade,
  type          transaction_type not null,
  status        transaction_status not null default 'cleared',
  description   text not null,
  amount_cents  bigint not null check (amount_cents > 0),
  date          date not null,
  due_date      date,
  account_id    uuid references accounts(id),
  card_id       uuid references credit_cards(id),
  invoice_id    uuid references card_invoices(id),
  category_id   uuid references categories(id) on delete set null,
  transfer_group_id    uuid,
  installment_group_id uuid references installment_groups(id) on delete cascade,
  installment_number   smallint,
  recurring_rule_id    uuid references recurring_rules(id) on delete set null,
  responsible_user_id  uuid references auth.users(id),
  notes         text,
  import_hash   text,
  created_by    uuid not null references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  -- invariantes de domínio
  check (num_nonnulls(account_id, card_id) = 1),
  check (card_id is null or invoice_id is not null),
  -- no cartão: despesa (compra) ou receita (estorno/crédito na fatura)
  check (card_id is null or type in ('expense', 'income')),
  check (type not in ('transfer_in','transfer_out') or (transfer_group_id is not null and category_id is null and account_id is not null)),
  check (type in ('transfer_in','transfer_out') or transfer_group_id is null)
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
  storage_path   text not null,
  file_name      text not null,
  mime_type      text not null,
  size_bytes     int not null,
  created_at     timestamptz not null default now()
);

-- ---------- PLANEJAMENTO ----------
create table budgets (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  category_id  uuid not null references categories(id) on delete cascade,
  month        date not null,
  amount_cents bigint not null check (amount_cents > 0),
  unique (household_id, category_id, month),
  check (month = date_trunc('month', month)::date)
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
  amount_cents   bigint not null,
  date           date not null,
  transaction_id uuid references transactions(id) on delete set null,
  created_at     timestamptz not null default now()
);

-- ---------- CATEGORIZAÇÃO / IMPORTAÇÃO ----------
create table categorization_rules (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  matcher      text not null,
  category_id  uuid not null references categories(id) on delete cascade,
  source       rule_source not null default 'user',
  priority     int not null default 100,
  hits         int not null default 0,
  created_at   timestamptz not null default now(),
  unique (household_id, matcher)
);

create table import_batches (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references households(id) on delete cascade,
  account_id    uuid references accounts(id) on delete set null,
  card_id       uuid references credit_cards(id) on delete set null,
  file_name     text not null,
  format        import_format not null,
  status        import_status not null default 'reviewing',
  -- linhas propostas aguardando revisão: [{date, description, amount_cents, type, category_id?, import_hash, duplicate}]
  rows          jsonb not null default '[]',
  rows_total    int not null default 0,
  rows_imported int not null default 0,
  created_by    uuid not null references auth.users(id),
  created_at    timestamptz not null default now()
);

-- ---------- IA ----------
create table ai_insights (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  kind         text not null check (kind in ('anomaly', 'summary', 'forecast', 'saving_tip')),
  title        text not null,
  body         text not null,
  dismissed_at timestamptz,
  created_at   timestamptz not null default now()
);

-- ---------- AUDITORIA ----------
create table audit_logs (
  id           bigint generated always as identity primary key,
  household_id uuid not null,
  user_id      uuid,
  table_name   text not null,
  record_id    uuid,
  action       text not null,
  diff         jsonb,
  created_at   timestamptz not null default now()
);

-- ---------- ÍNDICES ----------
create index idx_tx_household_date   on transactions (household_id, date desc);
create index idx_tx_account          on transactions (account_id) where account_id is not null;
create index idx_tx_invoice          on transactions (invoice_id) where invoice_id is not null;
create index idx_tx_category         on transactions (category_id);
create index idx_tx_pending_due      on transactions (household_id, due_date) where status = 'pending';
create index idx_tx_transfer_group   on transactions (transfer_group_id) where transfer_group_id is not null;
create index idx_tx_installment      on transactions (installment_group_id) where installment_group_id is not null;
create unique index idx_tx_import_hash on transactions (household_id, import_hash) where import_hash is not null;
create index idx_invoices_card       on card_invoices (card_id, reference_month desc);
create index idx_invoices_open       on card_invoices (status, closing_date) where status = 'open';
create index idx_rules_household     on categorization_rules (household_id, priority);
create index idx_recurring_due       on recurring_rules (next_occurrence) where active;
create index idx_audit_household     on audit_logs (household_id, created_at desc);
create index idx_categories_household on categories (household_id);
create index idx_accounts_household  on accounts (household_id);
create index idx_cards_household     on credit_cards (household_id);
