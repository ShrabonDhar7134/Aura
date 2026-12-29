import { useEffect, useRef, type ReactNode } from 'react';
import css from './Sheet.module.css';
import { Icon } from './Icon';

/** A native modal dialog: focus trap, Escape and an inert page come from the browser. */
export function Sheet({ open, onClose, label, children, kind = 'sheet' }: { open: boolean; onClose: () => void; label: string; children: ReactNode; kind?: 'sheet' | 'full' | 'palette' }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`${css.dialog} ${css[kind]}`} aria-label={label} data-solid onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {open && <div className={css.body}>{children}{kind !== 'palette' && <button className={css.close} onClick={onClose} aria-label="Close"><Icon name="close" /></button>}</div>}
    </dialog>
  );
}
