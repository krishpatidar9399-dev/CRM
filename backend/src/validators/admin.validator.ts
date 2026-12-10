import { z } from 'zod';

export const mainGroupSchema = z.enum(['B2B', 'B2C']);

export const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  mainGroup: mainGroupSchema,
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2).optional(),
  email: z.string().trim().email().optional(),
  mainGroup: mainGroupSchema.optional(),
  isActive: z.boolean().optional(),
});

export const resetUserPasswordSchema = z.object({
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const createProductGroupSchema = z.object({
  name: z.string().trim().min(1, 'Product group name is required'),
  mainGroup: mainGroupSchema,
});

export const updateProductGroupSchema = z.object({
  name: z.string().trim().min(1).optional(),
  isActive: z.boolean().optional(),
});

export const updateLimitsSchema = z.object({
  batchSize: z.coerce.number().int().min(1, 'Batch size must be at least 1'),
  dailyLimit: z.coerce.number().int().min(1, 'Daily limit must be at least 1'),
  totalFetchLimit: z.coerce.number().int().min(0, 'Total fetch limit cannot be negative'),
});

export const importLeadsMetaSchema = z.object({
  mainGroup: mainGroupSchema,
  productGroupId: z.string().trim().min(1, 'Product group is required'),
  manualColumns: z.enum(['true', 'false']).optional().transform((value) => value === 'true'),
  firstRowIsHeader: z.enum(['true', 'false']).optional().transform((value) => value === 'true'),
  nameColumn: z.coerce.number().int().min(0).optional(),
  phoneColumn: z.coerce.number().int().min(0).optional(),
  emailColumn: z.coerce.number().int().min(0).optional(),
  cityColumn: z.coerce.number().int().min(0).optional(),
  stateColumn: z.coerce.number().int().min(0).optional(),
  addressColumn: z.coerce.number().int().min(0).optional(),
  pinCodeColumn: z.coerce.number().int().min(0).optional(),
  includeDuplicates: z.enum(['true', 'false']).optional(),
});

export const deleteLeadsByFilterSchema = z.object({
  productGroupId: z.string().trim().min(1, 'Product group is required'),
  status: z.enum([
    'UNASSIGNED',
    'PENDING',
    'CALL_NOT_RECEIVED',
    'SWITCH_OFF',
    'BUSY',
    'INTERESTED',
    'NOT_INTERESTED',
    'WRONG_NUMBER',
  ]),
});
