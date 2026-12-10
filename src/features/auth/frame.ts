/** Google refuses to sign in inside a frame. */
export function isInFrame(win: { self: unknown; top: unknown } = window): boolean {
  try {
    return win.self !== win.top;
  } catch {
    return true; // cross-origin parent
  }
}

/** Where Google sends the user back: the current origin and page, never a fixed host. */
export function redirectUrl(loc: Pick<Location, 'origin' | 'pathname'> = window.location): string {
  return `${loc.origin}${loc.pathname}`;
}
