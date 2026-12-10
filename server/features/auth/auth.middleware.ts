import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { can, type Permission } from '../../auth/permissions';
import type { AuthVerifier } from '../../auth/verifier';
import type { Db } from '../../db/client';
import { AppError, forbidden, unauthorized } from '../../lib/errors';
import { resolvePrincipal } from './auth.service';
import type { PatientAccountRow, StaffRow } from './auth.types';

export const NOT_STAFF_MESSAGE = 'Таны эрх нээгдээгүй байна. Админдаа хандана уу.';
export const NO_PERMISSION_MESSAGE = 'Танд энэ үйлдлийг хийх эрх байхгүй. Админдаа хандана уу.';
export const LINK_PENDING_MESSAGE = 'Таны бүртгэлийг ресепшн хараахан баталгаажуулаагүй байна. Ресепшн рүү хандана уу.';

/** Reads "Authorization: Bearer <token>" and attaches the principal. No token is allowed here. */
export function authenticate(deps: { db: Db; verifier: AuthVerifier; adminEmail: string | null }): RequestHandler {
  return async (req, _res, next) => {
    try {
      const header = req.get('authorization') ?? '';
      const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (!token) return next();
      const identity = await deps.verifier.verify(token);
      if (!identity) return next(unauthorized());
      req.principal = await resolvePrincipal(deps.db, identity, deps.adminEmail);
      next();
    } catch (err) {
      next(err);
    }
  };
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
