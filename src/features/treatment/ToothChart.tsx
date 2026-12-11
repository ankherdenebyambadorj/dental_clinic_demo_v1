const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

export type ToothMark = 'planned' | 'done';

/** FDI chart of permanent teeth. Marked teeth show plan steps; tapping picks a tooth. */
export function ToothChart(props: {
  marks: Partial<Record<number, ToothMark>>;
  selected?: number | null;
  onPick?: (tooth: number) => void;
  /** What the colours mean; plans by default. */
  legend?: string;
}) {
  const row = (teeth: number[]) => (
    <div className="flex justify-center gap-1">
      {teeth.map((t) => {
        const mark = props.marks[t];
        const look =
          props.selected === t
            ? 'bg-white text-slate-800'
            : mark === 'done'
              ? 'bg-emerald-400/80'
              : mark === 'planned'
                ? 'bg-amber-300/80 text-slate-900'
                : 'bg-white/15';
        return (
          <button
            key={t}
            type="button"
            disabled={!props.onPick}
            aria-label={`${t}-р шүд`}
            aria-pressed={props.selected === t}
            onClick={() => props.onPick?.(t)}
            className={`h-9 w-7 rounded-b-xl rounded-t-md text-[10px] font-medium transition sm:w-8 ${look}`}
          >
            {t}
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="flex flex-col gap-2 overflow-x-auto py-1" data-testid="tooth-chart">
      {row(UPPER)}
      {row(LOWER)}
      <p className="text-center text-xs text-white/75">{props.legend ?? 'Шар: төлөвлөсөн · Ногоон: хийсэн'}</p>
    </div>
  );
}
