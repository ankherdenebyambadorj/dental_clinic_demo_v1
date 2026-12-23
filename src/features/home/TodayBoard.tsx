import { ReviewMark } from '../booking/ReviewMark';
import { useEffect, useMemo, useState } from 'react';
import { hourOf, isoDay, money, time } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { STATUS_LABELS, type DayAppointment, type Room } from '../../lib/types';
import { Button, Card, Empty, ErrorText } from '../shell/ui';
import { useStaff } from '../staff/context';
import { mainAction, runsTheDay } from './actions';
import { RightNowCard, SeenTodayCard } from './AdminToday';
import { roomBusy, roomTitle } from './roomName';
import { HourlyChart } from './HourlyChart';
import { lateness } from './lateness';
import { useNow } from '../../lib/useNow';
import { useAppointmentActions } from './useAppointmentActions';
import { StatusPill } from '../shell/StatusPill';

const roomState = (busy: boolean) => (busy ? 'Эмчилгээ явж байна' : 'Сул');

/** Today: the room tile and current visit, the list with one action per status, hourly load and room status. */
export function TodayBoard({ roomTab, refreshKey = 0 }: { roomTab: string | null; refreshKey?: number }) {
  const { token, me, rooms } = useStaff();
  const today = isoDay();
  const list = useApi<{ appointments: DayAppointment[] }>(`/appointments?date=${today}`, token);
  const { reload } = list;
  // Changes made elsewhere on the page (call reminders) refresh this list.
  useEffect(() => {
    if (refreshKey) reload();
  }, [refreshKey, reload]);
  const [hour, setHour] = useState<number | null>(null);
  const actions = useAppointmentActions(list.reload);
  const appts = useMemo(() => list.data?.appointments ?? [], [list.data]);
  const room = rooms.find((r) => r.id === roomTab) ?? null;
  const now = useNow();
  // The admin watches the day: no action buttons here, and the server refuses them too.
  const watch = !runsTheDay(me.role);
  const shown = appts.filter(
    (a) => (hour === null || hourOf(a.startsAt) === hour) && (roomTab !== 'waiting' || a.status === 'arrived'),
  );

  const listCard = (
    <Card
      title={roomTab === 'waiting' ? 'Хүлээлгийн өрөө' : 'Өнөөдрийн жагсаалт'}
      testId="today-list"
      actions={
        <>
          {watch && <span className="pill">Зөвхөн харах</span>}
          <Button size="sm" variant="ghost" onClick={list.reload}>
            Шинэчлэх
          </Button>
        </>
      }
    >
      <ErrorText>{list.error}</ErrorText>
      {!list.loading && shown.length === 0 && <Empty>Захиалга алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {shown.map((a) => {
          const action = mainAction(a.status, me.role);
          const wait = lateness(a, now);
          return (
            <li
              key={a.id}
              className={`flex flex-wrap items-center gap-3 rounded-2xl p-3 ${wait?.kind === 'late' ? 'bg-bad-bg text-bad-fg' : 'bg-tint'}`}
              data-testid="today-item"
              data-late={wait?.kind === 'late' || undefined}
            >
              <span className="w-12 font-extrabold tabular-nums">{time(a.startsAt)}</span>
              <span className="min-w-40 flex-1">
                <span className="block font-bold">
                  {a.patientName} {a.allergy && <span title={`Харшил: ${a.allergy}`}>⚠️</span>}{' '}
                  {a.needsReview && <ReviewMark />}
                </span>
                <span className={`block text-sm ${wait?.kind === 'late' ? '' : 'text-ink-2'}`}>
                  {a.serviceName} · {a.doctorName} · {a.roomName}
                </span>
                {wait && (
                  <span className="block text-sm font-extrabold" data-testid="wait-label">
                    {wait.kind === 'late' ? `${wait.minutes} мин хоцорч байна` : `${wait.minutes} мин хүлээж байна`}
                  </span>
                )}
              </span>
              {a.callResult && a.callResult !== 'cancel' && a.status !== 'cancelled' && (
                <span className="pill">{a.callResult === 'coming' ? 'Утсаар: ирнэ' : 'Утас аваагүй'}</span>
              )}
              <StatusPill status={a.status} />
              {!watch && (
                <Button
                  size="sm"
                  disabled={Boolean(action.disabledReason) || actions.busy}
                  title={action.disabledReason}
                  onClick={() => void actions.run(a)}
                >
                  {action.label}
                  {action.disabledReason && <span className="text-xs">({action.disabledReason})</span>}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );

  if (watch) {
    // Canva admin "Нүүр · Өнөөдөр": right now and the rooms, then the hourly load and who was seen.
    return (
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <RightNowCard appts={appts} />
          <RoomStatus rooms={rooms} appts={appts} />
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <HourlyChart appointments={appts} hour={hour} onHour={setHour} />
          </div>
          <SeenTodayCard appts={appts} />
        </div>
        {listCard}
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2">
        {room && <RoomPanel room={room} appts={appts} onChanged={list.reload} />}
        {listCard}
      </div>
      <div className="flex flex-col gap-4">
        <HourlyChart appointments={appts} hour={hour} onHour={setHour} />
      </div>
      {actions.dialog}
    </div>
  );
}

function RoomPanel({ room, appts, onChanged }: { room: Room; appts: DayAppointment[]; onChanged: () => void }) {
  const { me, go } = useStaff();
  const actions = useAppointmentActions(onChanged);
  const here = appts.filter((a) => a.roomId === room.id);
  const current =
    here.find((a) => a.status === 'in_treatment') ??
    here.find((a) => ['arrived', 'confirmed', 'requested'].includes(a.status));

  return (
    <Card
      title={`${room.name} өрөө`}
      testId="room-panel"
      actions={<span className="pill">{roomState(roomBusy(room, appts))}</span>}
    >
      {!current && <Empty>Энэ өрөөнд одоогоор үйлчлүүлэгч алга.</Empty>}
      {current && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Info label="Үйлчлүүлэгч" value={current.patientName} />
          <Info label="Үйлчилгээ" value={current.serviceName} />
          <Info label="Эмч" value={current.doctorName} />
          <Info label="Үнэ" value={money(current.price)} />
          <Info label="Харшил" value={current.allergy || 'Тэмдэглээгүй'} warn={Boolean(current.allergy)} />
          <p className="text-sm text-ink-2 sm:col-span-2">
            {time(current.startsAt)}–{time(current.endsAt)} · {STATUS_LABELS[current.status]}
          </p>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            {runsTheDay(me.role) && (
              <Button
                disabled={current.status !== 'in_treatment' || me.role !== 'reception'}
                title={
                  me.role !== 'reception'
                    ? 'Ресепшн дуусгана'
                    : current.status !== 'in_treatment'
                      ? 'Үзлэг эхлээгүй'
                      : undefined
                }
                onClick={() => void actions.run(current, 'finish')}
              >
                Үзлэг дуусгах
              </Button>
            )}
            <Button variant="ghost" onClick={() => go('patients', 'all', current.patientId)}>
              Өвчтөний карт
            </Button>
          </div>
        </div>
      )}
      {actions.dialog}
    </Card>
  );
}

function Info({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={`rounded-2xl p-3 ${warn ? 'bg-warn-bg text-warn-fg' : 'glass-item'}`}>
      <div className="text-xs text-ink-2">{label}</div>
      <div className="font-bold">{value}</div>
    </div>
  );
}

/** Admin only: each room by its doctor's name, and whether a treatment is running there right now. */
function RoomStatus({ rooms, appts }: { rooms: Room[]; appts: DayAppointment[] }) {
  const { staff } = useStaff();
  const visible = rooms.filter((r) => r.active);
  return (
    <Card title="Өрөөний төлөв" testId="room-status">
      <ul className="flex flex-col gap-2">
        {visible.map((r) => {
          const busy = roomBusy(r, appts);
          return (
            <li
              key={r.id}
              className="glass-item flex min-h-12 flex-wrap items-center justify-between gap-2 px-3.5 py-2"
              data-testid="room-status-item"
            >
              <span className="min-w-0 font-extrabold break-words">{roomTitle(r, staff)}</span>
              <span className={`pill shrink-0 whitespace-nowrap ${busy ? 'pill-warn' : 'pill-ok'}`}>
                {roomState(busy)}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
