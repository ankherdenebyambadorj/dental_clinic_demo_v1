import { useState } from 'react';
import { Icon } from '../site/Icons';
import { AppointmentCard } from './AppointmentCard';
import { CallReceptionButton } from './CallReception';
import { usePatient } from './context';
import { formatDate } from './format';
import { isUpcoming, RuleNotice, RulesButton } from './HomeTab';
import { NewBooking } from './NewBooking';
import { RatingCard } from './RatingCard';
import { Button, Card, Empty, Segments } from './ui';

/** Design page 14 (28, 43): "Миний цагууд" with Удахгүй / Өнгөрсөн and the recent visits. */
export function BookingsTab({ startNew, onNewDone }: { startNew: boolean; onNewDone: () => void }) {
  const { data, canChange, clinic } = usePatient();
  const [segment, setSegment] = useState<'upcoming' | 'past'>('upcoming');
  const [creating, setCreating] = useState(startNew);

  if (creating && canChange) {
    return (
      <NewBooking
        onDone={() => {
          setCreating(false);
          onNewDone();
        }}
      />
    );
  }

  const now = new Date();
  const upcoming = data.appointments
    .filter((a) => isUpcoming(a, now))
    .sort((x, y) => x.startsAt.localeCompare(y.startsAt));
  const past = data.appointments.filter((a) => !isUpcoming(a, now)).reverse();
  const list = segment === 'upcoming' ? upcoming : past;
  const recent = past.filter((a) => a.status === 'done').slice(0, 3);

  return (
    <>
      <div className="s-between" style={{ alignItems: 'center' }}>
        <h1 className="s-h2" style={{ margin: 0 }}>
          Миний цагууд
        </h1>
        <Button disabled={!canChange} onClick={() => setCreating(true)}>
          <Icon name="plus" size={18} />
          Шинэ цаг захиалах
        </Button>
      </div>
      <div>
        <Segments
          value={segment}
          onChange={setSegment}
          options={[
            { value: 'upcoming', label: `Удахгүй (${upcoming.length})` },
            { value: 'past', label: `Өнгөрсөн (${past.length})` },
          ]}
        />
      </div>
      {list.length === 0 && <Empty text={segment === 'upcoming' ? 'Удахгүй болох цаг алга.' : 'Өнгөрсөн цаг алга.'} />}
      {list.map((a, i) => (
        <AppointmentCard
          key={a.id}
          appointment={a}
          showActions={segment === 'upcoming'}
          first={segment === 'upcoming' && i === 0}
        />
      ))}
      <RatingCard />
      <RuleNotice />
      {recent.length > 0 && (
        <Card testId="recent-visits">
          <h2 className="s-h3">Сүүлийн үзлэгүүд</h2>
          <ul className="s-rows" style={{ margin: '8px 0 0', padding: 0, listStyle: 'none' }}>
            {recent.map((a) => (
              <li key={a.id} style={{ alignItems: 'center' }}>
                <span>
                  <span className="s-b s-small" style={{ display: 'block' }}>
                    {a.serviceName}
                  </span>
                  <span className="s-tiny s-mu">
                    {formatDate(a.startsAt)} · {a.doctorName}
                  </span>
                </span>
                <button
                  type="button"
                  className="s-btn3 s-btn-sm"
                  disabled={!canChange}
                  onClick={() => setCreating(true)}
                >
                  Дахин захиалах
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="s-grid s-g2">
        <RulesButton />
        <CallReceptionButton clinic={clinic} />
      </div>
    </>
  );
}
