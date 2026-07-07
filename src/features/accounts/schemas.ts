import { z } from 'zod';

export const accountSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(60),
  type: z.enum(['checking', 'savings', 'wallet', 'other']),
  institutionId: z.string().uuid().nullable(),
  initialBalanceCents: z.number().int(),
  ownerUserId: z.string().uuid().nullable(),
  color: z.string().nullable(),
});

export const accountUpdateSchema = accountSchema.partial().extend({
  id: z.string().uuid(),
});

export type AccountInput = z.infer<typeof accountSchema>;
export type AccountUpdateInput = z.infer<typeof accountUpdateSchema>;
