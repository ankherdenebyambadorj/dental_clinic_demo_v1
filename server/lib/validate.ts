import type { z } from 'zod';
import { badRequest } from './errors';

/** Parses input with a Zod schema; refuses with the first Mongolian issue message. */
export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const first = result.error.issues[0];
  const message =
    first?.message && /[А-Яа-яӨөҮүЁё]/.test(first.message)
      ? first.message
      : 'Мэдээлэл дутуу эсвэл буруу байна. Шалгаад дахин оролдоно уу.';
  throw badRequest('validation', message);
}
