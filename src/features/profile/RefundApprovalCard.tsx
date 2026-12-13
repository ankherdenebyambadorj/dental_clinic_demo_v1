import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { money } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDraft } from '../../lib/useDraft';
import { useToast } from '../shell/toast';
import { Button, Card, ErrorText, Field, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';

type RefundRule = { refundApprovalEnabled: boolean; refundApprovalThreshold: number };

/** Optional rule: a refund above the threshold waits for a second admin. Off by default. */
export function RefundApprovalCard() {
  const { token } = useStaff();
  const toast = useToast();
  const data = useApi<{ settings: RefundRule }>('/settings', token);
  const [draft, setDraft] = useDraft(data.data?.settings, (s) => ({
    enabled: s.refundApprovalEnabled,
    threshold: String(s.refundApprovalThreshold),
  }));
  const d = draft ?? { enabled: false, threshold: '0' };
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setError(null);
    try {
      await api('/settings', {
        token,
        method: 'PATCH',
        body: { refundApprovalEnabled: d.enabled, refundApprovalThreshold: Number(d.threshold || 0) },
      });
      toast('Хадгаллаа');
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Card title="Буцаалтын хоёр дахь батламж" testId="refund-approval-card">
      <ErrorText>{data.error}</ErrorText>
      <div className="flex flex-col gap-3">
        <Switch
          label="Их дүнтэй буцаалтыг өөр админ батална"
          checked={d.enabled}
          onChange={(enabled) => setDraft({ ...d, enabled })}
        />
        <Field
          label="Энэ дүнгээс их буцаалтад батламж хэрэгтэй (₮)"
          hint={`Одоо: ${money(Number(d.threshold || 0))}-аас их`}
        >
          <TextInput
            value={d.threshold}
            onChange={(v) => setDraft({ ...d, threshold: v.replace(/\D/g, '').slice(0, 9) })}
            inputMode="numeric"
            ariaLabel="Батламж шаардах дүн"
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
