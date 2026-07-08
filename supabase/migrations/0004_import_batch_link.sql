-- ============================================================
-- FinHub — 0004: vincula transações ao lote de importação
-- (permite "desfazer importação" com um clique)
-- ============================================================

alter table transactions
  add column if not exists import_batch_id uuid references import_batches(id) on delete set null;

create index if not exists idx_tx_import_batch
  on transactions (import_batch_id) where import_batch_id is not null;

-- Reescreve import_transactions para gravar o import_batch_id em cada linha.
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
