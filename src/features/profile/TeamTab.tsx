import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { date } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { ROLE_LABELS, type Role } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Avatar, Button, Card, Dialog, Empty, ErrorText, Field, Select, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { MyProfile } from './MyProfile';
import { PhotoButton } from './PhotoButton';

type Member = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  branchId: string | null;
  phone: string | null;
  active: boolean;
  deactivatedAt: string | null;
};
type Invite = { id: string; email: string; role: Role; fullName: string | null };

const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as Role[]).map((r) => ({ value: r, label: ROLE_LABELS[r] }));

/** "Эмч нар": the admin edits anyone and sends invites; others see the team and edit only themselves. */
export function TeamTab() {
  const { me, staff } = useStaff();
  if (me.role !== 'admin') {
    return (
      <>
        <MyProfile />
        <Card title="Манай баг" testId="team-directory">
          <ul className="grid gap-2 sm:grid-cols-2">
            {staff.map((s) => (
              <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-white/40 p-3">
                <Avatar url={s.photoUrl} name={s.fullName} />
                <span>
                  {s.fullName} · {ROLE_LABELS[s.role]}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </>
    );
  }
  return <AdminTeam />;
}

function AdminTeam() {
  const { token, staff, branches, reloadLists, me } = useStaff();
  const toast = useToast();
  const [leaving, setLeaving] = useState<Member | null>(null);
  const team = useApi<{ staff: Member[]; invites: Invite[] }>('/team', token);
  const [editing, setEditing] = useState<Member | null>(null);
  const [inviting, setInviting] = useState(false);
  const photoOf = (id: string) => staff.find((s) => s.id === id)?.photoUrl ?? null;
  const refresh = () => (team.reload(), reloadLists());

  const revoke = async (id: string) => {
    try {
      await api(`/team/invites/${id}/revoke`, { token, method: 'POST' });
      toast('Урилгыг цуцаллаа');
      team.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <>
      <Card
        title="Ажилчид"
        testId="team-card"
        actions={
          <Button size="sm" onClick={() => setInviting(true)}>
            + Урих
          </Button>
        }
      >
        <ErrorText>{team.error}</ErrorText>
        <ul className="flex flex-col gap-2">
          {team.data?.staff.map((m) => (
            <li
              key={m.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/40 p-3"
              data-testid="team-row"
            >
              <Avatar url={photoOf(m.id)} name={m.fullName || m.email} />
              <span className="flex-1">
                {m.fullName || m.email} · {ROLE_LABELS[m.role]}
                {!m.active && (m.deactivatedAt ? ` · Ажлаас гарсан ${date(m.deactivatedAt)}` : ' · Идэвхгүй')}
              </span>
              <PhotoButton path={`/team/staff/${m.id}/photo`} token={token} label="Зураг" onDone={refresh} />
              <Button size="sm" variant="ghost" onClick={() => setEditing(m)}>
                Засах
              </Button>
              {m.active && m.id !== me.id && (
                <Button size="sm" variant="danger" onClick={() => setLeaving(m)}>
                  Ажлаас гарсан
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Хүлээгдэж буй урилга" testId="invites-card">
        {team.data?.invites.length === 0 && <Empty>Урилга алга.</Empty>}
        <ul className="flex flex-col gap-2">
          {team.data?.invites.map((i) => (
            <li key={i.id} className="flex items-center gap-3 rounded-2xl bg-white/40 p-3">
              <span className="flex-1">
                {i.email} · {ROLE_LABELS[i.role]}
              </span>
              <Button size="sm" variant="ghost" onClick={() => void revoke(i.id)}>
                Цуцлах
              </Button>
            </li>
          ))}
        </ul>
      </Card>
      {editing && (
        <EditMember member={editing} branches={branches} onClose={() => setEditing(null)} onSaved={refresh} />
      )}
      {leaving && <DeactivateDialog member={leaving} onClose={() => setLeaving(null)} onSaved={refresh} />}
      {inviting && <InviteDialog onClose={() => setInviting(false)} onSaved={refresh} />}
    </>
  );
}

function EditMember(props: {
  member: Member;
  branches: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { token, me } = useStaff();
  const toast = useToast();
  const [d, setD] = useState({ ...props.member, phone: props.member.phone ?? '' });
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    try {
      await api(`/team/staff/${d.id}`, {
        token,
        method: 'PATCH',
        body: { fullName: d.fullName, phone: d.phone || null, role: d.role, branchId: d.branchId, active: d.active },
      });
      toast('Хадгаллаа');
      props.onSaved();
      props.onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const self = d.id === me.id;
  return (
    <Dialog title={d.fullName || d.email} onClose={props.onClose}>
      <div className="flex flex-col gap-3">
        <Field label="Нэр">
          <TextInput value={d.fullName} onChange={(fullName) => setD({ ...d, fullName })} ariaLabel="Нэр" />
        </Field>
        <Field label="Утас">
          <TextInput
            value={d.phone}
            onChange={(v) => setD({ ...d, phone: v.replace(/\D/g, '') })}
            maxLength={8}
            inputMode="numeric"
            ariaLabel="Утас"
          />
        </Field>
        {!self && (
          <Field label="Үүрэг">
            <Select
              value={d.role}
              onChange={(v) => setD({ ...d, role: v as Role })}
              options={ROLE_OPTIONS}
              ariaLabel="Үүрэг"
            />
          </Field>
        )}
        <Field label="Салбар">
          <Select
            value={d.branchId ?? ''}
            onChange={(v) => setD({ ...d, branchId: v || null })}
            options={[
              { value: '', label: 'Бүх салбар' },
              ...props.branches.map((b) => ({ value: b.id, label: b.name })),
            ]}
            ariaLabel="Салбар"
          />
        </Field>
        {!self && <Switch label="Идэвхтэй" checked={d.active} onChange={(active) => setD({ ...d, active })} />}
        <ErrorText>{error}</ErrorText>
        <Button onClick={() => void save()}>Хадгалах</Button>
      </div>
    </Dialog>
  );
}

function InviteDialog(props: { onClose: () => void; onSaved: () => void }) {
  const { token } = useStaff();
  const toast = useToast();
  const [d, setD] = useState({ email: '', fullName: '', role: 'doctor' as Role });
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    try {
      await api('/team/invites', { token, body: d });
      toast('Урилга бүртгэлээ. Тухайн хүн Google-ээр нэвтэрнэ.');
      props.onSaved();
      props.onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Dialog title="Ажилтан урих" onClose={props.onClose}>
      <div className="flex flex-col gap-3">
        <Field label="Google и-мэйл">
          <TextInput
            value={d.email}
            onChange={(email) => setD({ ...d, email })}
            type="email"
            ariaLabel="Google и-мэйл"
          />
        </Field>
        <Field label="Нэр">
          <TextInput value={d.fullName} onChange={(fullName) => setD({ ...d, fullName })} ariaLabel="Урих хүний нэр" />
        </Field>
        <Field label="Үүрэг">
          <Select
            value={d.role}
            onChange={(v) => setD({ ...d, role: v as Role })}
            options={ROLE_OPTIONS}
            ariaLabel="Урих үүрэг"
          />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button onClick={() => void save()}>Урих</Button>
      </div>
    </Dialog>
  );
}

/** One click ends access at once; visits, payments and files stay in history. */
function DeactivateDialog(props: { member: Member; onClose: () => void; onSaved: () => void }) {
  const { token } = useStaff();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ futureAppointments: number; sessionsRevoked: boolean }>(
        `/team/staff/${props.member.id}/deactivate`,
        {
          token,
          method: 'POST',
        },
      );
      const moved =
        res.futureAppointments > 0 ? ` Ирэх ${res.futureAppointments} захиалгыг өөр эмч рүү шилжүүлнэ үү.` : '';
      // The server already refuses them; a failed provider logout only means old tabs stay open until refresh.
      const sessions = res.sessionsRevoked ? '' : ' Нээлттэй цонхыг гаргаж чадсангүй, систем түүнийг хүлээж авахгүй.';
      toast(`Эрхийг хаалаа.${moved}${sessions}`);
      props.onSaved();
      props.onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title="Ажлаас гарсан" onClose={props.onClose}>
      <div className="flex flex-col gap-3">
        <p>
          {props.member.fullName || props.member.email}-ийн нэвтрэх эрх шууд хаагдаж, бүх төхөөрөмжөөс гаргана. Үзлэг,
          төлбөр, файлын түүх хадгалагдана.
        </p>
        <ErrorText>{error}</ErrorText>
        <Button variant="danger" disabled={busy} onClick={() => void confirm()}>
          Эрхийг хаах
        </Button>
      </div>
    </Dialog>
  );
}
