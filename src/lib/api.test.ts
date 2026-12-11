import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, NETWORK_MESSAGE } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('API клиент алдааг монголоор харуулна', () => {
  it('сүлжээ тасарвал "Failed to fetch" биш монгол мессеж', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const err = await api('/me', { token: 't' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).message).toBe(NETWORK_MESSAGE);
    expect((err as ApiError).code).toBe('network');
  });

  it('GET хүсэлт сүлжээний алдаанд нэг удаа дахин оролдоно', async () => {
    const ok = new Response(JSON.stringify({ kind: 'none', email: 'a@b.c' }), { status: 200 });
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(ok);
    vi.stubGlobal('fetch', fetchMock);
    await expect(api('/me', { token: 't' })).resolves.toEqual({ kind: 'none', email: 'a@b.c' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('POST хүсэлтийг дахин илгээхгүй', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(api('/x', { body: {} })).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('серверийн монгол мессежийг тэр чигээр нь харуулна', async () => {
    const body = { code: 'auth_unavailable', message: 'Нэвтрэлтийг шалгаж чадсангүй.' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 503 })));
    await expect(api('/me')).rejects.toMatchObject({ status: 503, code: 'auth_unavailable', message: body.message });
  });

  it('JSON биш хариу (502 HTML) ирвэл монгол мессеж', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 })));
    await expect(api('/me')).rejects.toMatchObject({ status: 502, message: NETWORK_MESSAGE });
  });
});

describe('API клиент: цуцалсан хүсэлт', () => {
  it('signal цуцлагдвал дахин оролдохгүй, цуцалсан шалтгааныг буцаана', async () => {
    const controller = new AbortController();
    const reason = new ApiError(0, 'timeout', 'удаан');
    const fetchMock = vi.fn().mockImplementation(() => {
      controller.abort(reason);
      return Promise.reject(new DOMException('aborted', 'AbortError'));
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(api('/me', { signal: controller.signal })).rejects.toBe(reason);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
