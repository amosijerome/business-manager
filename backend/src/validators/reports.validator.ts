import { z } from 'zod';

export const riskAssessmentQuerySchema = z.object({
  query: z.object({
    days: z.enum(['7', '30', '90']).optional(),
  }),
});
