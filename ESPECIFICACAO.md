# 💰 Sistema Financeiro Familiar — Especificação Técnica

> Documento de especificação para desenvolvimento via Claude Code.
> Stack: Next.js + Supabase + Evolution API (WhatsApp)

---

## 1. Visão Geral

Sistema de controle financeiro para casal, com cadastro de boletos e cartões de crédito, integração bancária (Nubank, Inter, futuramente C6), relatórios e lembretes automáticos via WhatsApp.

**Usuários:** 2 (Vini + esposa), cada um com login próprio, visualizando dados individuais e compartilhados.

---

## 2. Stack Técnica

| Camada | Tecnologia |
|---|---|
| Frontend | Next.js (App Router) + TailwindCSS |
| Backend | Next.js API Routes / Server Actions |
| Banco de dados | Supabase (Postgres) |
| Autenticação | Supabase Auth |
| Mensageria | Evolution API (já em uso) |
| Hospedagem | Vercel |
| Jobs agendados | Vercel Cron Jobs ou Supabase Edge Functions (cron) |
| Integração bancária | Open Finance (Banco Central) + APIs específicas |

---

## 3. Fases de Desenvolvimento

### 🟢 Fase 1 — Fundação (cadastro manual)
Funciona 100% sem integração bancária. Prioridade máxima.

- Autenticação (2 usuários, Supabase Auth)
- Cadastro de contas/cartões (nome, banco, tipo, limite se cartão)
- Cadastro manual de lançamentos (boletos, despesas, receitas)
- Categorização manual (dropdown de categorias pré-definidas)
- Marcação de quem é o gasto: Vini / Esposa / Compartilhado
- Status do lançamento: pendente, pago, atrasado
- Dashboard simples: saldo do mês, total por categoria, próximos vencimentos

### 🟡 Fase 2 — WhatsApp (Evolution API)
- Lembrete automático de vencimento (D-3, D-1, dia do vencimento)
- Resumo semanal/mensal automático
- Comando por mensagem: "quanto gastei esse mês", "o que vence essa semana"
- Confirmação de pagamento via WhatsApp (responder "paguei" marca como pago)

### 🟠 Fase 3 — Integração bancária
- Importação de extrato via arquivo OFX/CSV (manual upload) — **mais simples, fazer primeiro**
- Integração via Open Finance com Nubank e Inter (puxa automático)
- C6 quando disponível via Open Finance

### 🔵 Fase 4 — Relatórios avançados
- Gráficos (gastos por categoria, evolução mensal, comparativo)
- Exportação em PDF
- Metas por categoria com alerta de limite
- Previsão de gastos do mês baseada em histórico

### 🟣 Fase 5 — Categorização por IA (última prioridade)
- Fallback de IA quando a categorização por regras não identificar a categoria
- Usar modelo econômico (ex: Claude Haiku) via API
- Custo estimado: baixo para o volume esperado (R$ poucos por mês)

---

## 4. Modelo de Dados (Supabase)

```sql
-- Usuários (gerenciado pelo Supabase Auth, tabela de perfil extra)
create table profiles (
  id uuid primary key references auth.users(id),
  nome text not null,
  created_at timestamptz default now()
);

-- Contas e cartões
create table accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  nome text not null,           -- ex: "Nubank Vini", "Inter Esposa"
  banco text not null,          -- nubank, inter, c6, outro
  tipo text not null,           -- 'corrente', 'cartao_credito'
  limite numeric,               -- se for cartão
  dia_fechamento int,           -- se for cartão
  dia_vencimento int,           -- se for cartão
  ativo boolean default true,
  created_at timestamptz default now()
);

-- Categorias
create table categories (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cor text,                     -- hex color para UI
  icone text,                   -- nome do ícone
  is_default boolean default false
);

-- Lançamentos (boletos, despesas, receitas)
create table transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id),
  category_id uuid references categories(id),
  responsavel text not null,     -- 'vini', 'esposa', 'compartilhado'
  descricao text not null,
  valor numeric not null,
  tipo text not null,            -- 'despesa', 'receita'
  data_vencimento date,
  data_pagamento date,
  status text default 'pendente', -- 'pendente', 'pago', 'atrasado'
  recorrente boolean default false,
  origem text default 'manual',  -- 'manual', 'ofx_import', 'open_finance'
  created_at timestamptz default now()
);

-- Lembretes enviados (controle de duplicidade)
create table reminders_sent (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid references transactions(id),
  tipo text not null,             -- 'd3', 'd1', 'dia'
  enviado_em timestamptz default now()
);

-- Metas por categoria (Fase 4)
create table budget_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  category_id uuid references categories(id),
  valor_limite numeric not null,
  mes_referencia date not null
);
```

---

## 5. Integração WhatsApp (Evolution API)

### 5.1 Lembretes automáticos
Cron job diário (ex: 8h da manhã) que:
1. Busca lançamentos com vencimento em D-3, D-1 e D-0
2. Verifica em `reminders_sent` se já foi enviado
3. Envia mensagem via Evolution API
4. Registra em `reminders_sent`

