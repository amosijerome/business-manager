import { z } from 'zod';

export const assistantQuestionSchema = z.object({
  body: z.object({
    question: z.string().trim().min(2).max(500),
  }),
});

export const assistantScheduleSchema = z.object({
  body: z.object({
    enabled: z.boolean(),
    cadence: z.enum(['weekly', 'monthly']),
  }),
});
