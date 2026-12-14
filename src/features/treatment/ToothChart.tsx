const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

export type ToothMark = 'planned' | 'done';

/** FDI chart of permanent teeth. Marked teeth show plan steps; tapping picks a tooth. */
export function ToothChart(props: {
  marks: Partial<Record<number, ToothMark>>;
  selected?: number | null;
  onPick?: (tooth: number) => void;
  /** A short hint under the legend, e.g. how to add a record. */
  hint?: string;
}) {
  const row = (teeth: number[]) => (
    <div className="flex justify-center gap-1">
      {teeth.map((t) => {
        const mark = props.marks[t];
        const look =
          props.selected === t
            ? 'bg-ink text-white'
            : mark === 'done'
              ? 'bg-accent text-white'
              : mark === 'planned'
                ? 'bg-warn-bg text-warn-fg'
                : 'bg-white/45';
        return (
          <button
            key={t}
            type="button"
            disabled={!props.onPick}
            aria-label={`${t}-р шүд`}
            aria-pressed={props.selected === t}
            onClick={() => props.onPick?.(t)}
            className={`h-9 w-7 rounded-b-xl rounded-t-md text-[10px] font-bold transition sm:w-8 ${look}`}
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
      <div className="flex flex-wrap justify-center gap-3 text-xs text-ink-2" data-testid="tooth-legend">
        <span className="flex items-center gap-1">
          <span aria-hidden className="h-3 w-3 rounded bg-accent" />
          Эмчилсэн
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden className="h-3 w-3 rounded bg-warn-bg ring-1 ring-warn-fg/40" />
          Эмчлэх
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden className="h-3 w-3 rounded bg-white/60 ring-1 ring-white" />
          Тэмдэглэлгүй
        </span>
      </div>
      {props.hint && <p className="text-center text-xs text-ink-2">{props.hint}</p>}
    </div>
  );
}
