import { useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { date } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useToast } from '../shell/toast';
import { Button, Card, Dialog, Empty, ErrorText, Field, Switch, TextInput } from '../shell/ui';
import { useStaff } from '../staff/context';
import { EN_HINT, TextArea } from './fields';

type Post = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  titleEn: string;
  excerptEn: string;
  bodyEn: string;
  publishedAt: string | null;
};
type Draft = Omit<Post, 'id' | 'publishedAt'> & { publish: boolean };

const EMPTY: Draft = {
  slug: '',
  title: '',
  excerpt: '',
  body: '',
  titleEn: '',
  excerptEn: '',
  bodyEn: '',
  publish: false,
};

/** "Блог": articles on the website, each with its own page (/blog/<хаяг>) and search-engine tags. */
export function PostsCard() {
  const { token } = useStaff();
  const toast = useToast();
  const list = useApi<{ posts: Post[] }>('/admin/posts', token);
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = (id: string | null, draft: Draft) => {
    setError(null);
    setEditing({ id, draft });
  };
  const save = async () => {
    if (!editing) return;
    setError(null);
    try {
      const path = editing.id ? `/admin/posts/${editing.id}` : '/admin/posts';
      await api(path, { token, method: editing.id ? 'PATCH' : 'POST', body: editing.draft });
      toast(editing.draft.publish ? 'Хадгалж, нийтэллээ' : 'Ноорог хадгаллаа');
      setEditing(null);
      list.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const set = (patch: Partial<Draft>) => editing && setEditing({ ...editing, draft: { ...editing.draft, ...patch } });

  return (
    <Card
      title="Блог"
      testId="posts-card"
      actions={
        <Button size="sm" onClick={() => open(null, EMPTY)}>
          Нийтлэл бичих
        </Button>
      }
    >
      <ErrorText>{list.error}</ErrorText>
      {list.data?.posts.length === 0 && <Empty>Нийтлэл алга.</Empty>}
      <ul className="flex flex-col gap-2">
        {list.data?.posts.map((p) => (
          <li key={p.id} className="rounded-2xl bg-white/40 p-3 text-sm" data-testid="post-row">
            <div className="flex flex-wrap items-center gap-2">
              <b className="flex-1">{p.title}</b>
              <span className="muted text-xs">{p.publishedAt ? `Нийтэлсэн · ${date(p.publishedAt)}` : 'Ноорог'}</span>
              {p.publishedAt && (
                <a className="btn2 btn-sm" href={`/blog/${p.slug}`} target="_blank" rel="noreferrer">
                  Харах
                </a>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  open(p.id, {
                    slug: p.slug,
                    title: p.title,
                    excerpt: p.excerpt,
                    body: p.body,
                    titleEn: p.titleEn,
                    excerptEn: p.excerptEn,
                    bodyEn: p.bodyEn,
                    publish: p.publishedAt !== null,
                  })
                }
              >
                Засах
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {editing && (
        <Dialog title={editing.id ? 'Нийтлэл засах' : 'Нийтлэл бичих'} onClose={() => setEditing(null)} wide>
          <div className="flex flex-col gap-3">
            <Field label="Гарчиг">
              <TextInput
                value={editing.draft.title}
                onChange={(v) => set({ title: v })}
                maxLength={160}
                ariaLabel="Нийтлэлийн гарчиг"
              />
            </Field>
            <Field label="Хаяг (slug)" hint="Латин жижиг үсэг, тоо, зураас. Жишээ: shud-ugaah-zov">
              <TextInput
                value={editing.draft.slug}
                onChange={(v) => set({ slug: v.trim().toLowerCase() })}
                maxLength={80}
                placeholder="shud-ugaah-zov"
                ariaLabel="Нийтлэлийн хаяг"
              />
            </Field>
            <TextArea
              label="Товч агуулга"
              hint="Жагсаалт болон хайлтын системд (Google) харагдана."
              value={editing.draft.excerpt}
              onChange={(v) => set({ excerpt: v })}
              rows={2}
              maxLength={300}
            />
            <TextArea
              label="Нийтлэл"
              hint="Догол мөрийг хоосон мөрөөр тусгаарлана."
              value={editing.draft.body}
              onChange={(v) => set({ body: v })}
              rows={10}
              maxLength={20000}
            />
            <Field label="Гарчиг англиар" hint={EN_HINT}>
              <TextInput
                value={editing.draft.titleEn}
                onChange={(v) => set({ titleEn: v })}
                maxLength={160}
                ariaLabel="Гарчиг англиар"
              />
            </Field>
            <TextArea
              label="Товч агуулга англиар"
              value={editing.draft.excerptEn}
              onChange={(v) => set({ excerptEn: v })}
              rows={2}
              maxLength={300}
            />
            <TextArea
              label="Нийтлэл англиар"
              value={editing.draft.bodyEn}
              onChange={(v) => set({ bodyEn: v })}
              rows={6}
              maxLength={20000}
            />
            <Switch label="Вэбсайтад нийтлэх" checked={editing.draft.publish} onChange={(v) => set({ publish: v })} />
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
