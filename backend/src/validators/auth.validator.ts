import { z } from 'zod';

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Name or email is required').optional(),
  email: z.string().trim().min(1, 'Name or email is required').optional(),
  password: z.string().min(1, 'Password is required'),
}).refine((data) => Boolean(data.identifier || data.email), {
  path: ['identifier'],
  message: 'Name or email is required',
}).transform(({ identifier, email, password }) => ({
  identifier: identifier ?? email!,
  password,
}));

export type LoginInput = z.infer<typeof loginSchema>;
