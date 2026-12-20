# 07 — Automações (n8n + Evolution API)

O app expõe endpoints máquina-a-máquina; o n8n agenda e conecta os canais (WhatsApp via
Evolution API, e-mail). **O app não conhece a Evolution diretamente** — se o n8n cair, o
app continua íntegro (decisão D10 da arquitetura).

## Autenticação

Todos os endpoints abaixo exigem o header `X-Webhook-Secret: <CRON_SECRET>` (comparação em
tempo constante). Gere um valor forte (`openssl rand -hex 32`) e configure o mesmo valor no
`.env` do app e nas credenciais do n8n.

## Endpoints

| Endpoint | Método | O que faz | Frequência sugerida |
|---|---|---|---|
| `/api/cron/materialize-recurrences` | POST | Gera lançamentos das recorrências vencidas (idempotente) | Diária, 05:00 |
| `/api/cron/close-invoices` | POST | Fecha faturas com fechamento vencido (idempotente) | Diária, 05:05 |
| `/api/cron/reminders?days=3` | POST | Retorna vencimentos (contas + faturas) dos próximos N dias | Diária, 08:00 |
| `/api/webhooks/n8n` | POST | Comandos: `{householdId, action: 'mark_paid', query}` | por evento |
| `/api/cron/sync-bank` | POST | Sincroniza Nubank via Open Finance (Pluggy) sem duplicar — ver `08-sincronizacao-bancaria.md` | Diária, 06:00 |

> `/api/webhooks/apple-pay` (Atalho do iPhone) usa outro header secret, `SHORTCUT_SECRET` — ver doc 08.

## Fluxos n8n

### 1. Rotina diária (Schedule Trigger 05:00)
1. HTTP Request → `POST /api/cron/materialize-recurrences`
2. HTTP Request → `POST /api/cron/close-invoices`

### 2. Lembretes de vencimento (Schedule Trigger 08:00)
1. HTTP Request → `POST /api/cron/reminders?days=3`
2. Filter → `days_until` em (0, 1, 3) — D-0, D-1 e D-3
3. Para cada item, Evolution API → enviar mensagem:

```
🔔 Lembrete de vencimento

📄 {{description}} — {{amount_cents formatado}}
📅 {{due_date}} ({{days_until}} dia(s))

Responda "paguei {{description}}" para marcar como pago.
```

### 3. Comando "paguei" (Webhook Trigger da Evolution)
1. Webhook recebe mensagem do WhatsApp
2. IF texto começa com "paguei" → extrai o restante como `query`
3. HTTP Request → `POST /api/webhooks/n8n` com `{householdId, action: 'mark_paid', query}`
4. Responde no WhatsApp: sucesso (`✅ {{description}} marcada como paga`) ou o erro retornado

> O `householdId` fica em uma credencial/variável do fluxo (mapeie número de telefone →
> household; para o casal, é um valor fixo).

### 4. Resumo semanal (Schedule Trigger, domingo 19:00)
Duas opções:
- **Simples**: HTTP → `/api/cron/reminders?days=7` + montar texto no n8n.
- **Rica** (recomendada quando a IA estiver ativa): endpoint futuro `/api/cron/weekly-summary`
  que usa os mesmos agregados do dashboard — listado como melhoria no backlog.

### 5. Backup (Schedule Trigger, diário 03:00)
O Supabase (plano pago) já faz backup diário. Para redundância: n8n → Postgres node
(connection string do Supabase) → `pg_dump` das tabelas → salvar no Google Drive/S3.

## Variáveis no n8n

| Variável | Valor |
|---|---|
| `FINHUB_URL` | URL do deploy (ex.: `https://finhub.vercel.app`) |
| `CRON_SECRET` | mesmo valor do `.env` do app |
| `HOUSEHOLD_ID` | UUID do household (Configurações → Família, ou tabela `households`) |
| Credencial Evolution | URL + API key + instância (reaproveitar do projeto Agroadvance) |

## Alternativa sem n8n (Vercel Cron)

Se preferir adiar o n8n, os jobs 1 e 2 rodam no próprio Vercel — criar `vercel.json`:

```json
{
  "crons": [
    { "path": "/api/cron/materialize-recurrences", "schedule": "0 8 * * *" },
    { "path": "/api/cron/close-invoices", "schedule": "5 8 * * *" }
  ]
}
```

> Vercel Cron chama com GET e sem headers customizados no plano free — nesse caso, adaptar
> os endpoints para aceitar `Authorization: Bearer <CRON_SECRET>` (o Vercel envia
> `CRON_SECRET` automaticamente se a env existir). Lembretes de WhatsApp continuam
> precisando do n8n + Evolution.
