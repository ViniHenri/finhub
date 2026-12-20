# ✅ Pendências manuais — o que só você pode fazer

O código está 100% escrito, compilando e testado. O app **ainda não roda de verdade** até
os itens 1–4 estarem feitos (são ~20 minutos). Vá marcando conforme concluir.

## 1. Criar o projeto Supabase (obrigatório)

- [ ] Criar conta/projeto em [supabase.com](https://supabase.com) (região `sa-east-1` São Paulo)
- [ ] No **SQL Editor**, rodar na ordem (copiar e colar o conteúdo de cada arquivo):
  - [ ] `supabase/migrations/0001_schema.sql`
  - [ ] `supabase/migrations/0002_functions.sql`
  - [ ] `supabase/migrations/0003_rls.sql`
  - [ ] `supabase/seed.sql`
- [ ] Rodar `supabase/tests/rls_smoke_test.sql` no SQL Editor e conferir que **todas as linhas retornam `ok = true`** (ele dá rollback sozinho, não deixa lixo)
- [ ] Em **Authentication → Providers → Email**: decidir se exige confirmação de e-mail (para uso do casal, pode desativar "Confirm email" e simplificar)

## 2. Variáveis de ambiente (obrigatório)

- [ ] Criar `Financeiro/.env.local` (copie de `.env.example`) com os valores do painel Supabase (**Settings → API**):
  ```env
  NEXT_PUBLIC_SUPABASE_URL=      # Project URL
  NEXT_PUBLIC_SUPABASE_ANON_KEY= # anon public key
  SUPABASE_SERVICE_ROLE_KEY=     # service_role (NUNCA commitar)
  ```

## 3. Rodar localmente (obrigatório)

- [ ] `npm install` (se em outra máquina) e `npm run dev` na pasta `Financeiro/`
- [ ] Abrir http://localhost:3000 → criar sua conta → passar pelo onboarding
- [ ] Teste de fumaça: criar conta bancária, registrar despesa, despesa parcelada no cartão (conferir que caiu na fatura certa em Cartões), transferência, orçamento e meta
- [ ] Criar a conta da sua esposa e adicioná-la em **Configurações → Família** (pelo e-mail dela)

## 4. IA (para o assistente e a categorização funcionarem)

- [ ] Criar chave em [console.anthropic.com](https://console.anthropic.com) e adicionar ao `.env.local`:
  ```env
  ANTHROPIC_API_KEY=
  ```
- [ ] Testar: Transações → botão "Categorizar N com IA" e a tela Assistente

## 5. Deploy na Vercel (quando quiser acessar de qualquer lugar)

- [ ] Subir o repositório para o GitHub (o git local já está commitado)
- [ ] Importar na [Vercel](https://vercel.com) com as mesmas variáveis de ambiente
- [ ] Adicionar também `NEXT_PUBLIC_SITE_URL=https://seu-dominio.vercel.app` e `CRON_SECRET=` (gere com `openssl rand -hex 32`)
- [ ] No Supabase, **Authentication → URL Configuration**: Site URL = URL do deploy; adicionar `https://…/auth/callback` nas Redirect URLs

## 6. Automações n8n (Fase 11 — o guia completo está em `docs/07-automacoes-n8n.md`)

- [ ] Configurar `CRON_SECRET` igual no app e no n8n
- [ ] Fluxo diário 05:00 → `POST /api/cron/materialize-recurrences` + `POST /api/cron/close-invoices`
- [ ] Fluxo 08:00 → `POST /api/cron/reminders?days=3` → mensagens via Evolution API (reaproveitar credencial do projeto Agroadvance)
- [ ] Webhook "paguei X" → `POST /api/webhooks/n8n` (precisa do `HOUSEHOLD_ID`, visível na tabela `households`)
- [ ] Sem n8n ainda? Os dois primeiros jobs rodam com Vercel Cron (instruções no mesmo doc)

## 6b. Nubank automático (Open Finance + Atalho do iPhone) — guia em `docs/08-sincronizacao-bancaria.md`

- [ ] Rodar `supabase/migrations/0006_bank_sync.sql` no SQL Editor
- [ ] Criar conta no Meu Pluggy, conectar o Nubank e copiar Client ID, Client Secret e Item ID
- [ ] Configurar `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET` e `SHORTCUT_SECRET` no deploy
- [ ] Configurações → Integrações: vincular conta e cartão do Nubank; Sincronizar agora
- [ ] n8n: job diário 06:00 → `POST /api/cron/sync-bank`
- [ ] iPhone: automação "Transação" da Carteira → `POST /api/webhooks/apple-pay`

## 7. Recomendado (não bloqueia nada)

- [ ] Com o Supabase de pé, gerar os tipos reais do banco (substitui o arquivo escrito à mão):
  `npx supabase gen types typescript --project-id <ref> > src/lib/database.types.ts`
- [ ] Instalar a CLI do Supabase (`npm i -D supabase`) e linkar o projeto para versionar migrations daqui pra frente (`supabase link`, `supabase db push`)
- [ ] Revisar o tema claro/escuro ao vivo e ajustar gosto pessoal nos tokens (`src/app/globals.css`)

## Lacunas conhecidas (decisões conscientes, não bugs)

| Item | Situação |
|---|---|
| Anexos de comprovantes | Schema + bucket + policies prontos; **UI de upload não implementada** — entra numa próxima sessão |
| Edição de transferências | Só excluir e recriar (par atômico) — edição direta fica para depois |
| Pagamento parcial de fatura | O modal permite editar o valor, mas a fatura é marcada como paga integralmente |
| Resumo semanal rico via IA | Endpoint dedicado listado como melhoria em `docs/07-automacoes-n8n.md` |
| Convite por e-mail p/ quem não tem conta | Por ora a pessoa cria a conta primeiro e você adiciona pelo e-mail |
