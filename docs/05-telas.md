# 05 — Especificação das telas (MVP)

## Direção de design

Referências: Linear, Notion, Vercel, Stripe, Raycast. Tradução prática:

- **Densidade com respiro**: listas compactas, tipografia como hierarquia (não caixas e sombras), bordas sutis de 1px, sem card-inception.
- **Velocidade percebida**: navegação instantânea (RSC + prefetch), optimistic updates no quick-add e toggle de status, skeletons discretos.
- **Teclado em primeiro lugar**: ⌘K abre paleta (navegar, criar lançamento, buscar); `N` cria lançamento em qualquer tela.
- **Tema claro/escuro** via tokens CSS; números financeiros em fonte tabular (`font-variant-numeric: tabular-nums`).
- **Cores semânticas fixas**: receita verde, despesa vermelho-suave, transferência neutra, pendente âmbar — consistentes em todo o app.
- A identidade visual final (paleta, tipografia, tom) será definida na Fase 3 com a skill de UI design — este doc especifica estrutura e comportamento, não pixels.

## Layout autenticado (shell)

- **Sidebar** (colapsável): Dashboard, Transações, Contas, Cartões, Orçamentos, Metas, Relatórios, Importar, Assistente, Configurações. Rodapé: seletor de household + avatar.
- **Topbar**: título da página, seletor de período global (mês corrente ± navegação), botão "Novo lançamento", busca (abre ⌘K).
- **⌘K**: navegação, ações ("nova despesa", "pagar fatura Nubank"), busca de transações por descrição.
- Responsivo: sidebar vira bottom-nav no mobile; quick-add vira FAB.

---

## 1. Autenticação (`/login`, `/cadastro`, `/recuperar-senha`)

Tela dividida: formulário à esquerda, painel de marca à direita (desktop). E-mail+senha via Supabase Auth (OAuth Google preparado, ativado depois). Cadastro cria household automaticamente (trigger). Erros inline, nunca alert.

## 2. Onboarding (`/onboarding`, primeira sessão)

3 passos, pulável: (1) nome do household + confirmar nome do usuário; (2) criar primeira conta com saldo inicial; (3) criar primeiro cartão (opcional). Termina no dashboard com dados reais — nunca dashboard vazio sem direção.

## 3. Dashboard (`/dashboard`)

Grade de widgets (ordem fixa no MVP):
1. **Linha de KPIs**: saldo consolidado, receitas do mês, despesas do mês, resultado do mês (com Δ% vs mês anterior).
2. **Fluxo de caixa** (Recharts, barras receita×despesa, últimos 6 meses).
3. **Gastos por categoria** (donut + lista com %, mês selecionado).
4. **Contas** (lista com saldo por conta).
5. **Faturas abertas** (por cartão: total parcial, fecha em X dias, barra de limite usado).
6. **A vencer** (próximos 7/15 dias: pending ordenadas por due_date, ação "marcar pago" inline).
7. **Metas** (barras de progresso).
8. **Orçamentos do mês** (top categorias com barra consumo/limite; estados: ok / atenção ≥80% / estourado).

Período global da topbar filtra tudo. Estados vazios de cada widget apontam para a ação que os popula.

## 4. Transações (`/transacoes`)

O coração do app.
- **Tabela** agrupada por dia: descrição+ícone da categoria, conta/cartão, responsável (avatar), tags, valor colorido, status (checkbox pending/cleared).
- **Filtros persistentes na URL**: período, tipo, conta/cartão, categoria, responsável, tag, status, busca textual.
- **Quick-add inline** no topo: uma linha — descrição → valor → Enter (categoria sugerida por regra; demais campos com defaults inteligentes). Optimistic update.
- **Painel lateral de detalhe** (não página): editar tudo, anexos, notas, histórico da parcela, "aplicar categoria a lançamentos semelhantes?" (cria regra).
- **Modal completo** para casos avançados: transferência, parcelamento, recorrência, agendamento (due_date).
- Seleção múltipla → categorizar/excluir/marcar pago em lote.
- Linha de totais do período filtrado (entradas, saídas, resultado).

## 5. Contas (`/contas`, `/contas/[id]`)

- Lista: cartão por conta (ícone da instituição, nome, dono, saldo). Reordenável. Arquivadas em seção colapsada.
- Detalhe: saldo atual + gráfico de evolução do saldo (30/90 dias) + extrato (mesma tabela de transações filtrada) + editar/arquivar.

## 6. Cartões (`/cartoes`, `/cartoes/[id]`)

- Lista: cartão com bandeira/cor, fatura aberta parcial, limite usado (barra), fecha/vence em X dias.
- Detalhe: **navegador de faturas** (← mês anterior | atual | próximo →): status, total, lançamentos da fatura, parcelas futuras indicadas ("3/12").
- Ação **Pagar fatura**: modal — conta de origem (default: payment_account), valor (default: total, editável para pagamento parcial na v2 — MVP só total), data. Gera transação na conta e marca fatura paga.

## 7. Orçamentos (`/orcamentos`)

Visão mensal: lista de categorias com orçamento — barra consumo/limite, valor restante, projeção simples ("nesse ritmo: R$ X"). Definir/editar valor inline. Copiar orçamentos do mês anterior (1 clique).

## 8. Metas (`/metas`)

Cards de meta: progresso circular, guardado/alvo, prazo e "R$ X/mês para chegar lá". Ações: aportar (com opção de gerar transação de transferência), resgatar, editar, arquivar. Histórico de aportes no detalhe.

## 9. Relatórios (`/relatorios`)

Abas:
1. **Fluxo de caixa**: barras mensais receita×despesa + linha de resultado acumulado (12 meses).
2. **Categorias**: evolução por categoria (multi-linha/área), comparativo entre meses, drill-down → lista de transações.
3. **Responsáveis**: Vini × esposa × compartilhado (pedido do legado).
4. **Projeção**: saldo projetado 30/60/90 dias = saldo atual + pending + recorrências + faturas a vencer.

Exportar CSV do recorte atual em todas as abas.

## 10. Importar (`/importar`)

1. Upload CSV/OFX + escolha de conta ou cartão de destino.
2. **Tela de revisão**: tabela editável — categoria sugerida (regra) marcada com badge, duplicatas prováveis (import_hash) pré-desmarcadas, edição em lote.
3. Confirmar → grava e mostra resumo (importadas / ignoradas). Histórico de batches abaixo.

## 11. Assistente (`/assistente`) — Fase 10

Chat com streaming. Sugestões iniciais ("Quanto gastei com mercado este mês?", "Compare meus gastos com o mês passado"). Respostas podem embutir mini-gráficos/tabelas. Painel lateral de insights gerados (anomalias, resumo semanal).

## 12. Configurações (`/configuracoes/*`)

- **Perfil**: nome, avatar, senha.
- **Household**: nome, membros (convidar por e-mail, papel, remover — só owner).
- **Categorias**: árvore com cores/ícones, criar/editar/arquivar/mesclar (mesclar = recategorizar transações).
- **Regras de categorização**: lista editável (matcher → categoria, origem user/ai, hits), criar/testar regra.
- **Integrações**: chaves/status de n8n e IA (Fases 10–11).
- **Dados**: exportar tudo (CSV), zona de perigo (excluir household).

---

## Estados obrigatórios em toda tela

Cada tela especifica e implementa: **loading** (skeleton), **vazio** (ilustração leve + CTA), **erro** (retry), **sem resultados de filtro** (limpar filtros). Nenhuma tela entrega sem os quatro.
