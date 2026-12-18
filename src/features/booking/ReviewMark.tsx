const HINT = 'Сүүлийн үед олон удаа ирээгүй эсвэл хоцорч цуцалсан. Цаг ойртохоос өмнө залгаж шалгана уу.';

/** ⚠️ on an online booking of a patient with repeated no-shows or late cancels. */
export function ReviewMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={compact ? '' : 'pill pill-warn'} title={HINT} aria-label={HINT} data-testid="review-mark">
      {compact ? '⚠️' : '⚠️ Шалгах'}
    </span>
  );
}

export const REVIEW_HINT = HINT;
