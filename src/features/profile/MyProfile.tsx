import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { ROLE_LABELS } from '../../lib/types';
import { useToast } from '../shell/toast';
import { Avatar, Button, Card, ErrorText, Field, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { PhotoButton } from './PhotoButton';

/** Own photo, name and phone. Every role edits only their own here. */
export function MyProfile() {
  const { me, token, staff, refreshMe, reloadLists } = useStaff();
  const toast = useToast();
  const [fullName, setFullName] = useState(me.fullName);
  const [phone, setPhone] = useState(me.phone ?? '');
  const [error, setError] = useState<string | null>(null);
  const photo = staff.find((s) => s.id === me.id)?.photoUrl ?? null;

  const save = async () => {
    setError(null);
    try {
      await api('/me/profile', { token, method: 'PATCH', body: { fullName, phone: phone || null } });
      toast('Хадгаллаа');
      refreshMe();
      reloadLists();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Card title="Миний профайл" testId="my-profile">
      <div className="mb-4 flex items-center gap-4">
        <Avatar url={photo} name={me.fullName || me.email} size={72} />
        <div className="flex flex-col gap-2">
          <span className="text-sm">
            {me.email} · {ROLE_LABELS[me.role]}
          </span>
          <PhotoButton path="/me/photo" token={token} onDone={reloadLists} />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Нэр">
          <TextInput value={fullName} onChange={setFullName} ariaLabel="Нэр" />
        </Field>
        <Field label="Утас" hint="8 оронтой">
          <TextInput
            value={phone}
            onChange={(v) => setPhone(v.replace(/\D/g, ''))}
            maxLength={8}
            inputMode="numeric"
            ariaLabel="Утас"
          />
        </Field>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="mt-3">
        <Button onClick={() => void save()}>Хадгалах</Button>
      </div>
    </Card>
  );
}
