/**
 * Production: which paths get the single-page app (index.html). A path whose last part has
 * a file extension is a file: when express.static did not find it, it must stay a 404, or a
 * missing image or script would come back as HTML with status 200 and hide the error.
 */
export function isPagePath(path: string): boolean {
  if (path === '/api' || path.startsWith('/api/')) return false;
  const last = path.slice(path.lastIndexOf('/') + 1);
  return !last.includes('.');
}
