import { useState } from 'react';
import { errorMessage } from '../../lib/api';
import { useDoctor } from './context';

/**
 * Under the visit note: put this service's template into the note, or keep the current note
 * as the doctor's own template for the service (the clinic's template stays for others).
 */
export function NoteTemplateButtons(props: {
  serviceId: string | null;
  template: string;
  note: string;
  onInsert: (text: string) => void;
  onTemplateSaved: (text: string) => void;
}) {
  const { change, canChange } = useDoctor();
  const [message, setMessage] = useState<string | null>(null);
  const { serviceId, template, note } = props;
  if (!serviceId) return null;

  const insert = () => props.onInsert(note.trim() ? `${note.trimEnd()}\n${template}` : template);
  const keep = async () => {
    setMessage(null);
    try {
      const r = await change<{ text: string }>(`/note-templates/${serviceId}`, { text: note }, 'PUT');
      props.onTemplateSaved(r.text);
      setMessage('Таны загвар хадгалагдлаа.');
    } catch (err) {
      setMessage(errorMessage(err));
    }
  };
  const chip = 'rounded-full bg-white/45 px-3 py-1 text-xs font-bold hover:bg-white/65 disabled:opacity-50';
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="note-template">
      {template && (
        <button type="button" className={chip} disabled={!canChange} onClick={insert}>
          Загвар оруулах
        </button>
      )}
      {note.trim() && (
        <button type="button" className={chip} disabled={!canChange} onClick={() => void keep()}>
          Миний загвар болгох
        </button>
      )}
      {message && (
        <span role="status" className="text-xs">
          {message}
        </span>
      )}
    </div>
  );
}
