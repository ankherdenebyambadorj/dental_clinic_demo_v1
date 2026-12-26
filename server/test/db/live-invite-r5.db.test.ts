import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { LiveHub, type LiveEvent } from '../../features/live/live.hub';
import { seedBasics } from '../fixtures';
import { createTestContext, resetDb } from '../harness';

/**
 * Round 5 bug: an invited doctor or receptionist signs in with Google for the first time, which
 * creates their staff row during a GET. The admin's open «Эмч нар» list kept showing the invite
 * as waiting, because only POST/PUT/PATCH/DELETE announced a change.
 */
const hub = new LiveHub();
const ctx = createTestContext({ live: hub });
afterAll(() => ctx.close());
let events: LiveEvent[] = [];
let stop: () => void = () => undefined;

beforeEach(async () => {
  await resetDb(ctx.db);
  await seedBasics(ctx);
  stop();
  events = [];
  stop = hub.subscribe((e) => events.push(e));
});

const ROLES = [
  ['doctor', 'invite.doctor@example.com', '0f000000-0000-4000-8000-0000000000a1'],
  ['reception', 'invite.reception@example.com', '0f000000-0000-4000-8000-0000000000a2'],
] as const;

describe('Урилга: анх нэвтрэхэд админы жагсаалт шууд шинэчлэгдэнэ', () => {
  for (const [role, email, userId] of ROLES) {
    it(`урьсан ${role} Google-ээр анх нэвтрэхэд "team" зарлагдаж, урилга хүлээгдэхээс гарна`, async () => {
      const invited = await ctx.as('admin').post('/api/team/invites').send({ email, role, fullName: 'Урьсан Туршилт' });
      expect(invited.status).toBe(201);
      events = [];

      ctx.signIn(`first-${role}`, { userId, email, emailVerified: true });
      const me = await ctx.api.get('/api/me').set('Authorization', `Bearer first-${role}`);
      expect(me.status).toBe(200);
      expect(events.map((e) => e.area)).toEqual(['team']);

      const team = await ctx.as('admin').get('/api/team');
      expect(team.body.invites).toEqual([]);
      expect(team.body.staff.some((s: { email: string; role: string }) => s.email === email && s.role === role)).toBe(
        true,
      );
      // The second sign-in changes nothing and announces nothing.
      events = [];
      await ctx.api.get('/api/me').set('Authorization', `Bearer first-${role}`);
      expect(events).toEqual([]);
    });
  }

  it('урилгагүй и-мэйл нэвтрэхэд юу ч зарлагдахгүй', async () => {
    ctx.signIn('stranger', {
      userId: '0f000000-0000-4000-8000-0000000000a3',
      email: 'nobody@example.com',
      emailVerified: true,
    });
    await ctx.api.get('/api/me').set('Authorization', 'Bearer stranger');
    expect(events).toEqual([]);
  });
});
