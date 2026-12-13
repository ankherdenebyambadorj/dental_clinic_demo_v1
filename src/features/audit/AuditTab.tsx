import { useState } from 'react';
import { dateTime } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { Card, Chip, Empty, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';
import { auditLabel } from './labels';

type Entry = {
  id: number;
  action: string;
  entity: string;
  entityId: string | null;
  actorKind: string;
  actorName: string | null;
  createdAt: string;
  important: boolean;
};

const ACTOR_KIND: Record<string, string> = { patient: 'Өвчтөн', system: 'Систем' };

/** Admin audit list. Money back, voids, file access and permission changes are highlighted. */
export function AuditTab() {
  const { token } = useStaff();
  const [onlyImportant, setOnlyImportant] = useState(false);
  const list = useApi<{ entries: Entry[] }>(`/audit?limit=200${onlyImportant ? '&important=1' : ''}`, token);
  const rows = list.data?.entries ?? [];
  return (
    <Card
      title="Аудит"
      testId="audit-card"
      actions={
        <>
          <Chip active={!onlyImportant} onClick={() => setOnlyImportant(false)}>
            Бүгд
          </Chip>
          <Chip active={onlyImportant} onClick={() => setOnlyImportant(true)}>
            Чухал
          </Chip>
        </>
      }
    >
      <ErrorText>{list.error}</ErrorText>
      {list.data && rows.length === 0 && <Empty>Бичлэг алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {rows.map((e) => (
          <li
            key={e.id}
            data-testid="audit-row"
            data-important={e.important ? '1' : undefined}
            className={`flex flex-wrap items-center gap-3 rounded-2xl p-3 ${
              e.important ? 'border-l-4 border-warn-strong bg-warn-bg/70' : 'bg-white/40'
            }`}
          >
            <span className="flex-1">
              <span className={e.important ? 'font-extrabold' : 'font-bold'}>{auditLabel(e.action)}</span>
              <span className="muted block text-xs">
                {e.actorName ?? ACTOR_KIND[e.actorKind] ?? 'Ажилтан'} · {dateTime(e.createdAt)}
              </span>
            </span>
            {e.important && <span className="pill pill-warn">Чухал</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
