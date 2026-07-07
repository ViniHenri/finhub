# 06 — Roadmap de fases

> **Status (2026-07-07): Fases 1–11 implementadas em código** (typecheck, lint, 41 testes e
> build de produção verdes). A validação "utilizável no dia a dia" depende dos passos manuais
> de `../PENDENCIAS.md` (criar projeto Supabase, aplicar migrations, chaves, n8n).
> Lacunas conscientes registradas no final do PENDENCIAS.md (ex.: UI de anexos).

Regra: uma fase só começa quando a anterior está **100% funcional, testada e utilizável**. Cada fase termina com o app rodando e um commit limpo.

> Nota sobre a ordem: o plano original colocava Dashboard antes de Transações. Invertido — dashboard sem dados é teatro; com transações reais, cada widget nasce testável. A ordem abaixo também segue o aprendizado do documento legado: "ter o cadastro manual sólido facilita testar todas as fases seguintes".

| Fase | Escopo | Critérios de aceite |
|---|---|---|
| **1. Arquitetura** ✅ | Análise, decisões, schema, tipos, contratos, telas, roadmap | `docs/` completa — **concluída em 2026-07-06** |
| **2. Fundação** | Scaffold Next.js + TS strict + Tailwind + shadcn/ui; projeto Supabase (local via CLI + cloud); todas as migrations + RLS + triggers + seed; `database.types.ts` gerado; vitest configurado; testes de RLS passando; CI (lint+typecheck+test) | `npm run dev` sobe; `supabase db reset` aplica tudo limpo; testes de RLS verdes |
| **3. Auth + Shell** | Login/cadastro/recuperação; onboarding (household + primeira conta); layout autenticado (sidebar, topbar, tema claro/escuro, ⌘K com navegação); rotas protegidas via middleware; **definição da identidade visual** (tokens, tipografia, paleta) | Fluxo completo: cadastrar → onboarding → dashboard placeholder; tema persiste; ⌘K navega |
| **4. Cadastros base** | CRUD completo de contas, cartões e categorias (com UI final); instituições seed; arquivamento; reordenação | Criar/editar/arquivar tudo pela UI; categorias seed aparecem para usuário novo |
| **5. Transações** | Receitas/despesas; quick-add; tabela com filtros na URL; painel de detalhe; transferências (par atômico); status pending/cleared + a vencer; parcelamentos; recorrências (regra + materialização); tags; anexos (Storage); exclusão com escopo | Registrar gasto em <5s; filtros compartilháveis por URL; parcela 3/12 aparece na fatura certa; saldo das contas bate com extrato |
| **6. Faturas de cartão** | Ciclo completo: resolução de fatura por closing_day, fechamento (cron), navegador de faturas, pagar fatura (RPC atômica), limite usado; resolver a decisão pendente de estorno (docs/03 §3) | Compra hoje cai na fatura correta; fechamento automático; pagar fatura debita a conta e zera a fatura; testes unitários de `core/invoices` verdes |
| **7. Dashboard** | Todos os widgets do docs/05 §3 com dados reais; período global; estados vazios | Dashboard reflete os dados de teste em <1s de carga percebida |
| **8. Planejamento + Relatórios** | Orçamentos (mensal, copiar mês anterior); metas + aportes; relatórios (4 abas) com Recharts; exportação CSV | Orçamento estourado sinaliza no dashboard; relatório de responsáveis Vini×esposa funciona; CSV abre no Excel |
| **9. Importação + Regras** | Upload CSV/OFX; parser + normalização; dedup por import_hash; tela de revisão; regras de categorização (CRUD + engine + aprendizado ao categorizar manualmente) | Importar o mesmo OFX 2× não duplica; regra "ifood→Alimentação" categoriza sozinha na revisão |
| **10. IA** | Provider Claude; categorização fallback em lote; chat com streaming (`/assistente`); insights (anomalias, resumo); sugestões viram regras aprendidas | Lote sem categoria é resolvido com 1 chamada; chat responde "quanto gastei com X" corretamente; custo por usuário/mês estimado e documentado |
| **11. Automações (n8n)** | Endpoints cron/webhook com secret; fluxos n8n: lembretes de vencimento (D-3/D-1/D-0) via WhatsApp (Evolution API), resumo semanal, backup; comando "paguei" via WhatsApp | Lembrete chega no WhatsApp; "paguei conta de luz" marca como pago; jobs idempotentes (rodar 2× não duplica) |

## Pós-MVP (backlog, sem ordem)

- Open Finance via agregador (Pluggy/Belvo)
- Investimentos (ações, FIIs, renda fixa, cripto) + patrimônio
- OCR de comprovantes
- Compartilhamento além do casal / convites com papéis granulares
- Multi-moeda
- App mobile / PWA offline / widgets
- Billing (Stripe) para virar SaaS
- Pagamento parcial de fatura

## Registro de decisões pendentes

| # | Decisão | Onde | Resolver em |
|---|---|---|---|
| P1 | Modelagem de estorno/crédito em fatura de cartão | docs/03 §3 | Fase 6 |
| P2 | Identidade visual definitiva (paleta, tipografia) | docs/05 | Fase 3 |
| P3 | Nome do produto ("FinHub" é placeholder) | README | Antes do deploy público |
