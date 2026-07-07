-- ============================================================
-- FinHub — 0003: Row Level Security
-- ============================================================

-- ---------- PADRÃO: tabelas com household_id ----------
do $$
declare t text;
begin
  foreach t in array array[
    'accounts','credit_cards','card_invoices','categories','tags',
    'installment_groups','recurring_rules','transactions','attachments',
    'budgets','goals','goal_contributions','categorization_rules',
    'import_batches','ai_insights'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %1$s_select on public.%1$I for select using (household_id in (select private.user_household_ids()))', t);
    execute format(
      'create policy %1$s_insert on public.%1$I for insert with check (household_id in (select private.user_household_ids()))', t);
    execute format(
      'create policy %1$s_update on public.%1$I for update using (household_id in (select private.user_household_ids())) with check (household_id in (select private.user_household_ids()))', t);
    execute format(
      'create policy %1$s_delete on public.%1$I for delete using (household_id in (select private.user_household_ids()))', t);
  end loop;
end $$;

-- ---------- households ----------
alter table households enable row level security;
create policy households_select on households for select
  using (id in (select private.user_household_ids()));
create policy households_insert on households for insert
  to authenticated with check (true);  -- trigger torna o criador owner
create policy households_update on households for update
  using (private.is_household_owner(id));
create policy households_delete on households for delete
  using (private.is_household_owner(id));

-- ---------- household_members ----------
alter table household_members enable row level security;
create policy members_select on household_members for select
  using (household_id in (select private.user_household_ids()));
create policy members_insert on household_members for insert
  with check (private.is_household_owner(household_id));
create policy members_update on household_members for update
  using (private.is_household_owner(household_id));
create policy members_delete on household_members for delete
  using (private.is_household_owner(household_id) or user_id = (select auth.uid()));

-- ---------- profiles ----------
alter table profiles enable row level security;
create policy profiles_select on profiles for select
  using (
    id = (select auth.uid())
    or exists (
      select 1 from household_members m
      where m.user_id = profiles.id
        and m.household_id in (select private.user_household_ids())
    )
  );
create policy profiles_insert on profiles for insert
  with check (id = (select auth.uid()));
create policy profiles_update on profiles for update
  using (id = (select auth.uid()));

-- ---------- institutions (catálogo global, somente leitura) ----------
alter table institutions enable row level security;
create policy institutions_select on institutions for select to authenticated using (true);

-- ---------- transaction_tags (sem household_id: via transação) ----------
alter table transaction_tags enable row level security;
create policy txtags_select on transaction_tags for select
  using (exists (select 1 from transactions t where t.id = transaction_id
                 and t.household_id in (select private.user_household_ids())));
create policy txtags_insert on transaction_tags for insert
  with check (exists (select 1 from transactions t where t.id = transaction_id
                      and t.household_id in (select private.user_household_ids())));
create policy txtags_delete on transaction_tags for delete
  using (exists (select 1 from transactions t where t.id = transaction_id
                 and t.household_id in (select private.user_household_ids())));

-- ---------- audit_logs (escrita só via trigger security definer) ----------
alter table audit_logs enable row level security;
create policy audit_select on audit_logs for select
  using (household_id in (select private.user_household_ids()));

-- ============================================================
-- STORAGE: bucket de anexos (path: {household_id}/{transaction_id}/{arquivo})
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760,
        array['image/png','image/jpeg','image/webp','application/pdf'])
on conflict (id) do nothing;

create policy attachments_read on storage.objects for select to authenticated
  using (bucket_id = 'attachments'
         and (storage.foldername(name))[1] in (select h::text from private.user_household_ids() h));
create policy attachments_write on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments'
              and (storage.foldername(name))[1] in (select h::text from private.user_household_ids() h));
create policy attachments_delete on storage.objects for delete to authenticated
  using (bucket_id = 'attachments'
         and (storage.foldername(name))[1] in (select h::text from private.user_household_ids() h));
