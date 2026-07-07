// Tipos de domínio do FinHub. Camada pura: nada de React/Next/Supabase aqui.
//
// Dinheiro: inteiro em CENTAVOS (`Cents`). Usamos `number` (não bigint) porque
// centavos cabem com folga em um inteiro seguro de JS (9e15 ≈ R$ 90 tri) e
// bigint não sobrevive à serialização JSON de Server Actions nem ao Recharts.
// Guardas de integridade em `money.ts`.

export type Cents = number;
export type ISODate = string; // 'YYYY-MM-DD' (competência, sem timezone)
export type UUID = string;

export type AccountType = 'checking' | 'savings' | 'wallet' | 'other';
export type TransactionType = 'income' | 'expense' | 'transfer_in' | 'transfer_out';
export type TransactionStatus = 'pending' | 'cleared';
export type InvoiceStatus = 'open' | 'closed' | 'paid';
export type CategoryKind = 'income' | 'expense';
export type MemberRole = 'owner' | 'member';
export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type RuleSource = 'user' | 'ai' | 'system';

// ---------- identidade ----------
export interface Household {
  id: UUID;
  name: string;
  currency: string;
}

export interface Member {
  userId: UUID;
  fullName: string;
  avatarUrl: string | null;
  role: MemberRole;
}

export interface Profile {
  id: UUID;
  fullName: string;
  avatarUrl: string | null;
  householdId: UUID;
}

// ---------- cadastros ----------
export interface Institution {
  id: UUID;
  slug: string;
  name: string;
  color: string | null;
  logoUrl: string | null;
}

export interface Account {
  id: UUID;
  name: string;
  type: AccountType;
  institution: Institution | null;
  ownerUserId: UUID | null; // null = compartilhada
  initialBalanceCents: Cents;
  balanceCents: Cents;
  currency: string;
  color: string | null;
  icon: string | null;
  displayOrder: number;
  archived: boolean;
}

export interface CreditCard {
  id: UUID;
  name: string;
  institution: Institution | null;
  ownerUserId: UUID | null;
  limitCents: Cents;
  usedLimitCents: Cents;
  closingDay: number;
  dueDay: number;
  paymentAccountId: UUID | null;
  color: string | null;
  displayOrder: number;
  archived: boolean;
}

export interface CardInvoice {
  id: UUID;
  cardId: UUID;
  referenceMonth: ISODate; // dia 1
  closingDate: ISODate;
  dueDate: ISODate;
  status: InvoiceStatus;
  totalCents: Cents;
  paidAt: string | null;
}

export interface Category {
  id: UUID;
  kind: CategoryKind;
  name: string;
  parentId: UUID | null;
  color: string;
  icon: string | null;
  isSystem: boolean;
  archived: boolean;
}

export interface Tag {
  id: UUID;
  name: string;
  color: string | null;
}

// ---------- lançamentos ----------
export interface TransactionCategoryRef {
  id: UUID;
  name: string;
  color: string;
  icon: string | null;
}

export interface TransactionSourceRef {
  id: UUID;
  name: string;
  color: string | null;
}

export interface Transaction {
  id: UUID;
  type: TransactionType;
  status: TransactionStatus;
  description: string;
  amountCents: Cents;
  date: ISODate;
  dueDate: ISODate | null;
  account: TransactionSourceRef | null;
  card: TransactionSourceRef | null;
  invoiceId: UUID | null;
  category: TransactionCategoryRef | null;
  transferGroupId: UUID | null;
  installment: { groupId: UUID; number: number; total: number } | null;
  recurringRuleId: UUID | null;
  responsibleUserId: UUID | null; // null = compartilhado
  tags: Tag[];
  notes: string | null;
  attachmentsCount: number;
}

/** Estado derivado — nunca persistido. */
export function isOverdue(t: Pick<Transaction, 'status' | 'dueDate'>, today: ISODate): boolean {
  return t.status === 'pending' && t.dueDate !== null && t.dueDate < today;
}

export interface RecurringRule {
  id: UUID;
  description: string;
  amountCents: Cents;
  type: 'income' | 'expense';
  frequency: RecurrenceFreq;
  intervalCount: number;
  categoryId: UUID | null;
  accountId: UUID | null;
  cardId: UUID | null;
  startDate: ISODate;
  endDate: ISODate | null;
  nextOccurrence: ISODate;
  active: boolean;
}

// ---------- planejamento ----------
export interface Budget {
  id: UUID;
  categoryId: UUID;
  month: ISODate;
  amountCents: Cents;
  spentCents: Cents;
}

export interface Goal {
  id: UUID;
  name: string;
  icon: string | null;
  color: string | null;
  targetAmountCents: Cents;
  currentAmountCents: Cents;
  targetDate: ISODate | null;
  archived: boolean;
}

// ---------- categorização / importação ----------
export interface CategorizationRule {
  id: UUID;
  matcher: string;
  categoryId: UUID;
  source: RuleSource;
  priority: number;
  hits: number;
}

export interface ImportRow {
  date: ISODate;
  description: string;
  amountCents: Cents;
  type: 'income' | 'expense';
  categoryId: UUID | null;
  importHash: string;
  duplicate: boolean;
  selected: boolean;
}

// ---------- relatórios ----------
export interface CashFlowPoint {
  month: ISODate;
  incomeCents: Cents;
  expenseCents: Cents;
}

export interface CategoryBreakdown {
  category: TransactionCategoryRef;
  totalCents: Cents;
  share: number;
}

// ---------- IA ----------
export interface CategorySuggestion {
  transactionId: UUID;
  categoryId: UUID;
  confidence: number;
  source: 'rule' | 'ai';
}

export interface Insight {
  id: UUID;
  kind: 'anomaly' | 'summary' | 'forecast' | 'saving_tip';
  title: string;
  body: string;
  createdAt: string;
}

// ---------- resultado padrão de Server Actions ----------
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };
