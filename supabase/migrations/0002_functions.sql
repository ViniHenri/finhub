-- ============================================================
-- FinHub — 0002: funções, triggers, views e RPCs
-- ============================================================

-- ---------- HELPERS DE AUTORIZAÇÃO ----------
create or replace function private.user_household_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select household_id from public.household_members
  where user_id = (select auth.uid());
$$;

create or replace function private.is_household_owner(hid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.household_members
    where household_id = hid and user_id = (select auth.uid()) and role = 'owner'
  );
$$;

-- ---------- SEED DE CATEGORIAS ----------
create or replace function private.seed_default_categories(hid uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.categories (household_id, kind, name, color, icon, is_system) values
    (hid, 'expense', 'Moradia',      '#e07a5f', 'home', true),
    (hid, 'expense', 'Alimentação',  '#f2a65a', 'utensils', true),
    (hid, 'expense', 'Mercado',      '#e8b04b', 'shopping-cart', true),
    (hid, 'expense', 'Transporte',   '#6b9ac4', 'car', true),
    (hid, 'expense', 'Saúde',        '#e5738f', 'heart-pulse', true),
    (hid, 'expense', 'Educação',     '#8e7cc3', 'graduation-cap', true),
    (hid, 'expense', 'Lazer',        '#66b2a0', 'gamepad-2', true),
    (hid, 'expense', 'Assinaturas',  '#7f9cf5', 'repeat', true),
    (hid, 'expense', 'Vestuário',    '#c98bb9', 'shirt', true),
    (hid, 'expense', 'Pets',         '#a3b18a', 'paw-print', true),
    (hid, 'expense', 'Impostos',     '#9a8c98', 'landmark', true),
    (hid, 'expense', 'Outros',       '#8b8b8b', 'circle-ellipsis', true),
    (hid, 'income',  'Salário',      '#57a773', 'briefcase', true),
    (hid, 'income',  'Freelance',    '#4d9de0', 'laptop', true),
    (hid, 'income',  'Rendimentos',  '#63b995', 'trending-up', true),
    (hid, 'income',  'Reembolso',    '#88a09e', 'rotate-ccw', true),
    (hid, 'income',  'Outros',       '#8b8b8b', 'circle-ellipsis', true);
end;
$$;

-- ---------- NOVO USUÁRIO ----------
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  hid uuid;
begin
  insert into public.households (name) values ('Minha família') returning id into hid;
  insert into public.household_members (household_id, user_id, role) values (hid, new.id, 'owner');
  insert into public.profiles (id, full_name, household_id)
    values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)), hid);
  perform private.seed_default_categories(hid);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------- updated_at ----------
create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_tx_updated_at
  before update on transactions
  for each row execute function private.set_updated_at();

-- ---------- AUDITORIA ----------
create or replace function private.write_audit_log()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  rec record;
  d jsonb;
begin
  rec := coalesce(new, old);
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(n.key, jsonb_build_object('old', o.value, 'new', n.value)) into d
    from jsonb_each(to_jsonb(old)) o
    join jsonb_each(to_jsonb(new)) n on n.key = o.key
    where n.value is distinct from o.value;
  elsif tg_op = 'INSERT' then
    d := to_jsonb(new);
  else
    d := to_jsonb(old);
  end if;
  insert into public.audit_logs (household_id, user_id, table_name, record_id, action, diff)
    values (rec.household_id, auth.uid(), tg_table_name, rec.id, lower(tg_op), d);
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['transactions','accounts','credit_cards','categories','budgets','goals','recurring_rules','card_invoices'] loop
    execute format('create trigger trg_audit_%1$s after insert or update or delete on public.%1$I for each row execute function private.write_audit_log()', t);
  end loop;
end $$;

-- ---------- HOUSEHOLD CRIADO PELO APP ----------
-- Quem cria um household (fora do fluxo de signup) vira owner automaticamente.
create or replace function private.handle_new_household()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null then
    insert into public.household_members (household_id, user_id, role)
      values (new.id, auth.uid(), 'owner')
      on conflict do nothing;
    perform private.seed_default_categories(new.id);
  end if;
  return new;
end;
$$;

create trigger on_household_created
  after insert on households
  for each row execute function private.handle_new_household();

-- ============================================================
-- VIEWS (security_invoker: RLS das tabelas base se aplica)
-- ============================================================
create view account_balances with (security_invoker = true) as
select
  a.id as account_id,
  a.household_id,
  a.initial_balance_cents + coalesce(sum(
    case
      when t.status = 'cleared' and t.type in ('income', 'transfer_in') then t.amount_cents
      when t.status = 'cleared' and t.type in ('expense', 'transfer_out') then -t.amount_cents
      else 0
    end
  ), 0) as balance_cents
