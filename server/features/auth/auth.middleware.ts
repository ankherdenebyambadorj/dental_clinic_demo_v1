import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { can, type Permission } from '../../auth/permissions';
import { AuthUnavailableError, type AuthVerifier, type VerifiedIdentity } from '../../auth/verifier';
import { pgErrorInfo, type Db } from '../../db/client';
import { AppError, forbidden, unauthorized } from '../../lib/errors';
import { logEvent } from '../../lib/log';
import { resolvePrincipal, type ResolveStep } from './auth.service';
import type { PatientAccountRow, StaffRow } from './auth.types';

export const NOT_STAFF_MESSAGE = 'Таны эрх нээгдээгүй байна. Админдаа хандана уу.';
export const NO_PERMISSION_MESSAGE = 'Танд энэ үйлдлийг хийх эрх байхгүй. Админдаа хандана уу.';
export const AUTH_UNAVAILABLE_MESSAGE =
  'Нэвтрэлтийг шалгаж чадсангүй. Хэдэн секунд хүлээгээд дахин оролдоно уу. Давтагдвал админдаа хандана уу.';
export const AUTH_BUSY_MESSAGE =
  'Нэвтрэлтийг шалгахад сервер завгүй байна. Хэдэн секунд хүлээгээд дахин оролдоно уу. Давтагдвал админдаа хандана уу.';
export const DEFAULT_AUTH_TIMEOUT_MS = 10_000;
/** Limit for the database part of sign-in (lookups, first admin, invites). */
export const DEFAULT_AUTH_DB_TIMEOUT_MS = 8_000;

/** Postgres: statement_timeout (57014) or lock_timeout (55P03). */
const DB_TIMEOUT_CODES = new Set(['57014', '55P03']);

class AuthDbTimeoutError extends Error {
  constructor(ms: number) {
    super(`auth db timeout ${ms}ms`);
    this.name = 'AuthDbTimeoutError';
  }
}
export const LINK_PENDING_MESSAGE = 'Таны бүртгэлийг ресепшн хараахан баталгаажуулаагүй байна. Ресепшн рүү хандана уу.';

/** Reads "Authorization: Bearer <token>" and attaches the principal. No token is allowed here. */
export function authenticate(deps: {
  db: Db;
  verifier: AuthVerifier;
  adminEmail: string | null;
  authTimeoutMs?: number;
  authDbTimeoutMs?: number;
  /** Called after a sign-in created or linked a staff row (an accepted invite, the first admin). */
  onStaffClaimed?: () => void;
}): RequestHandler {
  const timeoutMs = deps.authTimeoutMs ?? DEFAULT_AUTH_TIMEOUT_MS;
  const dbTimeoutMs = deps.authDbTimeoutMs ?? DEFAULT_AUTH_DB_TIMEOUT_MS;
  return async (req, _res, next) => {
    const header = req.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) return next();
    const started = Date.now();
    const elapsed = () => Date.now() - started;
    // Steps, error classes and timings only: never the token, keys, email or patient data.
    let identity: VerifiedIdentity | null;
    try {
      identity = await withTimeout(
        deps.verifier.verify(token),
        timeoutMs,
        () => new AuthUnavailableError(`timeout ${timeoutMs}ms`),
      );
    } catch (err) {
      logEvent('auth', 'verify_failed', { reason: errorReason(err), ms: elapsed() });
      return next(new AppError(503, 'auth_unavailable', AUTH_UNAVAILABLE_MESSAGE));
    }
    if (!identity) {
      logEvent('auth', 'token_rejected', { ms: elapsed() });
      return next(unauthorized());
    }
    logEvent('auth', 'verified', {
      ms: elapsed(),
      emailVerified: identity.emailVerified,
      adminEmail: Boolean(deps.adminEmail && identity.email === deps.adminEmail),
    });
    let step: ResolveStep | 'start' = 'start';
    try {
      const resolving = resolvePrincipal(deps.db, identity, deps.adminEmail, {
        dbTimeoutMs,
        onStep: (s) => (step = s),
        onClaimed: deps.onStaffClaimed,
      });
      // Lone lookups have no server-side limit: the request still gets its answer in time.
      req.principal = await withTimeout(resolving, dbTimeoutMs + 2_000, () => new AuthDbTimeoutError(dbTimeoutMs));
      logEvent('auth', 'resolved', { kind: req.principal.kind, step, ms: elapsed() });
      next();
    } catch (err) {
      logEvent('auth', 'resolve_failed', { step, reason: errorReason(err), ms: elapsed() });
      const busy = err instanceof AuthDbTimeoutError || DB_TIMEOUT_CODES.has(pgErrorInfo(err).code ?? '');
      next(busy ? new AppError(503, 'auth_busy', AUTH_BUSY_MESSAGE) : err);
    }
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, error: () => Error): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(error()), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function errorReason(err: unknown): string {
  if (err instanceof AuthUnavailableError) return err.reason;
  if (err instanceof Error) {
    const code = pgErrorInfo(err).code ?? (err as { code?: unknown }).code;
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
