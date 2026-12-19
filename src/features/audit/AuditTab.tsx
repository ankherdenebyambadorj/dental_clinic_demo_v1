import { useState } from 'react';
import { dateTime } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { Card, Chip, Empty, ErrorText, Select } from '../shell/ui';
import { useStaff } from '../staff/context';
import { ENTITY } from './labels';

type Entry = {
  id: number;
  action: string;
  /** Mongolian label from the server, e.g. «Тайлан татсан». */
  label: string;
  entity: string;
  entityId: string | null;
  actorKind: string;
  /** Never blank: the staff name, role and e-mail, «Өвчтөн: …», «Систем» or «Вэбсайт (нэвтрээгүй)». */
  actorName: string;
  createdAt: string;
  important: boolean;
};

/** Admin audit list. Money back, voids, file access and permission changes are highlighted. */
export function AuditTab() {
  const { token } = useStaff();
  const [onlyImportant, setOnlyImportant] = useState(false);
  const [filter, setFilter] = useState({ actorId: '', action: '', from: '', to: '' });
  const actors = useApi<{ actors: { id: string; name: string }[] }>('/audit/actors', token);
  const query = new URLSearchParams({ limit: '200' });
  if (onlyImportant) query.set('important', '1');
  for (const [k, v] of Object.entries(filter)) if (v) query.set(k, v);
  const list = useApi<{ entries: Entry[] }>(`/audit?${query.toString()}`, token);
  const set = (k: keyof typeof filter) => (v: string) => setFilter((f) => ({ ...f, [k]: v }));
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
      <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" data-testid="audit-filters">
        <Select
          ariaLabel="Хэн"
          value={filter.actorId}
          onChange={set('actorId')}
          options={[
            { value: '', label: 'Бүх ажилтан' },
            ...(Array.isArray(actors.data?.actors) ? actors.data.actors : []).map((a) => ({
              value: a.id,
              label: a.name,
            })),
          ]}
        />
        <Select
          ariaLabel="Үйлдэл"
          value={filter.action}
          onChange={set('action')}
          options={[
            { value: '', label: 'Бүх үйлдэл' },
            ...Object.entries(ENTITY)
              .filter(([value]) => value !== 'material' && value !== 'stock')
              .sort((a, b) => a[1].localeCompare(b[1]))
              .map(([value, label]) => ({ value: `${value}.`, label })),
          ]}
        />
        <label className="flex items-center gap-2 text-sm">
          <span className="muted">Эхлэх</span>
          <input
            className="field flex-1"
            type="date"
            aria-label="Эхлэх өдөр"
            value={filter.from}
            onChange={(e) => set('from')(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <span className="muted">Дуусах</span>
          <input
            className="field flex-1"
            type="date"
            aria-label="Дуусах өдөр"
            value={filter.to}
            onChange={(e) => set('to')(e.target.value)}
          />
        </label>
      </div>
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
              <span className={e.important ? 'font-extrabold' : 'font-bold'}>{e.label}</span>
              <span className="muted block text-xs" data-testid="audit-who">
                {e.actorName} · {dateTime(e.createdAt)}
              </span>
            </span>
            {e.important && <span className="pill pill-warn">Чухал</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
