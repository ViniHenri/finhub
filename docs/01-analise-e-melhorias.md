# 01 — Análise das especificações e melhorias propostas

## 1. Fontes de requisitos

| Fonte | Foco | O que aproveitamos |
|---|---|---|
| PDF (2026-07) | Produto premium, IA, n8n, SaaS futuro | Escopo do MVP, stack, visão de produto |
| `ESPECIFICACAO.md` (legado) | Uso real do casal, WhatsApp, importação | Compartilhamento familiar, Evolution API, categorização por regras antes de IA, Pluggy/Belvo |

O documento legado revela o requisito mais importante que o PDF omite: **o sistema será usado por duas pessoas com dados individuais e compartilhados**. Isso muda o modelo de dados desde o dia 1 (ver §3.1).

## 2. Pontos fortes do PDF

- Escopo de MVP bem delimitado e realista.
- Stack coerente e moderna (Next.js + Supabase + shadcn/ui é a combinação com melhor custo/velocidade para SaaS solo).
- IA posicionada como diferencial (categorização, anomalias, previsão, chat) — é exatamente onde Mobills/Organizze são fracos.
- Lista de tabelas razoável como ponto de partida.

## 3. Lacunas identificadas e correções

### 3.1 Compartilhamento familiar não pode ser "funcionalidade futura"

O PDF coloca "compartilhamento familiar" como futuro, mas o legado mostra que é requisito real imediato, e o objetivo SaaS o torna estrutural. **Migrar RLS de `user_id` para workspace depois é a migração mais cara possível** (toca toda tabela, toda policy, toda query).

**Decisão:** o schema nasce com `households` (workspace) + `household_members`. Todo dado pertence a um household; transações têm `responsible_user_id` opcional ("de quem é o gasto": Vini / esposa / compartilhado). No MVP a UI pode se comportar como single-user — o custo extra agora é mínimo, o benefício futuro é enorme.

### 3.2 Cartão de crédito sem modelo de fatura

O PDF lista "cartões" e "faturas" no dashboard, mas não modela **fatura como entidade**. Sem isso o app vira um CRUD que trata compra no cartão como saída de caixa imediata — o erro clássico dos apps ruins. O modelo correto:

- Compra no cartão → transação vinculada a uma **fatura** (competência), sem afetar saldo de conta.
- Parcelamento → N transações distribuídas em N faturas futuras.
- Fechamento da fatura → fatura `closed` com total consolidado.
- Pagamento da fatura → **uma** transação de saída na conta corrente, vinculada à fatura.

Isso é o principal diferencial técnico frente a concorrentes básicos e está no schema (`card_invoices`).

### 3.3 Dinheiro como float

Nenhuma das especificações define representação monetária. **Decisão: `bigint` em centavos** (`amount_cents`), nunca `numeric`/`float` no domínio. Formatação só na borda da UI (`Intl.NumberFormat('pt-BR')`). Elimina toda uma classe de bugs de arredondamento.

### 3.4 Transferências mal definidas

Transferência não é receita nem despesa (não pode poluir relatórios). **Decisão:** par de transações (`transfer` saída + entrada) ligadas por `transfer_group_id`, sem categoria, excluídas por padrão dos relatórios de gasto.

### 3.5 Contas a pagar/receber

O legado tem `status: pendente|pago|atrasado`; o PDF menciona "contas a vencer". **Decisão:** transações têm `status: pending|cleared` + `due_date`. "Atrasado" é estado derivado (`pending` + `due_date < hoje`), nunca persistido — evita jobs de sincronização de status.

### 3.6 Categorização por IA: custo e latência

Chamar LLM para cada lançamento é caro e lento. O legado já tinha a resposta certa. **Decisão em camadas:**

1. **Regras do usuário** (`categorization_rules`: "ifood → Alimentação") — instantâneo, custo zero.
2. **Regras aprendidas**: quando a IA ou o usuário categoriza algo novo, vira regra automática para o mesmo padrão.
3. **IA como fallback** (modelo econômico, em lote) — só para o que as regras não resolvem.

### 3.7 Importação sem deduplicação

Importar o mesmo OFX duas vezes não pode duplicar lançamentos. **Decisão:** `import_hash` (hash de data+valor+descrição normalizada+conta) com índice único parcial, + tabela `import_batches` com revisão antes de confirmar.

### 3.8 Investimentos fora do MVP

O PDF detalha investimentos (ações, FIIs, cripto) mas não os inclui no MVP — correto, pois exigem feed de preços (complexidade alta, valor tardio). **Decisão:** fica fora do MVP; o schema reserva o espaço (fase futura), sem tabelas mortas agora.

### 3.9 "Criptografia de dados sensíveis"

O PDF pede criptografia sem especificar. Realidade: Supabase já criptografa at-rest; criptografia por coluna quebraria busca e agregação. **Decisão:** RLS rigorosa + HTTPS + at-rest do Supabase + nunca armazenar credenciais bancárias (Open Finance futuro será via agregador OAuth — Pluggy/Belvo, como o legado já apontava). Auditoria via `audit_logs`.

## 4. Funcionalidades ausentes no PDF que entram no escopo

| Funcionalidade | Justificativa | Fase |
|---|---|---|
| Orçamentos por categoria (budgets) | Está nas tabelas do PDF mas não no MVP; é feature básica de qualquer concorrente | 8 |
| Onboarding guiado | Primeira experiência define retenção; criar conta inicial + categorias seed | 3 |
| Busca global / paleta de comandos (⌘K) | Coração da UX "estilo Linear"; navegar e criar lançamento de qualquer tela | 3 (stub), 5 (completa) |
| Lançamento rápido (quick-add) | Reduzir o custo de registrar um gasto a <5 segundos é O métrica de produto | 5 |
| Regras de categorização editáveis | Base da IA em camadas (§3.6) | 9 |
| Lembretes WhatsApp (Evolution API) | Já validado no legado, infra existente | 11 |
| Exportação CSV | Confiança do usuário (dados são dele); barato de fazer | 8 |
| Auditoria (audit_logs) | Pedido do PDF ("auditoria e logs") + requisito SaaS | 2 (schema), UI futura |

## 5. Funcionalidades explicitamente adiadas

- **Open Finance (Pluggy/Belvo)** — barreira regulatória/custo; importação OFX/CSV cobre 80% do valor antes.
- **Investimentos** — requer feed de preços.
- **OCR de comprovantes, widgets, app mobile** — pós-MVP (o web app será responsivo desde o início).
- **Multi-moeda** — schema guarda `currency` por conta (default `BRL`), mas UI e conversão ficam para depois.

## 6. Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Escopo grande demais → projeto abandonado no meio | Fases pequenas, cada uma 100% funcional e utilizável no dia a dia |
| Lógica de fatura de cartão (fechamento, parcelas) tem muitos edge cases | Concentrar regras em funções puras no `core/` com testes unitários; datas de fechamento tratadas em um único módulo |
| Custo de IA em produção SaaS | Categorização em camadas (§3.6); IA em lote; modelo econômico |
| RLS mal configurada = vazamento de dados financeiros | Policies padronizadas via função helper única; testes de RLS na Fase 2 |
