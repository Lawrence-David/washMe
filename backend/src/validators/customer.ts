import { z } from 'zod';
import { text } from './common';

export const customerBody = z
  .object({
    name: text(100).min(1, 'Name is required'),
    phone: text(30)
      .regex(/^[0-9+()\s-]*$/, 'Phone may only contain digits, spaces and + ( ) -')
      .default(''),
    email: z.union([z.literal(''), z.string().trim().max(254).email('Invalid email address')]).default(''),
    // Save even if another customer has this phone number (e.g. family members sharing one)
    allowSamePhone: z.boolean().optional(),
  })
  .strict();

export const customerListQuery = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().max(100).optional(),
  })
  .strict();
