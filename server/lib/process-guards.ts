type Log = (...parts: string[]) => void;
type ProcessLike = Pick<NodeJS.Process, 'on'>;

/** Error class and code only: messages can carry tokens, emails or patient data. */
export function describeError(err: unknown): string {
  if (!(err instanceof Error)) return 'unknown';
  const code = (err as { code?: unknown }).code;
  return typeof code === 'string' || typeof code === 'number' ? `${err.name} ${code}` : err.name;
}

/** A stray rejection or exception is logged instead of stopping the server. */
export function installProcessGuards(proc: ProcessLike = process, log: Log = console.error): void {
  proc.on('unhandledRejection', (err) => log('[process] unhandled rejection', describeError(err)));
  proc.on('uncaughtException', (err) => log('[process] uncaught exception', describeError(err)));
}
