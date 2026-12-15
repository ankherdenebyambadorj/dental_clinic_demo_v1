import { Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import { Button, Card, ErrorText, Switch } from '../mobile/ui';
import { usePatient } from './context';
import { formatDate } from './format';

type Pending = { id: string; finishedAt: string; doctorName: string; serviceName: string };
type Sent = { googleReviewUrl: string | null };

/**
 * "Үзлэгээ үнэлнэ үү": after a finished visit (last 30 days), 1-5 stars and a comment.
 * A high rating also shows the clinic's Google review link from settings.
 */
export function RatingCard() {
  const { read, change, canChange } = usePatient();
  const [visit, setVisit] = useState<Pending | null>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [publish, setPublish] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!canChange) return;
    let alive = true;
    read<{ visit: Pending | null }>('/me/ratings/pending')
      .then((r) => alive && setVisit(r.visit))
      // The card is optional: if it cannot load, the home screen simply goes without it.
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [read, canChange]);

  if (sent) {
    return (
      <Card testId="rating-card">
        <h3 className="font-extrabold">Үнэлгээ өгсөнд баярлалаа!</h3>
        {sent.googleReviewUrl && (
          <>
            <p className="mt-1 text-sm">Таны сэтгэгдэл бусдад тустай. Google дээр ч бичиж үлдээх үү?</p>
            <a href={sent.googleReviewUrl} target="_blank" rel="noopener noreferrer" className="btn btn-lg mt-3 w-full">
              Google дээр сэтгэгдэл үлдээх
            </a>
          </>
        )}
      </Card>
    );
  }
  if (!visit) return null;

  const send = async () => {
    setError(null);
    try {
      setSent(await change<Sent>(`/me/visits/${visit.id}/rating`, { stars, comment, publish }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Илгээж чадсангүй. Дахин оролдоно уу.');
    }
  };
  return (
    <Card testId="rating-card">
      <h3 className="font-extrabold">Үзлэгээ үнэлнэ үү</h3>
      <p className="text-sm text-ink-2">
        {formatDate(visit.finishedAt)} · {visit.serviceName} · {visit.doctorName}
      </p>
      <div className="my-3 flex justify-center gap-2" role="group" aria-label="Үнэлгээ">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${n} од`}
            aria-pressed={stars === n}
            onClick={() => setStars(n)}
            className="rounded-full p-1"
          >
            <Star aria-hidden className={`h-9 w-9 ${n <= stars ? 'fill-amber-400 text-amber-500' : 'text-ink-3'}`} />
          </button>
        ))}
      </div>
      <textarea
        rows={3}
        maxLength={1000}
        aria-label="Сэтгэгдэл"
        placeholder="Сэтгэгдэл (заавал биш)"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        className="w-full rounded-2xl border border-white/80 bg-white/50 px-3 py-2 text-ink placeholder-ink-3 outline-none focus:border-white"
      />
      <div className="my-2">
        <Switch label="Нэргүйгээр вэбсайтад нийтлэхийг зөвшөөрнө" checked={publish} onChange={setPublish} />
      </div>
      <ErrorText text={error} />
      <Button className="w-full" disabled={!canChange || stars === 0} onClick={() => void send()}>
        Илгээх
      </Button>
    </Card>
  );
}
