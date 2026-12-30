import { m } from 'motion/react';
import { useRef, useState } from 'react';
import { Headline } from '../components/Headline';
import { Icon } from '../components/Icon';
import { ALL_MODULES, MODULE_NAMES, PROFILES, reasonFor, type FactorId, type Size, type Slot } from '../engine';
import { useAdvice, useCalm } from '../store/hooks';
import { layoutFor, useStore } from '../store/store';
import css from './CoreEditor.module.css';

const NEXT: Record<Size, Size> = { s: 'm', m: 'l', l: 's' };
const NAME: Record<Size, string> = { s: 'thin', m: 'medium', l: 'thick' };

/** The homepage in miniature, and the tool that edits it. Drag a layer, or use its buttons. */
export function CoreEditor() {
  const store = useStore();
  const { profile, setLayout, weather, units, hour, live, now } = store;
  const advice = useAdvice();
  const calm = useCalm();
  const slots = layoutFor(store, profile);
  const list = useRef<HTMLOListElement>(null);
  const [held, setHeld] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const save = (s: Slot[], msg = '') => { setLayout(profile, s); if (msg) setSaid(msg); };
  const shift = (i: number, by: number) => {
    const s = [...slots], [x] = s.splice(i, 1);
    s.splice(i + by, 0, x!);
    save(s, `${MODULE_NAMES[x!.id]} is now number ${i + by + 1} of ${s.length}.`);
  };
  const drag = (e: React.PointerEvent) => {
    if (!held) return;
    const i = slots.findIndex((s) => s.id === held);
    const boxes = [...list.current!.children].map((c) => c.getBoundingClientRect());
    const up = boxes[i - 1], down = boxes[i + 1];
    if (up && e.clientY < up.top + up.height / 2) shift(i, -1);
    else if (down && e.clientY > down.top + down.height / 2) shift(i, 1);
  };
  const chips = advice && weather ? advice.because.map((id: FactorId) => reasonFor(id, weather, live ? now : hour, units).label) : [];
  const spare = ALL_MODULES.filter((id) => !slots.some((s) => s.id === id));
  return (
    <div className={css.editor}>
      <div className={css.core}>
        <div className={css.sky} aria-hidden="true">{advice && <Headline as="p" size="mid" lines={2} text={advice.text} />}<p>{chips.join('   ')}</p></div>
        <ol ref={list} aria-label={`Homepage layers for ${PROFILES[profile].name}, most important first`} onPointerMove={drag} onPointerUp={() => setHeld(null)} onPointerCancel={() => setHeld(null)}>
          {slots.map((s, i) => (
            <m.li key={s.id} layout={!calm} transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }} data-size={s.size} data-held={held === s.id || undefined} style={{ background: `var(--s${i % 6})` }}>
              <span className={css.grip} aria-hidden="true" onPointerDown={(e) => { e.preventDefault(); setHeld(s.id); list.current!.setPointerCapture(e.pointerId); }}><i /><i /><i /></span>
              <button className={css.name} onClick={() => save(slots.map((x) => (x.id === s.id ? { ...x, size: NEXT[x.size] } : x)), `${MODULE_NAMES[s.id]} is now ${NAME[NEXT[s.size]]}.`)} aria-label={`${MODULE_NAMES[s.id]}, ${NAME[s.size]}. Change thickness`}>{MODULE_NAMES[s.id]}</button>
              <button className={css.tool} disabled={i === 0} onClick={() => shift(i, -1)} aria-label={`Move ${MODULE_NAMES[s.id]} up`}><Icon name="up" size={20} /></button>
              <button className={css.tool} disabled={i === slots.length - 1} onClick={() => shift(i, 1)} aria-label={`Move ${MODULE_NAMES[s.id]} down`}><Icon name="down" size={20} /></button>
              <button className={css.tool} disabled={slots.length === 1} onClick={() => save(slots.filter((x) => x.id !== s.id), `${MODULE_NAMES[s.id]} removed.`)} aria-label={`Remove ${MODULE_NAMES[s.id]}`}><Icon name="close" size={20} /></button>
            </m.li>
          ))}
        </ol>
      </div>
      <div className={css.side}>
        <h2>Your homepage, in layers</h2>
        <p>Drag a layer by its handle, or use the arrows. Tap its name to make it thicker or thinner. Each profile keeps its own order.</p>
        {spare.length > 0 && <><h3>Add a layer</h3><ul className={css.spare}>{spare.map((id) => <li key={id}><button onClick={() => save([...slots, { id, size: 's' }], `${MODULE_NAMES[id]} added at the bottom.`)}><Icon name="plus" size={18} />{MODULE_NAMES[id]}</button></li>)}</ul></>}
        {store.layouts[profile] && <button className="link" onClick={() => { setLayout(profile, null); setSaid('Suggested order restored.'); }}>Use the suggested order for {PROFILES[profile].name}</button>}
        <p className="sr" role="status">{said}</p>
      </div>
    </div>
  );
}
