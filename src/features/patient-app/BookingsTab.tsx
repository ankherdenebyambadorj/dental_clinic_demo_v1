import { CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { AppointmentCard } from './AppointmentCard';
import { usePatient } from './context';
import { isUpcoming } from './HomeTab';
import { NewBooking } from './NewBooking';
import { Button, Empty, Segments } from '../mobile/ui';

export function BookingsTab({ startNew, onNewDone }: { startNew: boolean; onNewDone: () => void }) {
  const { data, canChange } = usePatient();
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
  const upcoming = data.appointments.filter((a) => isUpcoming(a, now));
  const past = data.appointments.filter((a) => !isUpcoming(a, now)).reverse();
  const list = segment === 'upcoming' ? upcoming : past;

  return (
    <div className="flex flex-col gap-4">
      <Button disabled={!canChange} onClick={() => setCreating(true)}>
        <CalendarPlus aria-hidden className="h-4 w-4" />
        Шинэ цаг захиалах
      </Button>
      <Segments
        value={segment}
        onChange={setSegment}
        options={[
          { value: 'upcoming', label: 'Удахгүй' },
          { value: 'past', label: 'Өнгөрсөн' },
        ]}
      />
      {list.length === 0 && <Empty text={segment === 'upcoming' ? 'Удахгүй болох цаг алга.' : 'Өнгөрсөн цаг алга.'} />}
      {list.map((a) => (
        <AppointmentCard key={a.id} appointment={a} showActions={segment === 'upcoming'} />
      ))}
    </div>
  );
}
