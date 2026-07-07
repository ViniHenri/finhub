-- FinHub — seed: instituições financeiras (catálogo global)
insert into institutions (slug, name, color) values
  ('nubank',       'Nubank',        '#820ad1'),
  ('inter',        'Inter',         '#ff7a00'),
  ('c6',           'C6 Bank',       '#1a1a1a'),
  ('itau',         'Itaú',          '#ec7000'),
  ('bradesco',     'Bradesco',      '#cc092f'),
  ('santander',    'Santander',     '#ec0000'),
  ('bb',           'Banco do Brasil', '#f8d117'),
  ('caixa',        'Caixa',         '#005ca9'),
  ('btg',          'BTG Pactual',   '#0d2535'),
  ('xp',           'XP',            '#0d0d0d'),
  ('picpay',       'PicPay',        '#21c25e'),
  ('mercadopago',  'Mercado Pago',  '#009ee3'),
  ('sicoob',       'Sicoob',        '#003641'),
  ('sicredi',      'Sicredi',       '#3fa110'),
  ('neon',         'Neon',          '#00e6c3'),
  ('will',         'Will Bank',     '#ffd500'),
  ('wallet',       'Carteira (dinheiro)', '#8b8b8b'),
  ('other',        'Outra instituição', '#8b8b8b')
on conflict (slug) do nothing;
