import type { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { parseInput } from './validate';

/** Wraps an async handler so rejections reach the error handler. */
export function handle(fn: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    fn(req, res).catch(next);
  };
}

const idSchema = z.uuid({ message: 'Буруу дугаар байна. Хуудсаа шинэчлээд дахин оролдоно уу.' });

/** Reads a uuid route parameter. */
export function paramId(req: Request, name = 'id'): string {
  return parseInput(idSchema, req.params[name]);
}

/** Client IP; Render sits behind one proxy ("trust proxy" is set to 1). */
export function clientIp(req: Request): string {
  return req.ip ?? 'unknown';
}
