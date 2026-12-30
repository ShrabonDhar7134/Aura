import { useId } from 'react';
import css from './Segmented.module.css';

/** One choice from a few, built on real radio buttons. */
export function Segmented<T extends string | number>({ label, value, options, onChange, hint }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; hint?: string }) {
  const id = useId();
  return (
    <fieldset className={css.set}>
      <legend>{label}{hint && <small>{hint}</small>}</legend>
      <div>
        {options.map(([v, name]) => (
          <label key={v}><input type="radio" name={id} checked={v === value} onChange={() => onChange(v)} /><span>{name}</span></label>
        ))}
      </div>
    </fieldset>
  );
}