from accounts a
left join transactions t on t.account_id = a.id
group by a.id;

create view invoice_totals with (security_invoker = true) as
select
  i.id as invoice_id,
  i.household_id,
  coalesce(sum(case when t.type = 'expense' then t.amount_cents else -t.amount_cents end), 0) as total_cents
from card_invoices i
left join transactions t on t.invoice_id = i.id
group by i.id;

create view card_used_limits with (security_invoker = true) as
select
  c.id as card_id,
  c.household_id,
  coalesce(sum(it.total_cents) filter (where i.status <> 'paid'), 0) as used_cents
from credit_cards c
left join card_invoices i on i.card_id = c.id
left join invoice_totals it on it.invoice_id = i.id
group by c.id;

-- ============================================================
-- RPCs DE DOMÍNIO (security invoker — RLS se aplica)
-- ============================================================

-- Fatura do cartão para uma data de compra.
-- Regra: compra até o dia de fechamento (inclusive) entra na fatura do mês;
-- depois do fechamento, na fatura do mês seguinte.
create or replace function public.get_or_create_invoice(p_card_id uuid, p_date date)
returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_card public.credit_cards%rowtype;
  v_ref date;
  v_closing date;
  v_due date;
  v_id uuid;
begin
  select * into v_card from public.credit_cards where id = p_card_id;
  if not found then raise exception 'Cartão não encontrado'; end if;

  if extract(day from p_date) <= v_card.closing_day then
    v_ref := date_trunc('month', p_date)::date;
  else
    v_ref := (date_trunc('month', p_date) + interval '1 month')::date;
  end if;

  v_closing := v_ref + (v_card.closing_day - 1);
  if v_card.due_day > v_card.closing_day then
    v_due := v_ref + (v_card.due_day - 1);
  else
    v_due := (date_trunc('month', v_ref) + interval '1 month')::date + (v_card.due_day - 1);
  end if;

  insert into public.card_invoices (household_id, card_id, reference_month, closing_date, due_date)
    values (v_card.household_id, p_card_id, v_ref, v_closing, v_due)
    on conflict (card_id, reference_month) do update set card_id = excluded.card_id
    returning id into v_id;
  return v_id;
end;
$$;

-- Transferência entre contas: par atômico.
create or replace function public.create_transfer(
  p_from_account uuid, p_to_account uuid, p_amount_cents bigint,
  p_date date, p_description text default null
)
returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_group uuid := gen_random_uuid();
  v_household uuid;
  v_desc text;
begin
  if p_from_account = p_to_account then raise exception 'Contas de origem e destino iguais'; end if;
  if p_amount_cents <= 0 then raise exception 'Valor deve ser positivo'; end if;
  select household_id into v_household from public.accounts where id = p_from_account;
  v_desc := coalesce(nullif(trim(p_description), ''), 'Transferência');

  insert into public.transactions (household_id, type, status, description, amount_cents, date, account_id, transfer_group_id, created_by)
    values (v_household, 'transfer_out', 'cleared', v_desc, p_amount_cents, p_date, p_from_account, v_group, auth.uid());
  insert into public.transactions (household_id, type, status, description, amount_cents, date, account_id, transfer_group_id, created_by)
    values (v_household, 'transfer_in', 'cleared', v_desc, p_amount_cents, p_date, p_to_account, v_group, auth.uid());
  return v_group;
end;
$$;

-- Compra parcelada no cartão: grupo + N transações em N faturas.
create or replace function public.create_installment_purchase(
  p_card_id uuid, p_description text, p_total_cents bigint,
  p_count smallint, p_first_date date, p_category_id uuid default null,
  p_responsible uuid default null
)
returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_household uuid;
  v_group uuid;
  v_base bigint;
  v_rest bigint;
  v_amount bigint;
  v_date date;
  v_invoice uuid;
  i int;
