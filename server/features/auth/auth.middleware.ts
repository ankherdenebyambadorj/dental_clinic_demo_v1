import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { can, type Permission } from '../../auth/permissions';
import { AuthUnavailableError, type AuthVerifier, type VerifiedIdentity } from '../../auth/verifier';
import type { Db } from '../../db/client';
import { AppError, forbidden, unauthorized } from '../../lib/errors';
import { logEvent } from '../../lib/log';
import { resolvePrincipal } from './auth.service';
import type { PatientAccountRow, StaffRow } from './auth.types';

export const NOT_STAFF_MESSAGE = 'Таны эрх нээгдээгүй байна. Админдаа хандана уу.';
export const NO_PERMISSION_MESSAGE = 'Танд энэ үйлдлийг хийх эрх байхгүй. Админдаа хандана уу.';
export const AUTH_UNAVAILABLE_MESSAGE =
  'Нэвтрэлтийг шалгаж чадсангүй. Хэдэн секунд хүлээгээд дахин оролдоно уу. Давтагдвал админдаа хандана уу.';
export const DEFAULT_AUTH_TIMEOUT_MS = 10_000;
export const LINK_PENDING_MESSAGE = 'Таны бүртгэлийг ресепшн хараахан баталгаажуулаагүй байна. Ресепшн рүү хандана уу.';

/** Reads "Authorization: Bearer <token>" and attaches the principal. No token is allowed here. */
export function authenticate(deps: {
  db: Db;
  verifier: AuthVerifier;
  adminEmail: string | null;
  authTimeoutMs?: number;
}): RequestHandler {
  const timeoutMs = deps.authTimeoutMs ?? DEFAULT_AUTH_TIMEOUT_MS;
  return async (req, _res, next) => {
    const header = req.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) return next();
    const started = Date.now();
    let identity: VerifiedIdentity | null;
    try {
      identity = await withTimeout(deps.verifier.verify(token), timeoutMs);
    } catch (err) {
      // Ids and timings only: never the token or the email.
      logEvent('auth', 'verify_failed', { reason: errorReason(err), ms: Date.now() - started });
      return next(new AppError(503, 'auth_unavailable', AUTH_UNAVAILABLE_MESSAGE));
    }
    if (!identity) {
      logEvent('auth', 'token_rejected', { ms: Date.now() - started });
      return next(unauthorized());
    }
    try {
      req.principal = await resolvePrincipal(deps.db, identity, deps.adminEmail);
      logEvent('auth', 'resolved', { kind: req.principal.kind, ms: Date.now() - started });
      next();
    } catch (err) {
      logEvent('auth', 'resolve_failed', { reason: errorReason(err), ms: Date.now() - started });
      next(err);
    }
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AuthUnavailableError(`timeout ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function errorReason(err: unknown): string {
  if (err instanceof AuthUnavailableError) return err.reason;
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    return typeof code === 'string' ? `${err.name} ${code}` : err.name;
  }
  return 'unknown';
}

export function requireSignedIn(req: Request, _res: Response, next: NextFunction): void {
  next(req.principal ? undefined : unauthorized());
}

export function requireStaff(permission?: Permission): RequestHandler {
  return (req, _res, next) => {
    const p = req.principal;
    if (!p) return next(unauthorized());
    if (p.kind !== 'staff') return next(forbidden('not_staff', NOT_STAFF_MESSAGE));
    if (permission && !can(p.staff.role, permission)) return next(forbidden('no_permission', NO_PERMISSION_MESSAGE));
    next();
  };
}

export function requireLinkedPatient(req: Request, _res: Response, next: NextFunction): void {
  const p = req.principal;
  if (!p) return next(unauthorized());
  if (p.kind !== 'patient' || p.account.status !== 'linked' || !p.account.patientId) {
    return next(forbidden('link_pending', LINK_PENDING_MESSAGE));
  }
  next();
}

export function currentStaff(req: Request): StaffRow {
  if (req.principal?.kind !== 'staff') throw new AppError(403, 'not_staff', NOT_STAFF_MESSAGE);
  return req.principal.staff;
}

export function currentLinkedPatient(req: Request): PatientAccountRow & { patientId: string } {
  const p = req.principal;
  if (p?.kind !== 'patient' || p.account.status !== 'linked' || !p.account.patientId) {
    throw new AppError(403, 'link_pending', LINK_PENDING_MESSAGE);
  }
  return { ...p.account, patientId: p.account.patientId };
}
