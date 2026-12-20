-- ============================================================
-- FinHub — 0006: sincronização bancária automática
--   * Open Finance via Pluggy (plano pessoal "Meu Pluggy"), 1×/dia
--   * Atalho do iPhone (automação "Transação" da Carteira / Apple Pay), em tempo real
-- Uma compra pode chegar pelos dois caminhos: o Atalho cria na hora e,
-- dias depois, o Pluggy traz a mesma compra. A sincronização "adota" o
-- lançamento do Atalho (grava external_id nele) em vez de criar outro.
-- ============================================================

create type bank_link_provider as enum ('pluggy', 'apple_pay');

-- De onde veio o lançamento quando foi criado automaticamente.
-- null = digitado à mão, recorrência ou importação de arquivo.
create type transaction_origin as enum ('pluggy', 'apple_pay');

-- Vínculo entre uma fonte externa e uma conta/cartão do FinHub.
--   pluggy    → external_id = id da conta no Pluggy (uma por conta corrente / cartão)
--   apple_pay → external_id = nome do cartão na Carteira, normalizado
create table bank_links (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references households(id) on delete cascade,
  provider       bank_link_provider not null,
  external_id    text not null,
  label          text not null,
  account_id     uuid references accounts(id) on delete cascade,
  card_id        uuid references credit_cards(id) on delete cascade,
  -- usuário em nome de quem os lançamentos automáticos são criados
  created_by     uuid not null references auth.users(id),
  last_synced_at timestamptz,
  last_error     text,
  created_at     timestamptz not null default now(),
  unique (household_id, provider, external_id),
  check (num_nonnulls(account_id, card_id) = 1)
);

create index idx_bank_links_provider on bank_links (provider, external_id);

alter table bank_links enable row level security;
create policy bank_links_select on bank_links for select
  using (household_id in (select private.user_household_ids()));
create policy bank_links_insert on bank_links for insert
  with check (household_id in (select private.user_household_ids()));
create policy bank_links_update on bank_links for update
  using (household_id in (select private.user_household_ids()))
  with check (household_id in (select private.user_household_ids()));
create policy bank_links_delete on bank_links for delete
  using (household_id in (select private.user_household_ids()));

-- ---------- transações: origem + id externo ----------
alter table transactions
  add column if not exists origin transaction_origin,
  add column if not exists external_id text;

-- O mesmo lançamento do banco nunca entra duas vezes.
create unique index if not exists idx_tx_external_id
  on transactions (household_id, external_id) where external_id is not null;

-- Busca de candidatos para o filtro de duplicadas (mesma conta/cartão, valor e data próxima).
create index if not exists idx_tx_dedupe_account
  on transactions (account_id, amount_cents, date) where account_id is not null;
create index if not exists idx_tx_dedupe_card
  on transactions (card_id, amount_cents, date) where card_id is not null;