begin
  if p_total_cents <= 0 then raise exception 'Valor deve ser positivo'; end if;
  if p_count < 2 then raise exception 'Parcelamento exige ao menos 2 parcelas'; end if;
  select household_id into v_household from public.credit_cards where id = p_card_id;

  insert into public.installment_groups (household_id, description, total_amount_cents, installments_count)
    values (v_household, p_description, p_total_cents, p_count) returning id into v_group;

  v_base := p_total_cents / p_count;
  v_rest := p_total_cents - v_base * p_count; -- resto vai na 1ª parcela

  for i in 1..p_count loop
    v_amount := v_base + case when i = 1 then v_rest else 0 end;
    v_date := (p_first_date + (i - 1) * interval '1 month')::date;
    v_invoice := public.get_or_create_invoice(p_card_id, v_date);
    insert into public.transactions (household_id, type, status, description, amount_cents, date,
      card_id, invoice_id, category_id, installment_group_id, installment_number, responsible_user_id, created_by)
    values (v_household, 'expense', 'cleared', p_description || ' (' || i || '/' || p_count || ')',
      v_amount, v_date, p_card_id, v_invoice, p_category_id, v_group, i, p_responsible, auth.uid());
  end loop;
  return v_group;
end;
$$;

-- Pagamento de fatura: transação na conta + fatura paga (atômico).
create or replace function public.pay_invoice(
  p_invoice_id uuid, p_account_id uuid, p_amount_cents bigint, p_date date
)
returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_invoice public.card_invoices%rowtype;
  v_card_name text;
  v_tx uuid;
begin
  select * into v_invoice from public.card_invoices where id = p_invoice_id;
  if not found then raise exception 'Fatura não encontrada'; end if;
  if v_invoice.status = 'paid' then raise exception 'Fatura já paga'; end if;
  if p_amount_cents <= 0 then raise exception 'Valor deve ser positivo'; end if;
  select name into v_card_name from public.credit_cards where id = v_invoice.card_id;

  insert into public.transactions (household_id, type, status, description, amount_cents, date, account_id, created_by)
    values (v_invoice.household_id, 'expense', 'cleared',
      'Pagamento fatura ' || v_card_name || ' ' || to_char(v_invoice.reference_month, 'MM/YYYY'),
      p_amount_cents, p_date, p_account_id, auth.uid())
    returning id into v_tx;

  update public.card_invoices
    set status = 'paid', paid_at = now(), payment_transaction_id = v_tx
    where id = p_invoice_id;
  return v_tx;
end;
$$;

-- Reabrir fatura (desfaz pagamento).
create or replace function public.reopen_invoice(p_invoice_id uuid)
returns void
language plpgsql set search_path = ''
as $$
declare
  v_invoice public.card_invoices%rowtype;
begin
  select * into v_invoice from public.card_invoices where id = p_invoice_id;
  if not found then raise exception 'Fatura não encontrada'; end if;
  if v_invoice.status <> 'paid' then raise exception 'Fatura não está paga'; end if;

  update public.card_invoices
    set status = case when v_invoice.closing_date < current_date then 'closed' else 'open' end::public.invoice_status,
        paid_at = null, payment_transaction_id = null
    where id = p_invoice_id;
  if v_invoice.payment_transaction_id is not null then
    delete from public.transactions where id = v_invoice.payment_transaction_id;
  end if;
end;
$$;

-- Importação em lote com dedup por import_hash.
create or replace function public.import_transactions(p_batch_id uuid, p_rows jsonb)
returns int
language plpgsql set search_path = ''
as $$
declare
  v_batch public.import_batches%rowtype;
  r jsonb;
  v_invoice uuid;
  v_count int := 0;
begin
  select * into v_batch from public.import_batches where id = p_batch_id;
  if not found then raise exception 'Lote não encontrado'; end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    begin
      if v_batch.card_id is not null then
        v_invoice := public.get_or_create_invoice(v_batch.card_id, (r ->> 'date')::date);
        insert into public.transactions (household_id, type, status, description, amount_cents, date,
          card_id, invoice_id, category_id, import_hash, import_batch_id, created_by)
        values (v_batch.household_id, (r ->> 'type')::public.transaction_type, 'cleared',
          r ->> 'description', (r ->> 'amount_cents')::bigint, (r ->> 'date')::date,
          v_batch.card_id, v_invoice, nullif(r ->> 'category_id', '')::uuid, r ->> 'import_hash', p_batch_id, auth.uid());
      else
        insert into public.transactions (household_id, type, status, description, amount_cents, date,
          account_id, category_id, import_hash, import_batch_id, created_by)
        values (v_batch.household_id, (r ->> 'type')::public.transaction_type, 'cleared',
          r ->> 'description', (r ->> 'amount_cents')::bigint, (r ->> 'date')::date,
          v_batch.account_id, nullif(r ->> 'category_id', '')::uuid, r ->> 'import_hash', p_batch_id, auth.uid());
      end if;
      v_count := v_count + 1;
    exception when unique_violation then
      -- duplicata (import_hash): ignora
      null;
    end;
  end loop;

  update public.import_batches
    set status = 'confirmed', rows_imported = v_count, rows = '[]'::jsonb
    where id = p_batch_id;
  return v_count;
