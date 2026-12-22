# 08 — Sincronização bancária automática (Nubank)

Dois caminhos alimentam as mesmas contas e cartões, sem duplicar compras:

| Caminho | O que traz | Quando | Custo |
|---|---|---|---|
| **Open Finance (Meu Pluggy)** | Tudo: conta corrente (Pix, boletos, salário) e cartão (compras, parcelas, estornos) | 1×/dia, com 1–3 dias de atraso do banco | Grátis (plano pessoal, até 5 bancos do **seu** CPF) |
| **Atalho do iPhone** (automação "Transação" da Carteira) | Só compras por aproximação com Apple Pay | Na hora | Grátis |

> Por que não ler as notificações do app do Nubank? O app Atalhos do iOS não tem gatilho
> "notificação recebida". O gatilho "Transação" da Carteira é o que existe de equivalente.
> Bibliotecas não oficiais (pynubank e similares) pararam de funcionar em 2023, quando o
> Nubank passou a exigir verificação facial, e arriscam bloqueio da conta.

## Filtro de duplicadas (como a mesma compra vira um lançamento só)

1. **Mesmo lançamento do banco nunca entra duas vezes**: cada transação do Pluggy grava seu id
   em `transactions.external_id` (índice único por household).
2. **Atalho primeiro, Pluggy depois** (o caso normal): quando o Pluggy traz uma compra, o
   sync procura na mesma conta/cartão um lançamento **sem id externo**, do mesmo tipo, mesmo
   valor e data a até 5 dias. Se achar, **adota** esse lançamento (grava o id externo e mantém
   a descrição e categoria que você já tinha) em vez de criar outro. Preferência: lançamento
   do Atalho → data mais próxima → descrição mais parecida.
   Vale também para lançamentos digitados à mão ou importados por CSV/OFX.
3. **Atalho disparado duas vezes**: mesmo cartão, valor, estabelecimento e dia, com menos de
   10 minutos de diferença → ignorado.
4. **Atalho depois do Pluggy** (raro): se o Pluggy já trouxe a compra, o Atalho só marca o
   lançamento como pareado.

Duas compras reais idênticas (dois cafés de R$ 8 no mesmo dia) continuam sendo duas: cada
lançamento só pode ser adotado uma vez, e o que sobrar do Pluggy é criado normalmente.

**O que o sync ignora de propósito**
- Lançamentos `PENDING` (o banco ainda pode mudar o id); entram no dia seguinte como confirmados.
- **Pagamento de fatura** (na conta e no cartão): registre com o botão "Pagar fatura" em
  Cartões, como hoje. Importar dos dois lados contaria o gasto do cartão em dobro.

**Limitações conhecidas**
- Compra parcelada com Apple Pay: o Atalho registra o valor total e o banco manda o valor
  da parcela, então os dois não casam. Exclua o lançamento do Atalho nesse caso.
- Transferências entre suas próprias contas entram como saída/entrada comuns.
- Contas de outra pessoa (ex.: esposa) exigem o plano pago do Pluggy.

## 1. Configurar o Meu Pluggy (uma vez)

1. Crie a conta em [meu.pluggy.ai](https://meu.pluggy.ai) e conecte o Nubank. A autorização
   acontece **no app do Nubank** (Open Finance) — o FinHub nunca vê sua senha.
2. Em [dashboard.pluggy.ai](https://dashboard.pluggy.ai), crie uma aplicação, ative nela o
   conector **MeuPluggy** e copie **Client ID** e **Client Secret**.
3. Na lista de conexões/itens da aplicação, copie o **Item ID** do Nubank.
4. Nas variáveis de ambiente (Vercel e `.env.local`):
   ```env
   PLUGGY_CLIENT_ID=
   PLUGGY_CLIENT_SECRET=
   ```
5. Rode a migration `supabase/migrations/0006_bank_sync.sql` no SQL Editor do Supabase.
6. No FinHub: **Configurações → Integrações** → cole o Item ID → **Buscar contas** → vincule
   a conta corrente do Nubank a uma conta do FinHub e o cartão a um cartão do FinHub.
7. **Sincronizar agora** para puxar os últimos 30 dias. Depois, agende o job diário:
   - n8n: Schedule Trigger 06:00 → HTTP `POST {{FINHUB_URL}}/api/cron/sync-bank` com header
     `X-Webhook-Secret: {{CRON_SECRET}}` (mesmo padrão dos outros jobs em `07-automacoes-n8n.md`).

## 2. Configurar o Atalho do iPhone (uma vez, iOS 17 ou mais novo)

1. Gere um secret só para o celular (`openssl rand -hex 32`) e configure `SHORTCUT_SECRET` no
   deploy. Ele é separado do `CRON_SECRET`: se perder o celular, troque só ele.
2. No FinHub: **Configurações → Integrações → Atalho do iPhone** → digite o nome do cartão
   **exatamente como aparece na Carteira** (ex.: "Nubank Ultravioleta") e escolha o cartão
   (crédito) ou a conta (débito) do FinHub.
3. No iPhone: app **Atalhos → Automação → + → Transação**. Escolha o(s) cartão(ões) do Nubank,
   marque **Executar Imediatamente** e avance.
4. Ação **Obter Conteúdo do URL**:
   - URL: `https://SEU-DOMINIO/api/webhooks/apple-pay`
   - Método: **POST**
   - Cabeçalhos: `X-Webhook-Secret` = o valor de `SHORTCUT_SECRET`
   - Corpo da Solicitação: **JSON**, com três campos de texto preenchidos pelas variáveis da
     entrada do atalho (Transação):
     - `card` → Cartão (nome do cartão)
     - `merchant` → Comerciante
     - `amount` → Valor
5. (Opcional) Ação **Mostrar Notificação** com o campo `message` da resposta, para ver
   "Padaria · R$ 18,90 registrado no FinHub".

Teste sem o iPhone:
```bash
curl -X POST "$FINHUB_URL/api/webhooks/apple-pay" \
  -H "X-Webhook-Secret: $SHORTCUT_SECRET" -H "Content-Type: application/json" \
  -d '{"card":"Nubank Ultravioleta","merchant":"Padaria Teste","amount":"R$ 18,90"}'
```
Respostas: `201 created`, `200 duplicate|already_synced` (nada duplicado), `404` cartão não
vinculado, `401` secret errado.

> O gatilho dispara quando você aproxima o celular. Se a maquininha recusar a compra, o
> lançamento fica no FinHub e o Pluggy não vai confirmá-lo: exclua à mão.
