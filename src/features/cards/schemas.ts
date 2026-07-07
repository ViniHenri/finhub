import { z } from 'zod';

export const cardSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(60),
  institutionId: z.string().uuid().nullable(),
  paymentAccountId: z.string().uuid().nullable(),
  ownerUserId: z.string().uuid().nullable(),
  limitCents: z.number().int().min(0),
  closingDay: z.number().int().min(1, 'Entre 1 e 28').max(28, 'Entre 1 e 28'),
  dueDay: z.number().int().min(1, 'Entre 1 e 28').max(28, 'Entre 1 e 28'),
  color: z.string().nullable(),
});

export const cardUpdateSchema = cardSchema.partial().extend({ id: z.string().uuid() });

export type CardInput = z.infer<typeof cardSchema>;
