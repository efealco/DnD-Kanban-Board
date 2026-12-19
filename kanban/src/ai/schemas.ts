import { z } from 'zod';

/** Structured output for "Break down": 3 to 7 subtasks. Also used to re-validate the parsed answer. */
export const SubtaskPlanSchema = z.object({
  subtasks: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        description: z.string().max(300),
      }),
    )
    .min(3)
    .max(7),
});

export type Subtask = z.infer<typeof SubtaskPlanSchema>['subtasks'][number];
