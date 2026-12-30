import { useEffect, useRef, useState } from 'react';
import { PROFILE_IDS, PROFILES, type ProfileId } from '../engine';
import { useStore } from '../store/store';
import { Icon } from './Icon';
import css from './ProfileDial.module.css';

const STEP = 82 / (PROFILE_IDS.length - 1);

/** A sundial. The names lie along shadow lines from the orb; the chosen one is the shadow itself. */
export function ProfileDial() {
  const { profile, panel, set } = useStore();
  const open = panel === 'profiles';
  const [focus, setFocus] = useState<ProfileId>(profile);
  const orb = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null);
  const was = useRef(false);

  useEffect(() => {
    if (open) { setFocus(profile); menu.current?.querySelector<HTMLElement>('[aria-checked=true]')?.focus(); }
    else if (was.current) orb.current?.focus({ preventScroll: true });
    was.current = open;
  }, [open]); // eslint-disable-line

  const close = () => set({ panel: 'none' });
  const pick = (p: ProfileId) => { navigator.vibrate?.(8); set({ profile: p, panel: 'none' }); };
  const keys = (e: React.KeyboardEvent) => {
    const i = PROFILE_IDS.indexOf(focus), n = PROFILE_IDS.length;
    const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Tab') close();
    if (to === undefined) return;
    e.preventDefault();
    const p = PROFILE_IDS[(to + n) % n]!;
    setFocus(p);
    menu.current?.querySelector<HTMLElement>(`[data-p=${p}]`)?.focus();
  };
  const angle = 5 + PROFILE_IDS.indexOf(focus) * STEP;
  return (
    <div className={css.dial} data-open={open || undefined} data-solid>
      <div className={css.shade} onClick={close} />
      <div ref={menu} role="menu" aria-label="Who is asking?" className={css.menu} onKeyDown={keys} inert={!open} style={{ '--angle': `${angle}deg` } as React.CSSProperties}>
        <span className={css.shadow} aria-hidden="true" />
        {PROFILE_IDS.map((p, i) => (
          <button key={p} data-p={p} role="menuitemradio" aria-checked={p === profile} tabIndex={p === focus ? 0 : -1} className={css.ray} data-focus={p === focus || undefined}
            style={{ '--a': `${5 + i * STEP}deg`, '--i': i } as React.CSSProperties} onClick={() => pick(p)} onPointerEnter={() => setFocus(p)} onFocus={() => setFocus(p)}>
            <span>{PROFILES[p].name}</span>
          </button>
        ))}
        <p className={css.question} key={focus}>{PROFILES[focus].question}</p>
      </div>
      <button ref={orb} className={css.orb} aria-haspopup="menu" aria-expanded={open} aria-label={`Profile: ${PROFILES[profile].name}. Change who is asking`} onClick={() => set({ panel: open ? 'none' : 'profiles' })}>
        <Icon name={open ? 'close' : profile} size={24} />
      </button>
    </div>
  );
}
