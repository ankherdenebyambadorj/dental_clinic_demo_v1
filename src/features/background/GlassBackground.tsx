/**
 * Fixed background behind the signed-in apps (/staff, /doctor): the dashboard design's pale wash
 * with large faint circles, drawn in CSS. No video or photo.
 */
export function GlassBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-mist" data-testid="glass-bg">
      <div className="page-wash absolute inset-0" data-testid="page-wash" />
    </div>
  );
}
