-- ============================================================
-- Teste de fumaça de RLS — rodar no SQL Editor do Supabase
-- (após aplicar 0001–0003 e seed). Roda tudo em uma transação
-- e dá ROLLBACK no final: não deixa lixo no banco.
-- Espera-se: todas as linhas de resultado com ok = true.
-- ============================================================
begin;

-- Cria dois usuários fake direto em auth.users (dispara handle_new_user)
insert into auth.users (id, email, raw_user_meta_data, instance_id, aud, role)
values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.dev', '{"full_name":"Usuária A"}', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.dev', '{"full_name":"Usuário B"}', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');

-- Household e conta do usuário A (como superuser, bypassa RLS)
do $$
declare
  hid_a uuid;
begin
  select household_id into hid_a from profiles where id = '00000000-0000-0000-0000-00000000000a';
  insert into accounts (household_id, name, initial_balance_cents)
    values (hid_a, 'Conta A', 100000);
  insert into transactions (household_id, type, description, amount_cents, date, account_id, created_by)
    select hid_a, 'expense', 'Gasto secreto de A', 5000, current_date, a.id, '00000000-0000-0000-0000-00000000000a'
    from accounts a where a.household_id = hid_a limit 1;
end $$;

-- ===== Simula sessão do usuário B =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';

select 'B não vê contas de A'        as teste, count(*) = 0 as ok from accounts where name = 'Conta A'
union all
select 'B não vê transações de A',    count(*) = 0 from transactions where description = 'Gasto secreto de A'
union all
select 'B não vê household de A',     count(*) = 0 from households h
  where h.id = (select household_id from household_members where user_id = '00000000-0000-0000-0000-00000000000a' limit 1)
union all
select 'B vê o próprio household',    count(*) = 1 from households
union all
select 'B vê as próprias categorias seed', count(*) > 0 from categories
union all
select 'B lê catálogo de instituições', count(*) > 0 from institutions;

-- B não consegue inserir no household de A
do $$
declare
  hid_a uuid;
  blocked boolean := false;
begin
  select household_id into hid_a from public.household_members
    where user_id = '00000000-0000-0000-0000-00000000000a' limit 1;
  begin
    insert into public.accounts (household_id, name) values (hid_a, 'Invasão');
  exception when others then
    blocked := true;
  end;
  if not blocked then
    raise exception 'FALHA DE SEGURANÇA: B inseriu conta no household de A';
  end if;
  raise notice 'OK: insert cross-household bloqueado';
end $$;

-- ===== Simula sessão do usuário A =====
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select 'A vê a própria conta'      as teste, count(*) = 1 as ok from accounts where name = 'Conta A'
union all
select 'A vê a própria transação',  count(*) = 1 from transactions where description = 'Gasto secreto de A'
union all
select 'Saldo da view bate (1000 - 50)', bool_and(balance_cents = 95000) from account_balances;

rollback;
