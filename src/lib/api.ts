/** The API error shape: { code, message }. The message is Mongolian. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const NETWORK_MESSAGE =
  'Сервертэй холбогдож чадсангүй. Интернэт холболтоо шалгаад хэдэн секундын дараа дахин оролдоно уу.';

type Options = { token?: string | null; method?: string; body?: unknown; formData?: FormData };

/** Calls the API on the current origin (relative URL, never a fixed host). */
export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const method = options.method ?? (options.body === undefined && !options.formData ? 'GET' : 'POST');
  const init: RequestInit = {
    method,
    headers,
    body: options.formData ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
  };

  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    // A network failure ("Failed to fetch"). Reads are safe to try once more.
    if (method !== 'GET') throw new ApiError(0, 'network', NETWORK_MESSAGE);
    await new Promise((r) => setTimeout(r, 300));
    try {
      res = await fetch(`/api${path}`, init);
    } catch {
      throw new ApiError(0, 'network', NETWORK_MESSAGE);
    }
  }

  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data ?? {}) as { code?: string; message?: string };
    throw new ApiError(res.status, err.code ?? 'network', err.message ?? NETWORK_MESSAGE);
  }
  return data as T;
}

/** Any thrown value as a Mongolian message for the screen. */
export function errorMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : NETWORK_MESSAGE;
}
