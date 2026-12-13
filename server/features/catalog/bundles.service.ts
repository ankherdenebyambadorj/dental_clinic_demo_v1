import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { invoices, serviceBundleItems, serviceBundles, services } from '../../db/schema';
import { writeAudit, type Actor } from '../../lib/audit';
import { badRequest, notFound } from '../../lib/errors';
import type { StaffRow } from '../auth/auth.types';
import { findPatient } from '../patients/patients.repository';

const actorOf = (s: StaffRow): Actor => ({ kind: 'staff', id: s.id });
export const MIN_BUNDLE_SERVICES = 2;

/** Bundles with their services and what those cost one by one. */
export async function listBundles(db: Db) {
  const rows = await db.select().from(serviceBundles).orderBy(asc(serviceBundles.name));
  const items = await db
    .select({ bundleId: serviceBundleItems.bundleId, id: services.id, name: services.name, price: services.price })
    .from(serviceBundleItems)
    .innerJoin(services, eq(services.id, serviceBundleItems.serviceId));
  return rows.map((b) => {
    const own = items.filter((i) => i.bundleId === b.id).map(({ id, name, price }) => ({ id, name, price }));
    return { ...b, services: own, servicesTotal: own.reduce((sum, s) => sum + s.price, 0) };
  });
}

async function checkServices(db: Pick<Db, 'select'>, serviceIds: string[]) {
  const ids = [...new Set(serviceIds)];
  if (ids.length < MIN_BUNDLE_SERVICES) {
    throw badRequest('bundle_too_small', 'Багцад дор хаяж 2 өөр үйлчилгээ сонгоно уу.');
  }
  const found = await db.select({ id: services.id }).from(services).where(inArray(services.id, ids));
  if (found.length !== ids.length) throw badRequest('invalid_service', 'Үйлчилгээ олдсонгүй. Дахин сонгоно уу.');
  return ids;
}

export async function createBundle(
  db: Db,
  actor: StaffRow,
  input: { name: string; price: number; serviceIds: string[] },
) {
  return db.transaction(async (tx) => {
    const ids = await checkServices(tx, input.serviceIds);
    const [row] = await tx.insert(serviceBundles).values({ name: input.name, price: input.price }).returning();
    await tx.insert(serviceBundleItems).values(ids.map((serviceId) => ({ bundleId: row.id, serviceId })));
    await writeAudit(tx, actorOf(actor), 'bundle.create', 'service_bundle', row.id, {
      price: row.price,
      services: ids.length,
    });
    return row;
  });
}

export async function updateBundle(
  db: Db,
  actor: StaffRow,
  id: string,
  input: { name?: string; price?: number; active?: boolean; serviceIds?: string[] },
) {
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(serviceBundles).where(eq(serviceBundles.id, id)).for('update');
    if (!before) throw notFound('Багц олдсонгүй.');
    const { serviceIds, ...values } = input;
    const [row] = Object.keys(values).length
      ? await tx.update(serviceBundles).set(values).where(eq(serviceBundles.id, id)).returning()
      : [before];
    if (serviceIds) {
      const ids = await checkServices(tx, serviceIds);
      await tx.delete(serviceBundleItems).where(eq(serviceBundleItems.bundleId, id));
      await tx.insert(serviceBundleItems).values(ids.map((serviceId) => ({ bundleId: id, serviceId })));
    }
    await writeAudit(tx, actorOf(actor), 'bundle.update', 'service_bundle', id, {
      price: { from: before.price, to: row.price },
      active: row.active,
    });
    return row;
  });
}

/** Sells a bundle: one invoice at the bundle price, without a visit. */
export async function invoiceBundle(db: Db, actor: StaffRow, input: { patientId: string; bundleId: string }) {
  return db.transaction(async (tx) => {
    if (!(await findPatient(tx, input.patientId))) throw badRequest('invalid_patient', 'Өвчтөн олдсонгүй.');
    const [bundle] = await tx
      .select()
      .from(serviceBundles)
      .where(and(eq(serviceBundles.id, input.bundleId), eq(serviceBundles.active, true)));
    if (!bundle) throw badRequest('invalid_bundle', 'Багц олдсонгүй эсвэл унтраалттай байна. Өөр багц сонгоно уу.');
    if (bundle.price <= 0) throw badRequest('invalid_bundle', 'Үнэгүй багцад нэхэмжлэх үүсгэхгүй.');
    const [invoice] = await tx
      .insert(invoices)
      .values({ patientId: input.patientId, bundleId: bundle.id, total: bundle.price, createdBy: actor.id })
      .returning();
    await writeAudit(tx, actorOf(actor), 'invoice.create', 'invoice', invoice.id, {
      bundleId: bundle.id,
      total: invoice.total,
    });
    return invoice;
  });
}
