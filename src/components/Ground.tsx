import type { ReactNode } from 'react';
import { Edge } from '../screens/Now';
import css from './Ground.module.css';

/** Every screen is the same section drawing: sky above, solid layers below. */
export function Sky({ children, tall }: { children: ReactNode; tall?: boolean }) {
  return <section className={css.sky} data-tall={tall || undefined}>{children}</section>;
}
export function Layer({ n = 0, id, label, children, wide }: { n?: number; id?: string; label?: string; children: ReactNode; wide?: boolean }) {
  return (
    <section className={css.layer} data-solid id={id} tabIndex={id ? -1 : undefined} aria-label={label} style={{ '--bg': `var(--s${n % 6})`, zIndex: n + 2 } as React.CSSProperties}>
      <Edge seed={n * 13 + 5} />
      <div className={wide ? undefined : css.inner}>{children}</div>
    </section>
  );
}
