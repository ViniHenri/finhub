import { z } from 'zod';

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(40),
  kind: z.enum(['income', 'expense']),
  color: z.string().min(1),
  parentId: z.string().uuid().nullable(),
});

export const categoryUpdateSchema = categorySchema.partial().extend({ id: z.string().uuid() });

export const mergeCategoriesSchema = z.object({
  sourceId: z.string().uuid(),
  targetId: z.string().uuid(),
});

export type CategoryInput = z.infer<typeof categorySchema>;
