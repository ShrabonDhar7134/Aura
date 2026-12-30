import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { SCREENS, screenAt, type Screen } from '../app/routes';
import { clockHour, PROFILES } from '../engine';
import { useAdvice, useCalm, useWide } from '../store/hooks';
import { useStore } from '../store/store';
import { clock, onClock, setTime } from '../store/time';
import { wake } from '../world/stage';
import css from './Dock.module.css';
import { Icon } from './Icon';
import { describeHour, timeKeys } from './timeControl';

const LIFT = 15;

/** The dock's top edge is a water line. It swells under the current screen and flows when you move. */
function useSwell(x: number, w: number, path: React.RefObject<SVGPathElement | null>) {
  const calm = useCalm();
  const s = useRef({ x: 0, v: 0, on: false });
  useEffect(() => {
    if (!w || !path.current) return;
    const k = s.current;
    if (!k.on || calm) { k.x = x; k.v = 0; k.on = true; }
    let raf = 0;
    const draw = () => {
      // Speed stretches and flattens the swell, like water being pushed along.
      const half = 48 + Math.min(70, Math.abs(k.v) * 2.4), top = LIFT * (48 / half) ** 0.7;
      const [a, b] = [k.x - half, k.x + half], r = 24, H = 200;
      const base = LIFT;
      path.current?.setAttribute('d', `M0 ${base + r}Q0 ${base} ${Math.min(r, Math.max(0, a))} ${base}L${Math.max(0, a)} ${base}C${a + half * 0.5} ${base} ${k.x - half * 0.5} ${base - top} ${k.x} ${base - top}C${k.x + half * 0.5} ${base - top} ${b - half * 0.5} ${base} ${Math.min(w, b)} ${base}L${Math.max(w - r, Math.min(w, b))} ${base}Q${w} ${base} ${w} ${base + r}L${w} ${H}L0 ${H}Z`);
    };
    const step = () => {
      k.v = (k.v + (x - k.x) * 0.055) * 0.8;
      k.x += k.v;
      if (Math.abs(k.v) < 0.05 && Math.abs(x - k.x) < 0.2) { k.x = x; k.v = 0; draw(); return; }
      draw();
      raf = requestAnimationFrame(step);
    };
    draw();
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [x, w, path, calm]);
}

export function Dock({ hideTime }: { hideTime: boolean }) {
  const { pathname } = useLocation();
  const here = screenAt(pathname);
  const wide = useWide();
  const { set, panel } = useStore();
  const nav = useRef<HTMLElement>(null), path = useRef<SVGPathElement>(null);
  const [geo, setGeo] = useState({ x: 0, w: 0 });
  const list = wide ? SCREENS.filter((s) => !s.off) : SCREENS.slice(0, 4);
  const inMore = !wide && !!here && !list.includes(here);

  useLayoutEffect(() => {
    const el = nav.current!;
    const read = () => {
      const on = el.querySelector<HTMLElement>('[data-on]');
      setGeo({ x: on ? on.offsetLeft + on.offsetWidth / 2 : -200, w: el.clientWidth });
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pathname, wide]);
  useSwell(geo.x, geo.w, path);

  const item = (s: Screen) => (
    <li key={s.path}>
      <Link to={s.path} className={css.item} data-on={here === s ? '' : undefined} aria-current={here === s ? 'page' : undefined} viewTransition={false}>
        <Icon name={s.icon} /><span>{s.name}</span>
      </Link>
    </li>
  );
  return (
    <div className={css.wrap} data-solid data-time={here?.timed && !hideTime ? '' : undefined}>
      <svg className={css.water} aria-hidden="true"><path ref={path} /></svg>
      {here?.timed && <Scrubber hidden={hideTime} />}
      <nav ref={nav} aria-label="Main" className={css.nav}>
        <ul>
          {list.map(item)}
          {!wide && <li><button className={css.item} data-on={inMore ? '' : undefined} aria-haspopup="dialog" aria-expanded={panel === 'more'} onClick={() => set({ panel: 'more' })}><Icon name={inMore ? here.icon : 'more'} /><span>{inMore ? here.name : 'More'}</span></button></li>}
        </ul>
      </nav>
    </div>
  );
}

/** The slim shared time bar. On Now it appears once the big sun has scrolled away. */
function Scrubber({ hidden }: { hidden: boolean }) {
  const track = useRef<HTMLDivElement>(null), bead = useRef<HTMLDivElement>(null);
  const { weather, hour, units, profile } = useStore();
  const advice = useAdvice();
  const drag = useRef(false);
  const day = Math.floor(hour / 24);
  useEffect(() => {
    const put = () => { if (bead.current) bead.current.style.left = `${((clock.h % 24) / 24) * 100}%`; };
    put();
    return onClock(put);
  }, []);
  const to = (x: number) => { const r = track.current!.getBoundingClientRect(); setTime(day * 24 + Math.min(23.98, Math.max(0, ((x - r.left) / r.width) * 24))); };
  return (
    <div className={css.time} inert={hidden}>
      <div
        ref={track} className={css.track}
        onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); to(e.clientX); wake(); }}
        onPointerMove={(e) => { if (drag.current) to(e.clientX); }}
        onPointerUp={() => (drag.current = false)} onPointerCancel={() => (drag.current = false)}
      >
        <div className={css.line}>
          {advice?.scored.slice(day * 24, day * 24 + 24).map((s, i) => <i key={i} style={{ height: `${s.score === null ? 2 : 2 + (s.score / 100) * 9}px`, opacity: s.score === null ? 0.3 : 1 }} />)}
        </div>
        <div
          ref={bead} className={css.bead} role="slider" tabIndex={0} aria-label="Time of day" aria-valuemin={0} aria-valuemax={23} aria-valuenow={hour % 24}
          aria-valuetext={weather ? describeHour(weather, hour, units, PROFILES[profile].noun, advice?.scored[hour]?.score ?? null) : clockHour(hour)} onKeyDown={timeKeys}
        />
      </div>
      <output className={css.when} aria-hidden="true">{clockHour(hour)}</output>
    </div>
  );
}
