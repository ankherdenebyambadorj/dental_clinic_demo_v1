import { Field } from '../shell/ui';

/** A labelled multi-line text box for website content. */
export function TextArea(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  maxLength: number;
  hint?: string;
}) {
  return (
    <Field label={props.label} hint={props.hint}>
      <textarea
        className="field min-h-0"
        rows={props.rows ?? 3}
        maxLength={props.maxLength}
        value={props.value}
        aria-label={props.label}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </Field>
  );
}

/** English fields are optional: the website shows the Mongolian text when one is empty. */
export const EN_HINT = 'Заавал биш. Хоосон бол англи хувилбарт монгол текст харагдана.';
