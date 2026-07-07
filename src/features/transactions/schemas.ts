import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida');

export const transactionSchema = z
  .object({
    type: z.enum(['income', 'expense']),
    description: z.string().trim().min(1, 'Descreva o lançamento').max(140),
    amountCents: z.number().int().positive('Valor deve ser maior que zero'),
    date: isoDate,
    dueDate: isoDate.nullable(),
    status: z.enum(['pending', 'cleared']),
    accountId: z.string().uuid().nullable(),
    cardId: z.string().uuid().nullable(),
    categoryId: z.string().uuid().nullable(),
    responsibleUserId: z.string().uuid().nullable(),
    tagIds: z.array(z.string().uuid()).default([]),
    notes: z.string().trim().max(2000).nullable(),
  })
  .refine((d) => (d.accountId === null) !== (d.cardId === null), {
    message: 'Escolha uma conta OU um cartão',
    path: ['accountId'],
  });

export const transactionUpdateSchema = z.object({
  id: z.string().uuid(),
  description: z.string().trim().min(1).max(140).optional(),
  amountCents: z.number().int().positive().optional(),
  date: isoDate.optional(),
  dueDate: isoDate.nullable().optional(),
  status: z.enum(['pending', 'cleared']).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  responsibleUserId: z.string().uuid().nullable().optional(),
  tagIds: z.array(z.string().uuid()).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export const transferSchema = z
  .object({
    fromAccountId: z.string().uuid('Escolha a conta de origem'),
    toAccountId: z.string().uuid('Escolha a conta de destino'),
    amountCents: z.number().int().positive('Valor deve ser maior que zero'),
    date: isoDate,
    description: z.string().trim().max(140).nullable(),
  })
  .refine((d) => d.fromAccountId !== d.toAccountId, {
    message: 'Origem e destino devem ser diferentes',
    path: ['toAccountId'],
  });

export const installmentSchema = z.object({
  cardId: z.string().uuid('Escolha o cartão'),
  description: z.string().trim().min(1, 'Descreva a compra').max(140),
  totalCents: z.number().int().positive('Valor deve ser maior que zero'),
  count: z.number().int().min(2, 'Mínimo 2 parcelas').max(48, 'Máximo 48 parcelas'),
  firstDate: isoDate,
  categoryId: z.string().uuid().nullable(),
  responsibleUserId: z.string().uuid().nullable(),
});

export const recurringSchema = z
  .object({
    description: z.string().trim().min(1).max(140),
    amountCents: z.number().int().positive(),
    type: z.enum(['income', 'expense']),
    frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
    intervalCount: z.number().int().min(1).max(60),
    startDate: isoDate,
    endDate: isoDate.nullable(),
    accountId: z.string().uuid().nullable(),
    cardId: z.string().uuid().nullable(),
    categoryId: z.string().uuid().nullable(),
    responsibleUserId: z.string().uuid().nullable(),
  })
  .refine((d) => (d.accountId === null) !== (d.cardId === null), {
    message: 'Escolha uma conta OU um cartão',
    path: ['accountId'],
  });

export type TransactionInput = z.infer<typeof transactionSchema>;
export type TransferInput = z.infer<typeof transferSchema>;
export type InstallmentInput = z.infer<typeof installmentSchema>;
export type RecurringInput = z.infer<typeof recurringSchema>;

/** Filtros da tela de transações (espelhados na URL). */
export interface TransactionFilters {
  from: string;
  to: string;
  type?: 'income' | 'expense' | 'transfer';
  accountId?: string;
  cardId?: string;
  categoryId?: string;
  responsible?: string; // userId | 'shared'
  status?: 'pending' | 'cleared' | 'overdue';
  tagId?: string;
  q?: string;
}
