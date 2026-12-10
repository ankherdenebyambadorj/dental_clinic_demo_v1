import { eq } from 'drizzle-orm';
import type { Executor } from '../../db/client';
import { settings } from '../../db/schema';

export type SettingsRow = typeof settings.$inferSelect;

export async function getSettings(db: Executor): Promise<SettingsRow> {
  const [row] = await db.select().from(settings).where(eq(settings.id, true));
  if (!row) throw new Error('settings row is missing; run the migrations');
  return row;
}

export async function updateSettings(db: Executor, values: Partial<SettingsRow>): Promise<SettingsRow> {
  const [row] = await db.update(settings).set(values).where(eq(settings.id, true)).returning();
  return row;
}
