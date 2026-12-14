import { date } from '../../lib/format';

export type PhotoKind = 'before' | 'after';
type Photo = { id: string; mimeType: string; createdAt: string; photoKind: PhotoKind | null };

export const KIND_OPTIONS: { value: '' | PhotoKind; label: string }[] = [
  { value: '', label: 'Тэмдэглээгүй' },
  { value: 'before', label: 'Өмнө' },
  { value: 'after', label: 'Дараа' },
];

/** The latest "before" and the latest "after" photo, or null when one is missing. */
export function comparePair<T extends Photo>(files: T[]): { before: T; after: T } | null {
  const latest = (kind: PhotoKind) =>
    files
      .filter((f) => f.photoKind === kind && f.mimeType !== 'application/pdf')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const before = latest('before');
  const after = latest('after');
  return before && after ? { before, after } : null;
}

/** Two photos side by side with their dates. URLs are short-lived signed links. */
export function BeforeAfterView(props: {
  before: { url: string; createdAt: string };
  after: { url: string; createdAt: string };
}) {
  const side = (label: string, p: { url: string; createdAt: string }) => (
    <figure className="flex flex-col gap-1">
      <img src={p.url} alt={label} className="aspect-square w-full rounded-2xl bg-white/40 object-cover" />
      <figcaption className="text-center text-sm">
        <b>{label}</b> · {date(p.createdAt)}
      </figcaption>
    </figure>
  );
  return (
    <div className="grid grid-cols-2 gap-2" data-testid="before-after">
      {side('Өмнө', props.before)}
      {side('Дараа', props.after)}
    </div>
  );
}
