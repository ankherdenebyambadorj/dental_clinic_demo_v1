import type { ErrorRequestHandler, RequestHandler } from 'express';
import { safePath } from './log';

/** The one error shape the API returns: { code, message }. Message is Mongolian. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const badRequest = (code: string, message: string) => new AppError(400, code, message);
export const forbidden = (code: string, message: string) => new AppError(403, code, message);
export const notFound = (message = 'Мэдээлэл олдсонгүй. Хуудсаа шинэчлээд дахин оролдоно уу.') =>
  new AppError(404, 'not_found', message);
export const conflict = (code: string, message: string) => new AppError(409, code, message);

export const unauthorized = () =>
  new AppError(401, 'unauthorized', 'Нэвтрэх шаардлагатай. Google-ээр дахин нэвтэрнэ үү.');

/** Logs only the code and route: never request bodies, names, phones or medical data. */
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  void next;
  if (res.headersSent) {
    // Too late for a JSON answer: close this response, keep the process running.
    console.error(`[error] ${req.method} ${safePath(req.originalUrl)} after headers`, errorName(err));
    res.end();
    return;
  }
  if (err instanceof AppError) {
    res.status(err.status).json({ code: err.code, message: err.message });
    return;
  }
  if (isBodyParseError(err)) {
    res.status(400).json({ code: 'bad_json', message: 'Илгээсэн мэдээлэл буруу байна. Дахин оролдоно уу.' });
    return;
  }
  console.error(`[error] ${req.method} ${safePath(req.originalUrl)}`, errorName(err));
  res.status(500).json({ code: 'internal', message: 'Системд алдаа гарлаа. Түр хүлээгээд дахин оролдоно уу.' });
};

function isBodyParseError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'type' in err && err.type === 'entity.parse.failed';
}

function errorName(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${(err as { code?: string }).code ?? ''}`;
  return 'unknown';
}

export const TIMEOUT_MESSAGE = 'Сервер удаан хариулж байна. Түр хүлээгээд дахин оролдоно уу.';

/** Answers 503 JSON when a request has no response after `ms`, so the browser never waits forever. */
export function responseDeadline(ms: number): RequestHandler {
  return (req, res, next) => {
    const timer = setTimeout(() => {
      if (res.headersSent) return;
      console.error(`[error] ${req.method} ${safePath(req.originalUrl)} deadline ${ms}ms`);
      res.status(503).json({ code: 'timeout', message: TIMEOUT_MESSAGE });
    }, ms);
    res.on('close', () => clearTimeout(timer));
    next();
  };
}
