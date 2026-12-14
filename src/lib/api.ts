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

type Options = {
  token?: string | null;
  method?: string;
  body?: unknown;
  formData?: FormData;
  /** Aborting rejects with the signal's reason and is never retried. */
  signal?: AbortSignal;
};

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
    signal: options.signal,
  };
  const aborted = () => {
    if (options.signal?.aborted) throw options.signal.reason;
  };

  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    aborted();
    // A network failure ("Failed to fetch"). Reads are safe to try once more.
    if (method !== 'GET') throw new ApiError(0, 'network', NETWORK_MESSAGE);
    await new Promise((r) => setTimeout(r, 300));
    aborted();
    try {
      res = await fetch(`/api${path}`, init);
    } catch {
      aborted();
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

/** Downloads a file the API renders (e.g. a PDF) and saves it under fileName. */
export async function downloadFile(path: string, token: string, fileName: string): Promise<void> {
  const res = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const e = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
    throw new ApiError(res.status, e.code ?? 'network', e.message ?? 'Татаж чадсангүй. Дахин оролдоно уу.');
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
