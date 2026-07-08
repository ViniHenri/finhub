-- ============================================================
-- FinHub — 0005: pacote de regras de categorização inicial
-- Comerciantes brasileiros comuns → categorias seed.
-- Matchers já NORMALIZADOS (minúsculo, sem acento) p/ casar com
-- core/categorization.ts. Prioridade menor = avaliada antes:
--   marcas específicas (50-60) vencem termos genéricos (65-70) e
--   financeiros amplos como iof/tarifa (80-90).
-- ============================================================

create or replace function private.seed_default_rules(hid uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.categorization_rules (household_id, matcher, category_id, source, priority)
  select hid, v.matcher, c.id, 'system', v.priority
  from (values
    -- Transporte / combustível / viagem
    ('shell','Transporte',50), ('ipiranga','Transporte',50), ('petrobras','Transporte',50),
    ('posto','Transporte',60), ('gasolina','Transporte',60), ('autoposto','Transporte',55),
    ('uber','Transporte',50), ('cabify','Transporte',50), ('99app','Transporte',50),
    ('estapar','Transporte',50), ('estacionamento','Transporte',60), ('sem parar','Transporte',50),
    ('latam','Transporte',50), ('gol linhas','Transporte',50), ('azul viagens','Transporte',50),
    ('buser','Transporte',50), ('blablacar','Transporte',50),
    -- Alimentação
    ('ifood','Alimentação',50), ('rappi','Alimentação',50), ('restaurante','Alimentação',60),
    ('lanchonete','Alimentação',60), ('pizzaria','Alimentação',60), ('hamburgueria','Alimentação',60),
    ('padaria','Alimentação',60), ('cafeteria','Alimentação',60), ('sorveteria','Alimentação',60),
    ('mcdonald','Alimentação',50), ('burger king','Alimentação',50), ('subway','Alimentação',50),
    ('outback','Alimentação',50), ('habib','Alimentação',50), ('spoleto','Alimentação',50),
    ('madero','Alimentação',50), ('china in box','Alimentação',50), ('girafas','Alimentação',50),
    -- Mercado
    ('mercado','Mercado',70), ('supermercado','Mercado',60), ('atacadao','Mercado',50),
    ('assai','Mercado',50), ('carrefour','Mercado',50), ('pao de acucar','Mercado',50),
    ('hortifruti','Mercado',55), ('sacolao','Mercado',60), ('acougue','Mercado',60),
    ('swift','Mercado',50), ('sonda','Mercado',50), ('tenda atacado','Mercado',50),
    ('sams club','Mercado',50), ('bompreco','Mercado',50),
    -- Assinaturas / serviços digitais
    ('netflix','Assinaturas',50), ('spotify','Assinaturas',50), ('disney','Assinaturas',50),
    ('hbo','Assinaturas',50), ('amazon prime','Assinaturas',50), ('prime video','Assinaturas',50),
    ('youtube','Assinaturas',55), ('openai','Assinaturas',50), ('chatgpt','Assinaturas',50),
    ('claude','Assinaturas',50), ('anthropic','Assinaturas',50), ('apple com','Assinaturas',50),
    ('icloud','Assinaturas',50), ('microsoft','Assinaturas',50), ('adobe','Assinaturas',50),
    ('wellhub','Assinaturas',50), ('gympass','Assinaturas',50), ('playstation','Assinaturas',50),
    ('steam','Assinaturas',55), ('xbox','Assinaturas',50), ('canva','Assinaturas',50),
    ('notion','Assinaturas',50), ('paramount','Assinaturas',50), ('deezer','Assinaturas',50),
    -- Saúde
    ('farmacia','Saúde',55), ('drogaria','Saúde',55), ('drogasil','Saúde',50),
    ('droga raia','Saúde',50), ('pacheco','Saúde',50), ('panvel','Saúde',50),
    ('pague menos','Saúde',50), ('laboratorio','Saúde',60), ('hospital','Saúde',60),
    ('clinica','Saúde',60), ('unimed','Saúde',50), ('hapvida','Saúde',50), ('dentista','Saúde',60),
    -- Educação
    ('udemy','Educação',50), ('alura','Educação',50), ('coursera','Educação',50),
    ('hotmart','Educação',55), ('faculdade','Educação',60), ('universidade','Educação',60),
    ('escola','Educação',60),
    -- Vestuário
    ('shein','Vestuário',50), ('renner','Vestuário',50), ('riachuelo','Vestuário',50),
    ('zara','Vestuário',50), ('nike','Vestuário',50), ('adidas','Vestuário',50),
    ('centauro','Vestuário',50), ('netshoes','Vestuário',50), ('dafiti','Vestuário',50),
    ('hering','Vestuário',50),
    -- Lazer
    ('cinema','Lazer',55), ('cinemark','Lazer',50), ('ingresso','Lazer',55), ('teatro','Lazer',60),
    -- Pets
    ('petz','Pets',50), ('cobasi','Pets',50), ('petshop','Pets',55),
    ('veterinar','Pets',60), ('petlove','Pets',50),
    -- Moradia / contas de casa
    ('aluguel','Moradia',55), ('condominio','Moradia',55), ('enel','Moradia',50),
    ('cpfl','Moradia',50), ('sabesp','Moradia',50), ('comgas','Moradia',50),
    ('copasa','Moradia',50), ('energia','Moradia',65), ('internet','Moradia',65),
    ('vivo fibra','Moradia',55),
    -- Impostos / encargos (amplos → prioridade alta p/ marcas vencerem)
    ('iof','Impostos',85), ('tarifa','Impostos',85), ('anuidade','Impostos',80),
    ('imposto','Impostos',80), ('darf','Impostos',70), ('ipva','Impostos',60),
    ('iptu','Impostos',60), ('juros','Impostos',85)
  ) as v(matcher, cat, priority)
  join public.categories c
    on c.household_id = hid and c.kind = 'expense' and c.name = v.cat
  on conflict (household_id, matcher) do nothing;
end;
$$;

-- Aplica às famílias já existentes (não sobrescreve regras que o usuário já criou).
do $$
declare h record;
begin
  for h in select id from public.households loop
    perform private.seed_default_rules(h.id);
  end loop;
end $$;

-- Passa a criar as regras também para novos cadastros.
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
  perform private.seed_default_rules(hid);
  return new;
end;
$$;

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
    perform private.seed_default_rules(new.id);
  end if;
  return new;
end;
$$;
