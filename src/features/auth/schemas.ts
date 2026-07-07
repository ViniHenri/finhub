import { z } from 'zod';

export const signInSchema = z.object({
  email: z.string().email('E-mail inválido'),
  password: z.string().min(1, 'Informe a senha'),
});

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2, 'Informe seu nome'),
  email: z.string().email('E-mail inválido'),
  password: z.string().min(8, 'Mínimo de 8 caracteres'),
});

export const resetRequestSchema = z.object({
  email: z.string().email('E-mail inválido'),
});

export const updatePasswordSchema = z.object({
  password: z.string().min(8, 'Mínimo de 8 caracteres'),
});

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