end;
$$;

-- Adiciona membro existente ao household (apenas owner). O convite real por
-- e-mail (para quem ainda não tem conta) fica para a fase de billing/SaaS.
create or replace function public.add_member_by_email(p_household uuid, p_email text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid;
begin
  if not private.is_household_owner(p_household) then
    raise exception 'Apenas o dono do espaço pode adicionar membros';
  end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then
    raise exception 'Nenhuma conta encontrada com este e-mail. Peça para a pessoa criar a conta primeiro.';
  end if;
  insert into public.household_members (household_id, user_id, role)
    values (p_household, v_user, 'member')
    on conflict do nothing;
  update public.profiles set household_id = p_household where id = v_user;
end;
$$;

-- ============================================================
-- JOBS (service_role apenas — chamados pelos endpoints de cron)
-- ============================================================

-- Fecha faturas vencidas de fechamento.
create or replace function public.app_close_due_invoices()
returns int
language plpgsql security definer set search_path = ''
as $$
declare v_count int;
begin
  update public.card_invoices
    set status = 'closed'
    where status = 'open' and closing_date < current_date;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Materializa recorrências vencidas (idempotente: avança next_occurrence).
create or replace function public.app_materialize_recurrences()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_rule record;
  v_next date;
  v_invoice uuid;
  v_count int := 0;
begin
  for v_rule in
    select * from public.recurring_rules
    where active and next_occurrence <= current_date
    for update skip locked
  loop
    v_next := v_rule.next_occurrence;
    while v_next <= current_date and (v_rule.end_date is null or v_next <= v_rule.end_date) loop
      if v_rule.card_id is not null then
        v_invoice := public.get_or_create_invoice(v_rule.card_id, v_next);
        insert into public.transactions (household_id, type, status, description, amount_cents, date, due_date,
          card_id, invoice_id, category_id, recurring_rule_id, responsible_user_id, created_by)
        values (v_rule.household_id, v_rule.type, 'cleared', v_rule.description, v_rule.amount_cents, v_next, v_next,
          v_rule.card_id, v_invoice, v_rule.category_id, v_rule.id, v_rule.responsible_user_id, v_rule.created_by);
      else
        insert into public.transactions (household_id, type, status, description, amount_cents, date, due_date,
          account_id, category_id, recurring_rule_id, responsible_user_id, created_by)
        values (v_rule.household_id, v_rule.type, 'pending', v_rule.description, v_rule.amount_cents, v_next, v_next,
          v_rule.account_id, v_rule.category_id, v_rule.id, v_rule.responsible_user_id, v_rule.created_by);
      end if;
      v_count := v_count + 1;
      v_next := case v_rule.frequency
        when 'daily'   then (v_next + v_rule.interval_count * interval '1 day')::date
        when 'weekly'  then (v_next + v_rule.interval_count * interval '1 week')::date
        when 'monthly' then (v_next + v_rule.interval_count * interval '1 month')::date
        when 'yearly'  then (v_next + v_rule.interval_count * interval '1 year')::date
      end;
    end loop;

    update public.recurring_rules
      set next_occurrence = v_next,
          active = (v_rule.end_date is null or v_next <= v_rule.end_date)
      where id = v_rule.id;
  end loop;
  return v_count;
end;
$$;

-- Vencimentos próximos (para lembretes via n8n).
create or replace function public.app_upcoming_dues(p_days int default 3)
returns table (
  household_id uuid, description text, amount_cents bigint,
  due_date date, kind text, days_until int
)
language sql security definer set search_path = ''
as $$
  select t.household_id, t.description, t.amount_cents, t.due_date, 'transaction'::text,
         (t.due_date - current_date)
  from public.transactions t
  where t.status = 'pending' and t.due_date between current_date and current_date + p_days
  union all
  select i.household_id,
         'Fatura ' || c.name || ' ' || to_char(i.reference_month, 'MM/YYYY'),
         it.total_cents, i.due_date, 'invoice'::text,
         (i.due_date - current_date)
  from public.card_invoices i
  join public.credit_cards c on c.id = i.card_id
  join public.invoice_totals it on it.invoice_id = i.id
  where i.status = 'closed' and i.due_date between current_date and current_date + p_days;
$$;

-- Jobs são exclusivos do service_role.
revoke execute on function public.app_close_due_invoices() from public, anon, authenticated;
revoke execute on function public.app_materialize_recurrences() from public, anon, authenticated;
revoke execute on function public.app_upcoming_dues(int) from public, anon, authenticated;
