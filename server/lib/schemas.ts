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
