import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api';
import type { AuthClient } from './authClient';
import { createSessionController, SESSION_TIMEOUT_MESSAGE, type Me } from './sessionController';

afterEach(() => vi.useRealTimers());

const STAFF: Me = {
  kind: 'staff',
  staff: {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'owner@example.com',
    fullName: 'Туршилт',
    role: 'admin',
    branchId: null,
    photoPath: null,
    phone: null,
    qualifications: '',
    experienceYears: null,
  },
};

/**
 * Behaves like supabase-js: every onChange subscription is answered with INITIAL_SESSION
 * a moment later, and the listener is awaited inside the client's lock.
 */
class FakeSupabaseAuth implements AuthClient {
  token: string | null = 'fake-token';
  hangGetToken = false;
  insideCallback = false;
  calledInsideCallback = false;
  private readonly listeners = new Set<() => void>();

  async getToken() {
    if (this.insideCallback) this.calledInsideCallback = true;
    if (this.hangGetToken) return new Promise<string | null>(() => {});
    return this.token;
  }
  async signInWithGoogle() {}
  async signInAnonymously() {}
  async signOut() {
    this.token = null;
    this.emit();
  }
  async getUser() {
    return null;
  }
  onChange(listener: () => void) {
    this.listeners.add(listener);
    setTimeout(() => this.emitTo(listener), 0);
    return () => this.listeners.delete(listener);
  }
  emit() {
    this.listeners.forEach((l) => this.emitTo(l));
  }
  private emitTo(listener: () => void) {
    if (!this.listeners.has(listener)) return;
    this.insideCallback = true;
    listener();
    this.insideCallback = false;
  }
}

const flush = () => new Promise((r) => setTimeout(r, 20));

function setup(auth: AuthClient, fetchMe: (token: string, signal: AbortSignal) => Promise<Me>, timeoutMs = 1000) {
  const fetchSpy = vi.fn(fetchMe);
  const controller = createSessionController({ getAuth: async () => auth, fetchMe: fetchSpy, timeoutMs });
  controller.start();
  return { controller, fetchSpy };
}

describe('Сешн: supabase-js INITIAL_SESSION давталт үүсгэхгүй', () => {
  it('сешнтэй хэрэглэгч нэвтэрсэн төлөвт орж, /api/me-г нэг л удаа дуудна', async () => {
    const auth = new FakeSupabaseAuth();
    const { controller, fetchSpy } = setup(auth, async () => STAFF);
    await flush();
    await flush();
    expect(controller.get().state).toBe('signed_in');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    controller.stop();
  });

  it('сешнгүй хэрэглэгч нэвтрэх дэлгэц харна, /api/me дуудахгүй', async () => {
    const auth = new FakeSupabaseAuth();
    auth.token = null;
    const { controller, fetchSpy } = setup(auth, async () => STAFF);
    await flush();
    expect(controller.get().state).toBe('signed_out');
    expect(fetchSpy).not.toHaveBeenCalled();
    controller.stop();
  });

  it('onChange callback дотор supabase-ийн функц дуудахгүй (deadlock-оос сэргийлнэ)', async () => {
    const auth = new FakeSupabaseAuth();
    const { controller } = setup(auth, async () => STAFF);
    await flush();
    auth.emit();
    await flush();
    expect(auth.calledInsideCallback).toBe(false);
    controller.stop();
  });

  it('токен шинэчлэгдвэл шинэ токенийг хэрэглэнэ, гарвал нэвтрэх дэлгэц рүү шилжинэ', async () => {
    const auth = new FakeSupabaseAuth();
    const { controller } = setup(auth, async () => STAFF);
    await flush();
    auth.token = 'refreshed-token';
    auth.emit();
    await flush();
    const s = controller.get();
    expect(s.state === 'signed_in' && s.token).toBe('refreshed-token');
    await auth.signOut();
    await flush();
    expect(controller.get().state).toBe('signed_out');
    controller.stop();
  });
});

describe('Сешн: хариу ирэхгүй бол хоосон карт биш алдааны карт', () => {
  it('/api/me хариу өгөхгүй бол хугацаа дуусахад алдаа ба дахин оролдох', async () => {
    vi.useFakeTimers();
    const auth = new FakeSupabaseAuth();
    let hang = true;
    const { controller } = setup(
      auth,
      (_token, signal) =>
        hang
          ? new Promise<Me>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
          : Promise.resolve(STAFF),
      1000,
    );
    await vi.advanceTimersByTimeAsync(1100);
    const s = controller.get();
    expect(s.state).toBe('error');
    if (s.state !== 'error') return;
    expect(s.message).toBe(SESSION_TIMEOUT_MESSAGE);
    hang = false;
    s.retry();
    await vi.advanceTimersByTimeAsync(10);
    expect(controller.get().state).toBe('signed_in');
    controller.stop();
  });

  it('getToken() хариу өгөхгүй бол (supabase lock) хугацаа дуусахад алдаа', async () => {
    vi.useFakeTimers();
    const auth = new FakeSupabaseAuth();
    auth.hangGetToken = true;
    const { controller, fetchSpy } = setup(auth, async () => STAFF, 1000);
    await vi.advanceTimersByTimeAsync(1100);
    expect(controller.get()).toMatchObject({ state: 'error', code: 'timeout/0' });
    expect(fetchSpy).not.toHaveBeenCalled();
    controller.stop();
  });

  it('401 ирвэл гараад нэвтрэх дэлгэц харна (татгалзсан тохиолдол)', async () => {
    const auth = new FakeSupabaseAuth();
    const { controller } = setup(auth, async () => {
      throw new ApiError(401, 'unauthorized', 'Нэвтрэх шаардлагатай.');
    });
    await flush();
    await flush();
    expect(controller.get().state).toBe('signed_out');
    controller.stop();
  });

  it('серверийн 503 мессежийг кодтой нь харуулна', async () => {
    const auth = new FakeSupabaseAuth();
    const { controller } = setup(auth, async () => {
      throw new ApiError(503, 'auth_unavailable', 'Нэвтрэлтийг шалгаж чадсангүй.');
    });
    await flush();
    expect(controller.get()).toMatchObject({
      state: 'error',
      code: 'auth_unavailable/503',
      message: 'Нэвтрэлтийг шалгаж чадсангүй.',
    });
    controller.stop();
  });
});