**Exemplo de mensagem:**
```
🔔 Lembrete de vencimento

📄 Conta de luz — R$ 180,00
📅 Vence amanhã (15/07)
💳 Cartão Nubank

Responda "paguei conta de luz" para marcar como pago.
```

### 5.2 Comandos via mensagem recebida
Webhook da Evolution API recebe mensagens e processa comandos simples:
- "quanto gastei esse mês" → soma transactions do mês atual
- "o que vence essa semana" → lista próximos 7 dias
- "paguei [descrição]" → marca transaction correspondente como pago

> 💡 Comandos mais complexos podem usar IA para interpretar a intenção (fase posterior).

### 5.3 Resumo periódico
Cron semanal/mensal enviando resumo formatado com total gasto, por categoria, comparação com mês anterior.

---

## 6. Integração Bancária — Detalhamento

### 6.1 Caminho recomendado (ordem de implementação)

**Passo 1 — Import manual de OFX/CSV** (mais rápido de implementar)
- Usuário baixa extrato do app do banco
- Faz upload no sistema
- Parser identifica transações e sugere categoria
- Usuário confirma/ajusta antes de salvar

**Passo 2 — Open Finance (Banco Central)**
- Requer registro como "Iniciador de Transação" ou uso de um agregador (ex: Pluggy, Belvo) que já tem o credenciamento feito — **recomendado começar por aqui**, evita burocracia regulatória
- Pluggy e Belvo oferecem APIs que conectam a múltiplos bancos brasileiros (Nubank, Inter, C6, etc.) via Open Finance, com um SDK pronto
- Fluxo: usuário autoriza conexão → agregador retorna transações → sistema sincroniza com `transactions`

> ⚠️ Importante: criar uma integração direta com Open Finance como pessoa física/pequeno desenvolvedor tem barreira regulatória alta. **Usar um agregador (Pluggy/Belvo) é o caminho realista**, eles cobram por conta conectada mas resolvem toda a complexidade de credenciamento, segurança e manutenção das integrações por banco.

### 6.2 Custos esperados (agregadores)
Pluggy e Belvo têm planos com free tier limitado e cobrança por conexão ativa acima disso — vale checar os preços atuais diretamente no site de cada um antes de decidir, pois mudam com frequência.

---

## 7. Categorização (Fase 1 vs Fase 5)

### Fase 1 — Manual
Usuário escolhe categoria em dropdown ao cadastrar.

### Fase 3/4 — Por regras (sem custo de IA)
```
"ifood" | "rappi" → Alimentação
"uber" | "99" → Transporte
"netflix" | "spotify" | "amazon prime" → Assinaturas
"posto" | "shell" | "ipiranga" → Combustível
```
Tabela de regras editável pelo próprio usuário no sistema.

### Fase 5 — IA como fallback
Só aciona quando nenhuma regra bateu. Envia a descrição da transação para um modelo econômico (Claude Haiku via API) pedindo a categoria mais provável dentre a lista cadastrada. Custo estimado muito baixo dado o volume mensal de um casal (dezenas a poucas centenas de transações).

---

## 8. Estrutura de Páginas (Next.js)

```
/                       → Dashboard (resumo geral)
/login                  → Autenticação
/contas                 → Gerenciar contas e cartões
/lancamentos            → Lista de lançamentos (filtros por mês, categoria, responsável)
/lancamentos/novo       → Cadastro manual
/importar               → Upload de OFX/CSV
/relatorios             → Gráficos e exportação PDF
/metas                  → Metas por categoria (Fase 4)
/configuracoes          → Categorias, regras de categorização, conexões bancárias
```

---

## 9. Variáveis de Ambiente Necessárias

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

EVOLUTION_API_URL=
EVOLUTION_API_KEY=
EVOLUTION_INSTANCE_NAME=

# Fase 3+
PLUGGY_CLIENT_ID=
PLUGGY_CLIENT_SECRET=

# Fase 5
ANTHROPIC_API_KEY=
```

---

## 10. Resumo de Prioridades

| Ordem | Item | Complexidade |
|---|---|---|
| 1 | Cadastro manual (contas, lançamentos, categorias) | Baixa |
| 2 | Dashboard básico | Baixa |
| 3 | Lembretes WhatsApp (Evolution) | Média |
| 4 | Comandos via WhatsApp | Média |
| 5 | Import OFX/CSV manual | Média |
| 6 | Relatórios e gráficos | Média |
| 7 | Open Finance via Pluggy/Belvo | Alta (depende de terceiro) |
| 8 | Metas e previsões | Média |
| 9 | Categorização por IA | Baixa (mas com custo recorrente) |

---

## 11. Observações Finais para o Claude Code

- Seguir o padrão de design já usado no projeto do planner (cores suaves, tipografia Quicksand/Nunito) **caso queira manter identidade visual entre os apps** — opcional, pode ser um visual mais sério/financeiro também.
- Row Level Security (RLS) no Supabase é essencial aqui — dados financeiros sensíveis, garantir que cada usuário só veja o que é seu ou compartilhado.
- Evolution API já está em uso em outro projeto (Agroadvance) — reaproveitar padrão de chamada HTTP já validado.
- Começar pela Fase 1 completa antes de avançar — ter o cadastro manual sólido facilita testar todas as fases seguintes.
