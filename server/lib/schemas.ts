import { z } from 'zod';

export const idField = (what: string) => z.uuid({ message: `${what} буруу байна. Дахин сонгоно уу.` });

export const phoneField = z
  .string({ message: 'Утасны дугаараа оруулна уу.' })
  .trim()
  .regex(/^[0-9]{8}$/, { message: 'Утасны дугаар 8 оронтой тоо байна. Дахин оруулна уу.' });

export const dateTimeField = z.iso
  .datetime({ offset: true, message: 'Цаг буруу байна. Огноо, цагаа дахин сонгоно уу.' })
  .transform((v) => new Date(v));

export const dateField = z.iso.date({ message: 'Огноо буруу байна. YYYY-MM-DD хэлбэрээр оруулна уу.' });

export const reasonField = z
  .string({ message: 'Шалтгаанаа бичнэ үү.' })
  .trim()
  .min(1, { message: 'Шалтгаанаа бичнэ үү.' })
  .max(500, { message: 'Шалтгаан 500 тэмдэгтээс хэтрэхгүй.' });

export const nameField = z
  .string({ message: 'Нэрээ оруулна уу.' })
  .trim()
  .min(1, { message: 'Нэрээ оруулна уу.' })
  .max(120, { message: 'Нэр 120 тэмдэгтээс хэтрэхгүй.' });

export const timeField = z
  .string({ message: 'Цагийг ЦЦ:ММ хэлбэрээр оруулна уу.' })
  .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, { message: 'Цагийг ЦЦ:ММ хэлбэрээр оруулна уу. Жишээ: 09:00' });

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

/** {"mon":["09:00","18:00"], ...}: a missing day is closed; start must be before end. */
export const weekHoursField = z
  .partialRecord(z.enum(WEEKDAYS, { message: 'Гарагийн нэр буруу байна.' }), z.tuple([timeField, timeField]))
  .refine((hours) => Object.values(hours).every((h) => !h || h[0] < h[1]), {
    message: 'Эхлэх цаг дуусах цагаас өмнө байна. Цагаа шалгана уу.',
  });

export const optionalPhoneField = z
  .string()
  .trim()
  .regex(/^[0-9]{8}$/, { message: 'Утасны дугаар 8 оронтой тоо байна. Дахин оруулна уу.' })
  .nullable();
