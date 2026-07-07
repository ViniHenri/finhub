# 04 — Tipos TypeScript e contratos de API

> **Desvio registrado na implementação:** `Cents` é `number` (inteiro), não `bigint` — bigint
> não sobrevive à serialização JSON de Server Actions nem ao Recharts, e centavos cabem com
> folga no inteiro seguro de JS (~R$ 90 tri). O banco continua `bigint`; guardas de
> integridade em `core/money.ts` (`assertCents`). O par de decisão de estorno (P1) foi
> resolvido: cartão aceita `expense` e `income` (estorno credita a fatura).

## 1. Estratégia de tipos

1. **`lib/database.types.ts`** — gerado por `supabase gen types typescript` a cada migration. Nunca editado à mão.
2. **`core/types.ts`** — tipos de domínio abaixo. São os tipos usados em componentes e funções de negócio; mapeadores em `features/*/queries.ts` convertem linha do banco → domínio.
3. **`features/*/schemas.ts`** — schemas Zod por operação; o tipo do input é `z.infer<>` (nunca duplicado à mão).

## 2. Tipos de domínio (`src/core/types.ts`)

```ts
// ---------- primitivos ----------
export type Cents = bigint;                    // dinheiro SEMPRE em centavos
export type ISODate = `${number}-${number}-${number}`; // competência 'YYYY-MM-DD'
export type UUID = string;

export type AccountType = 'checking' | 'savings' | 'wallet' | 'other';
export type TransactionType = 'income' | 'expense' | 'transfer_in' | 'transfer_out';
export type TransactionStatus = 'pending' | 'cleared';
export type InvoiceStatus = 'open' | 'closed' | 'paid';
export type CategoryKind = 'income' | 'expense';
export type MemberRole = 'owner' | 'member';
export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly' | 'yearly';

// ---------- identidade ----------
export interface Household { id: UUID; name: string; currency: string; }
export interface Member { userId: UUID; fullName: string; avatarUrl: string | null; role: MemberRole; }
export interface Profile { id: UUID; fullName: string; avatarUrl: string | null; householdId: UUID; }

// ---------- cadastros ----------
export interface Institution { id: UUID; slug: string; name: string; color: string | null; logoUrl: string | null; }

export interface Account {
  id: UUID; name: string; type: AccountType;
  institution: Institution | null;
  ownerUserId: UUID | null;                    // null = compartilhada
  initialBalanceCents: Cents;
  balanceCents: Cents;                         // calculado (view account_balances)
  currency: string; color: string | null; icon: string | null;
  archived: boolean;
}

export interface CreditCard {
  id: UUID; name: string;
  institution: Institution | null;
  ownerUserId: UUID | null;
  limitCents: Cents;
  usedLimitCents: Cents;                       // calculado: faturas não pagas
  closingDay: number; dueDay: number;
  paymentAccountId: UUID | null;
  color: string | null; archived: boolean;
}

export interface CardInvoice {
  id: UUID; cardId: UUID;
  referenceMonth: ISODate;                     // dia 1
  closingDate: ISODate; dueDate: ISODate;
  status: InvoiceStatus;
  totalCents: Cents;                           // calculado
  paidAt: string | null;
}

export interface Category {
  id: UUID; kind: CategoryKind; name: string;
  parentId: UUID | null; color: string; icon: string | null;
  isSystem: boolean; archived: boolean;
}

export interface Tag { id: UUID; name: string; color: string | null; }

// ---------- lançamentos ----------
export interface Transaction {
  id: UUID; type: TransactionType; status: TransactionStatus;
  description: string; amountCents: Cents;
  date: ISODate; dueDate: ISODate | null;
  account: Pick<Account, 'id' | 'name' | 'color' | 'icon'> | null;
  card: Pick<CreditCard, 'id' | 'name' | 'color'> | null;
  invoiceId: UUID | null;
  category: Pick<Category, 'id' | 'name' | 'color' | 'icon'> | null;
  transferGroupId: UUID | null;
  installment: { groupId: UUID; number: number; total: number } | null;
  recurringRuleId: UUID | null;
  responsibleUserId: UUID | null;              // null = compartilhado
  tags: Tag[];
  notes: string | null;
  attachmentsCount: number;
}

// derivado, nunca persistido:
export const isOverdue = (t: Transaction, today: ISODate) =>
  t.status === 'pending' && t.dueDate !== null && t.dueDate < today;

export interface RecurringRule {
  id: UUID; description: string; amountCents: Cents;
  type: 'income' | 'expense';
  frequency: RecurrenceFreq; interval: number;
  categoryId: UUID | null; accountId: UUID | null; cardId: UUID | null;
  startDate: ISODate; endDate: ISODate | null; nextOccurrence: ISODate;
  active: boolean;
}

// ---------- planejamento ----------
export interface Budget {
  id: UUID; categoryId: UUID; month: ISODate;
  amountCents: Cents; spentCents: Cents;       // calculado
}

export interface Goal {
  id: UUID; name: string; icon: string | null; color: string | null;
  targetAmountCents: Cents; currentAmountCents: Cents;  // Σ contributions
  targetDate: ISODate | null; archived: boolean;
}

// ---------- relatórios ----------
export interface CashFlowPoint { month: ISODate; incomeCents: Cents; expenseCents: Cents; }
export interface CategoryBreakdown { category: Category; totalCents: Cents; share: number; }
export interface NetWorthPoint { date: ISODate; totalCents: Cents; }

// ---------- IA ----------
export interface CategorySuggestion { transactionId: UUID; categoryId: UUID; confidence: number; source: 'rule' | 'ai'; }
export interface Insight { id: UUID; kind: 'anomaly' | 'summary' | 'forecast' | 'saving_tip'; title: string; body: string; createdAt: string; }
```

