import { z } from 'zod';

// Account type enum
export const accountTypeSchema = z.enum(['asset', 'liability', 'equity', 'revenue', 'expense']);

// Entry status enum
export const entryStatusSchema = z.enum(['draft', 'posted', 'void']);

// Account validators
export const createAccountSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive(),
    accountCode: z.string().min(1).max(50),
    accountName: z.string().min(1).max(200),
    accountType: accountTypeSchema,
    parentId: z.number().int().positive().optional().nullable(),
    description: z.string().max(500).optional().nullable(),
  }),
});

export const updateAccountSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    accountName: z.string().min(1).max(200).optional(),
    description: z.string().max(500).optional().nullable(),
    isActive: z.boolean().optional(),
  }),
});

export const getAccountSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
});

// Journal Entry validators
export const createJournalEntrySchema = z.object({
  body: z.object({
    businessId: z.number().int().positive(),
    branchId: z.number().int().positive().optional().nullable(),
    entryDate: z.string(),
    entries: z.array(z.object({
      accountId: z.number().int().positive(),
      debit: z.number().min(0).default(0),
      credit: z.number().min(0).default(0),
      description: z.string().min(1).max(1000),
      reference: z.string().max(100).optional().nullable(),
    })).min(2, 'At least 2 entries required (debit and credit)')
      .refine((entries) => {
        const seen = new Set<number>();
        return entries.every((entry) => {
          if (seen.has(entry.accountId)) return false;
          seen.add(entry.accountId);
          return true;
        });
      }, 'Journal entry cannot include the same account more than once')
      .refine((entries) => entries.every((entry) => !(entry.debit > 0 && entry.credit > 0)), 'Each journal line must be either debit or credit, not both')
      .refine((entries) => entries.every((entry) => !(entry.debit === 0 && entry.credit === 0)), 'Each journal line must contain a non-zero debit or credit value'),
  }),
});

export const postJournalEntrySchema = z.object({
  params: z.object({
    journalNumber: z.string().min(1),
  }),
});

// Validator functions
export const validateCreateAccount = (req: any, _res: any, next: any) => {
  try {
    createAccountSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateAccount = (req: any, _res: any, next: any) => {
  try {
    updateAccountSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetAccount = (req: any, _res: any, next: any) => {
  try {
    getAccountSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateCreateJournalEntry = (req: any, _res: any, next: any) => {
  try {
    createJournalEntrySchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validatePostJournalEntry = (req: any, _res: any, next: any) => {
  try {
    postJournalEntrySchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};
