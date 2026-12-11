import { useState } from 'react';

/**
 * An editable copy of loaded data. When `source` changes (a reload), the copy is
 * reset during render, which React prefers over an effect.
 */
export function useDraft<S, D>(source: S | null | undefined, toDraft: (s: S) => D): [D | null, (d: D) => void] {
  const [state, setState] = useState<{ source: S | null | undefined; draft: D | null }>(() => ({
    source,
    draft: source ? toDraft(source) : null,
  }));
  let current = state;
  if (state.source !== source) {
    current = { source, draft: source ? toDraft(source) : null };
    setState(current);
  }
  return [current.draft, (draft: D) => setState({ source, draft })];
}
