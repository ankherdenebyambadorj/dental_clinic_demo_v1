import { useRef } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useToast } from '../shell/toast';
import { Button } from '../shell/ui';

/** Picks one PNG/JPG/WebP image (≤ 1MB, checked by the server) and posts it as "file". */
export function PhotoButton(props: { path: string; token: string; label?: string; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const upload = async (file: File | undefined) => {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      await api(props.path, { token: props.token, formData: form });
      toast('Зураг солигдлоо');
      props.onDone();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      if (input.current) input.current.value = '';
    }
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-label="Зураг сонгох"
        onChange={(e) => void upload(e.target.files?.[0])}
      />
      <Button size="sm" variant="ghost" onClick={() => input.current?.click()}>
        {props.label ?? 'Зураг солих'}
      </Button>
    </>
  );
}
