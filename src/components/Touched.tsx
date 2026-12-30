import { useEffect, useRef, useState } from 'react';
import { factFor, FIND_IDS, FINDS } from '../data/finds';
import { moonName } from '../data/moon';
import { useStore } from '../store/store';
import css from './Touched.module.css';

/** What you just touched, said once, where you touched it. */
export function Touched() {
  const { touched, weather, hour, units, finds, set } = useStore();
  const [hold, setHold] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!touched || hold) return;
    const id = setTimeout(() => set({ touched: null }), touched.fresh ? 5600 : 4200);
    return () => clearTimeout(id);
  }, [touched, hold, set]);
  const f = touched && FINDS[touched.id];
  const w = typeof innerWidth === 'number' ? innerWidth : 400;
  const x = touched ? Math.min(w - 146, Math.max(146, touched.x)) : 0, below = !!touched && touched.y < 260;
  return (
    <div role="status" className={css.live} data-solid>
      {touched && f && (
        <div ref={box} key={touched.n} className={css.note} data-below={below || undefined} style={{ left: x, top: touched.y, '--nib': `${Math.min(120, Math.max(-120, touched.x - x))}px` } as React.CSSProperties} onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)}>
          <b>{f.name}</b>
          <p>{weather ? factFor(touched.id, weather, hour, units, moonName(weather.dayStart)) : 'No forecast is loaded, so there is nothing true to say about it yet.'}</p>
          {touched.fresh && <p className={css.fresh}>First find. {Object.keys(finds).length} of {FIND_IDS.length} in your field guide.</p>}
        </div>
      )}
    </div>
  );
}
