import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, Empty, ErrorText, Field, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { EN_HINT, TextArea } from './fields';

type Faq = {
  id: string;
  question: string;
  answer: string;
  questionEn: string;
  answerEn: string;
  sortOrder: number;
  active: boolean;
};
type Draft = Omit<Faq, 'id' | 'active'>;

const EMPTY: Draft = { question: '', answer: '', questionEn: '', answerEn: '', sortOrder: 0 };

/** "Түгээмэл асуулт": the questions and answers on the website's /faq page. */
export function FaqCard() {
  const { token } = useStaff();
  const toast = useToast();
  const list = useApi<{ faqs: Faq[] }>('/admin/faqs', token);
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!editing) return;
    setError(null);
    try {
      const path = editing.id ? `/admin/faqs/${editing.id}` : '/admin/faqs';
      await api(path, { token, method: editing.id ? 'PATCH' : 'POST', body: editing.draft });
      toast('Хадгаллаа');
      setEditing(null);
      list.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const setActive = async (faq: Faq, active: boolean) => {
    try {
      await api(`/admin/faqs/${faq.id}`, { token, method: 'PATCH', body: { active } });
      list.reload();
    } catch (err) {
      toast(errorMessage(err));
    }
  };
  const set = (patch: Partial<Draft>) => editing && setEditing({ ...editing, draft: { ...editing.draft, ...patch } });

  return (
    <Card
      title="Түгээмэл асуулт"
      testId="faq-card"
      actions={
        <Button
          size="sm"
          onClick={() => {
            setError(null);
            setEditing({ id: null, draft: EMPTY });
          }}
        >
          Асуулт нэмэх
        </Button>
      }
    >
      <ErrorText>{list.error}</ErrorText>
      {list.data?.faqs.length === 0 && <Empty>Асуулт алга. Жишээ нь: "Өвдөх үү?", "Хэдэн удаа ирэх вэ?"</Empty>}
      <ul className="flex flex-col gap-2">
        {list.data?.faqs.map((f) => (
          <li key={f.id} className="rounded-2xl bg-white/40 p-3 text-sm" data-testid="faq-row">
            <div className="flex flex-wrap items-center gap-2">
              <b className={`flex-1 ${f.active ? '' : 'muted line-through'}`}>{f.question}</b>
              <Switch label="Харуулах" checked={f.active} onChange={(v) => void setActive(f, v)} />
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setError(null);
                  const { question, answer, questionEn, answerEn, sortOrder } = f;
                  setEditing({ id: f.id, draft: { question, answer, questionEn, answerEn, sortOrder } });
                }}
              >
                Засах
              </Button>
            </div>
            <p className="muted mt-1 line-clamp-2">{f.answer}</p>
          </li>
        ))}
      </ul>
      {editing && (
        <Dialog title={editing.id ? 'Асуулт засах' : 'Асуулт нэмэх'} onClose={() => setEditing(null)} wide>
          <div className="flex flex-col gap-3">
            <Field label="Асуулт">
              <TextInput
                value={editing.draft.question}
                onChange={(v) => set({ question: v })}
                maxLength={300}
                ariaLabel="Асуулт"
              />
            </Field>
            <TextArea
              label="Хариулт"
              value={editing.draft.answer}
              onChange={(v) => set({ answer: v })}
              maxLength={2000}
            />
            <Field label="Асуулт англиар" hint={EN_HINT}>
              <TextInput
                value={editing.draft.questionEn}
                onChange={(v) => set({ questionEn: v })}
                maxLength={300}
                ariaLabel="Асуулт англиар"
              />
            </Field>
            <TextArea
              label="Хариулт англиар"
              value={editing.draft.answerEn}
              onChange={(v) => set({ answerEn: v })}
              maxLength={2000}
            />
            <Field label="Дараалал (бага нь эхэнд)">
              <TextInput
                value={String(editing.draft.sortOrder)}
                onChange={(v) => set({ sortOrder: Number(v.replace(/\D/g, '') || 0) })}
                inputMode="numeric"
                ariaLabel="Дараалал"
              />
            </Field>
            <ErrorText>{error}</ErrorText>
            <div className="flex gap-2">
              <Button onClick={() => void save()}>Хадгалах</Button>
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Болих
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