## 3. Utilitário de dinheiro (`src/core/money.ts`) — contrato

```ts
export const toCents = (input: string) => Cents        // "1.234,56" → 123456n (parse pt-BR)
export const formatBRL = (cents: Cents) => string      // 123456n → "R$ 1.234,56"
export const splitInstallments = (total: Cents, n: number) => Cents[]  // soma EXATA = total (resto na 1ª)
export const percent = (part: Cents, whole: Cents) => number
```

## 4. Contratos de Server Actions (por feature)

Todas retornam `ActionResult<T> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string[]> }`. Input sempre validado por Zod. Leitura fica em `queries.ts` (chamadas por RSC), não em actions.

### accounts
| Action | Input (Zod) | Efeito |
|---|---|---|
| `createAccount` | name, type, institutionId?, initialBalance, ownerUserId?, color?, icon? | insert |
| `updateAccount` | id + campos parciais | update |
| `archiveAccount` | id | soft-archive (nunca delete com transações) |
| `reorderAccounts` | ids[] | display_order |

### cards
| Action | Input | Efeito |
|---|---|---|
| `createCard` / `updateCard` / `archiveCard` | dados do cartão | CRUD |
| `payInvoice` | invoiceId, accountId, amount, date | cria transação expense na conta + invoice.status='paid' + vincula payment_transaction_id (transação única, atômica via RPC) |
| `reopenInvoice` | invoiceId | desfaz pagamento (deleta tx de pagamento) |

### transactions
| Action | Input | Efeito |
|---|---|---|
| `createTransaction` | type(income\|expense), description, amount, date, dueDate?, status, accountId XOR cardId, categoryId?, responsibleUserId?, tags?, notes? | cartão → resolve/gera invoice via `core/invoices` |
| `createTransfer` | fromAccountId, toAccountId, amount, date, description? | cria par transfer_out/transfer_in com mesmo transfer_group_id (RPC atômica) |
| `createInstallmentPurchase` | cardId, description, totalAmount, count, firstDate, categoryId? | cria installment_group + N transações em N faturas (`splitInstallments`) |
| `updateTransaction` | id + parciais (+ escopo: só esta \| todas as parcelas futuras) | update |
| `deleteTransaction` | id (+ escopo p/ parcelas e transferências: apaga o par) | delete |
| `toggleStatus` | id | pending ↔ cleared |
| `createRecurringRule` / `updateRecurringRule` / `pauseRecurringRule` | template + frequência | CRUD de recorrência |

### categories / tags / budgets / goals
CRUD padrão (`create*`, `update*`, `archive*`) + `upsertBudget` (household, category, month, amount) + `addGoalContribution` (goalId, amount±, date, accountId? → gera transação opcional).

### imports
| Operação | Tipo | Contrato |
|---|---|---|
| `POST /api/imports` | route handler (multipart) | upload → parse → cria import_batch 'reviewing' + linhas propostas (com sugestão de categoria via regras) |
| `confirmImportBatch` | action | grava transações em lote (ignora import_hash duplicado), batch → 'confirmed' |
| `discardImportBatch` | action | batch → 'discarded' |

### ai
| Operação | Tipo | Contrato |
|---|---|---|
| `suggestCategories` | action | lote de tx sem categoria → regras locais → fallback 1 chamada LLM → CategorySuggestion[] |
| `applySuggestions` | action | aplica sugestões aceitas + cria categorization_rules (source 'ai') |
| `POST /api/ai/chat` | route (stream) | pergunta em linguagem natural; contexto = agregados do household (nunca dados de outro household); resposta em streaming |

### Rotas externas (n8n / cron) — autenticadas por header `X-Webhook-Secret`
| Rota | Job |
|---|---|
| `POST /api/cron/materialize-recurrences` | gera transações pending das regras vencidas |
| `POST /api/cron/close-invoices` | fecha faturas com closing_date < hoje |
| `POST /api/cron/reminders` | retorna vencimentos D-3/D-1/D-0 para o n8n disparar WhatsApp/e-mail |
| `POST /api/webhooks/n8n` | entrada genérica de automações (ex.: resposta "paguei" via WhatsApp → toggleStatus) |

## 5. Convenções de erro

- Action nunca lança para o client: sempre `ActionResult`.
- Mensagens de erro em pt-BR, orientadas a ação ("Essa conta possui lançamentos — arquive em vez de excluir").
- Erros inesperados: log server-side com contexto, mensagem genérica ao usuário.
