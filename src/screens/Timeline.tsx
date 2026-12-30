import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Sky, Layer } from '../components/Ground';
import { Headline } from '../components/Headline';
import { Icon } from '../components/Icon';
import { Module } from '../components/modules/Modules';
import { timeKeys, describeHour } from '../components/timeControl';
import { mix, skyColours, skyMood, toHex } from '../design/palette';
import { clockHour, clockMinute, culprit, dayLight, deg, PROFILES, rank, span, speed, sunAt, windows, type Scored } from '../engine';
import { useAdvice, useCalm } from '../store/hooks';
import { useStore } from '../store/store';
import { clock, jumpTo, onClock, pausePlay, play, playFromStart, setTime } from '../store/time';
import { LightChaser } from '../features/LightChaser';
import { NoWeather } from './NoWeather';
import css from './Timeline.module.css';

export default function Timeline() {
  const { weather, hour, profile, units, playing, live, now } = useStore();
  const advice = useAdvice();
  const [table, setTable] = useState(false);
  const day = Math.floor(hour / 24);
  const p = PROFILES[profile];
  const ws = useMemo(() => advice && rank(windows(advice.scored, p.duration, Math.max(Math.floor(now), day * 24), day * 24 + 24, p.range)), [advice, day, p, now]);
  if (!weather || !advice || !ws) return <NoWeather title="Timeline" />;
  const best = ws[0], worst = ws.at(-1);
  const here = advice.scored[hour]!;
  const when = ['Today', 'Tomorrow', 'The day after'][day]!;
  const text = best ? `${when}, the best hour ${day ? 'is' : 'left is'} ${clockHour(best.start)}.` : day ? `${when} has too little data to rank.` : 'Today is nearly done. Try tomorrow.';
  return (
    <>
      <Sky><Headline text={text} focusId="title" size="mid" lines={2} /></Sky>
      <Layer n={0} label="The day as a ribbon">
        <div className={css.top}>
          <div role="group" aria-label="Day" className={css.days}>
            {[0, 1, 2].filter((d) => weather.hours.length > d * 24 + 6).map((d) => <button key={d} aria-pressed={d === day} onClick={() => jumpTo(d * 24 + (hour % 24))}>{['Today', 'Tomorrow', 'Day after'][d]}</button>)}
          </div>
          <button className={css.play} onClick={() => (playing ? pausePlay() : live ? playFromStart() : play())}><Icon name={playing ? 'pause' : 'play'} size={18} />{playing ? 'Pause' : 'Play'}</button>
        </div>
        <Ribbon day={day} scored={advice.scored} best={best?.start} worst={worst?.start} />
        <div className={css.read}>
          <p className={`num ${css.time}`}>{clockHour(hour)}</p>
          <div>
            <p className={css.word}>{here.verdict ? { good: `Good for ${p.noun}`, fair: `Fair for ${p.noun}`, hard: `Hard going for ${p.noun}`, avoid: `A poor hour for ${p.noun}` }[here.verdict] : 'Not enough data'}</p>
            <p className={css.why}>{here.cap ? here.cap.reason : here.factors[0] && here.factors[0].cost > 6 ? here.factors.filter((f) => f.cost > 6).slice(0, 3).map((f) => f.reason).join(' ') : 'Nothing much holding it back.'}</p>
          </div>
          <div className={css.jumps}>
            {best && <button className="btn quiet" onClick={() => jumpTo(best.start + 0.5)}>Best, {clockHour(best.start)}</button>}
            {worst && worst !== best && <button className="btn quiet" onClick={() => jumpTo(worst.start + 0.5)}>Worst, {clockHour(worst.start)}</button>}
          </div>
        </div>
      </Layer>
      <Layer n={1} id="pack" label="Pack for it"><Module id="pack" w={weather} h={hour} u={units} size="l" /></Layer>
      <Layer n={2} id="light" label="Light Chaser"><LightChaser /></Layer>
      <Layer n={3} label="The day as a table">
        <button className="btn quiet" aria-expanded={table} onClick={() => setTable(!table)}>{table ? 'Hide the table' : 'Read the day as a table'}</button>
        {table && (
          <div className={css.scroll} tabIndex={0} role="region" aria-label="Hourly table">
            <table>
              <caption className="sr">{when}, hour by hour, for {p.noun}</caption>
              <thead><tr><th scope="col">Hour</th><th scope="col">Verdict</th><th scope="col">Feels like</th><th scope="col">US AQI</th><th scope="col">UV</th><th scope="col">Rain</th><th scope="col">Wind</th><th scope="col">Held back by</th></tr></thead>
              <tbody>
                {weather.hours.slice(day * 24, day * 24 + 24).map((x) => {
                  const s = advice.scored[x.h]!, f = culprit(s);
                  return (
                    <tr key={x.h} aria-current={x.h === hour ? 'time' : undefined}>
                      <th scope="row">{clockHour(x.h)}</th><td>{s.verdict ?? 'No data'}{s.score !== null && `, ${s.score}`}</td><td>{x.feels === null ? 'No data' : deg(x.feels, units)}</td><td>{x.aqi === null ? 'No data' : Math.round(x.aqi)}</td>
                      <td>{x.uv === null ? 'No data' : Math.round(x.uv)}</td><td>{x.rain === null ? 'No data' : `${x.rain} mm`}</td><td>{x.wind === null ? 'No data' : speed(x.wind, units)}</td><td>{f && f.cost > 6 ? f.reason : 'Nothing much'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Layer>
    </>
  );
}

const MID = 128;
/**
 * The ribbon. Thickness is how well the hour suits you, colour is that hour's sky, and height follows the sun.
 * Around the chosen time it swells like a lens, so one finger can read a single hour on a small phone.
 */
function Ribbon({ day, scored, best, worst }: { day: number; scored: Scored[]; best: number | undefined; worst: number | undefined }) {
  const { weather: w, hour, units, profile } = useStore();
  const calm = useCalm();
  const box = useRef<HTMLDivElement>(null), body = useRef<SVGPathElement>(null), grad = useRef<SVGLinearGradientElement>(null), head = useRef<HTMLDivElement>(null), ticks = useRef<SVGGElement>(null), marks = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  const lens = useRef(0), drag = useRef(false);

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e!.contentRect.width));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);

  const data = useMemo(() => {
    const s = Array.from({ length: 25 }, (_, i) => scored[Math.min(scored.length - 1, day * 24 + i)]?.score ?? null);
    const alt = Array.from({ length: 97 }, (_, i) => sunAt(w!, day * 24 + i / 4).altitude);
    const col = Array.from({ length: 49 }, (_, i) => {
      const x = w!.hours[Math.min(w!.hours.length - 1, day * 24 + Math.floor(i / 2))]!, a = alt[i * 2]!;
      const c = skyColours({ altitude: a, morning: i < 24, ...skyMood(x) });
      return toHex(mix(c.top, c.horizon, 0.4));
    });
    return { s, alt, col };
  }, [scored, day, w]);
  const L = dayLight(w!, day);
  const uvPeak = useMemo(() => w!.hours.slice(day * 24, day * 24 + 24).reduce((m, x) => ((x.uv ?? 0) > (m?.uv ?? 0) ? x : m), w!.hours[day * 24]), [w, day]);
  const flags = ([['Sunrise', L.sunrise, L.sunrise && clockMinute(L.sunrise), 'up'], ['Best', best === undefined ? null : best + 0.5, best === undefined ? '' : span(best, best + 1), 'down'], ['Peak UV', (uvPeak?.uv ?? 0) >= 3 ? uvPeak!.h + 0.5 : null, uvPeak ? clockHour(uvPeak.h) : '', 'up'], ['Worst', worst === undefined || worst === best ? null : worst + 0.5, worst === undefined ? '' : clockHour(worst), 'down'], ['Sunset', L.sunset, L.sunset && clockMinute(L.sunset), 'up']] as const).filter((f) => f[1] !== null);

  useEffect(() => {
    if (!W) return;
    let raf = 0;
    const big = W > 900 ? 1.3 : 1, pad = 20, span24 = W - pad * 2;
    const draw = () => {
      const f = clock.h - day * 24, k = lens.current;
      // Lens: hours near the finger take more room, the others give it up.
      const warp = (h: number) => h + k * 1.5 * Math.tanh((h - f) / 1.6);
      const [a, z] = [warp(0), warp(24)];
      const X = (h: number) => pad + ((warp(h) - a) / (z - a)) * span24;
      const val = (h: number) => { const i = Math.min(23.999, Math.max(0, h - 0.5)), j = Math.floor(i); const p = data.s[j], q = data.s[j + 1]; return p === null || p === undefined ? 0 : p + ((q ?? p) - p) * (i - j); };
      const Y = (h: number) => MID - 34 * big * Math.sin((data.alt[Math.min(96, Math.max(0, Math.round(h * 4)))]! * Math.PI) / 180);
      const T = (h: number) => 5 + (val(h) / 100) * 46 * big * (1 + k * 0.32 * Math.exp(-(((h - f) / 1.3) ** 2)));
      let up = '', lo = '';
      for (let i = 0; i <= 96; i++) { const h = i / 4, x = X(h).toFixed(1), y = Y(h), t = T(h); up += `${i ? 'L' : 'M'}${x} ${(y - t).toFixed(1)}`; lo = `L${x} ${(y + t).toFixed(1)}${lo}`; }
      body.current?.setAttribute('d', `${up}${lo}Z`);
      grad.current?.querySelectorAll('stop').forEach((s, i) => s.setAttribute('offset', String((X(i / 2) / W).toFixed(4))));
      ticks.current?.querySelectorAll('text').forEach((t) => t.setAttribute('x', String(X(Number(t.dataset.h)))));
      if (head.current) head.current.style.transform = `translate(${X(f)}px, ${Y(f)}px)`;
      marks.current?.querySelectorAll<HTMLElement>('[data-h]').forEach((m) => { const h = Number(m.dataset.h), x = X(h), hw = m.offsetWidth / 2; m.style.transform = `translate(${Math.min(W - hw - 6, Math.max(hw + 6, x))}px, 0)`; m.style.setProperty('--stem', `${x - Math.min(W - hw - 6, Math.max(hw + 6, x))}px`); });
    };
    const loop = () => {
      const goal = drag.current ? 1 : 0;
      lens.current += (goal - lens.current) * (calm ? 1 : 0.16);
      draw();
      raf = Math.abs(goal - lens.current) > 0.004 ? requestAnimationFrame(loop) : 0;
    };
    draw();
    const off = onClock(() => { if (!raf) draw(); });
    const el = box.current!;
    const start = () => { if (!raf) raf = requestAnimationFrame(loop); };
    el.addEventListener('lens', start);
    return () => { off(); el.removeEventListener('lens', start); cancelAnimationFrame(raf); };
  }, [W, data, day, calm]);

  const hold = (v: boolean) => { drag.current = v; box.current?.dispatchEvent(new Event('lens')); };
  const seek = (clientX: number) => { const r = box.current!.getBoundingClientRect(); const h = Math.min(23.98, Math.max(0, ((clientX - r.left - 20) / (r.width - 40)) * 24)); if (Math.floor(day * 24 + h) !== hour) navigator.vibrate?.(4); setTime(day * 24 + h); };
  return (
    <div
      ref={box} className={css.ribbon}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); hold(true); seek(e.clientX); }} onPointerMove={(e) => { if (drag.current) seek(e.clientX); }}
      onPointerUp={() => hold(false)} onPointerCancel={() => hold(false)}
    >
      <svg width="100%" height={270} aria-hidden="true">
        <defs><linearGradient ref={grad} id="rib" gradientUnits="userSpaceOnUse" x1="0" x2={W || 1} y1="0" y2="0">{data.col.map((c, i) => <stop key={i} stopColor={c} />)}</linearGradient></defs>
        <path ref={body} fill="url(#rib)" stroke="var(--ink)" strokeWidth="1.5" strokeLinejoin="round" />
        <g ref={ticks}>{[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => <text key={h} data-h={h} y={266} textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'}>{h === 24 ? '12' : (h + 11) % 12 + 1}</text>)}</g>
      </svg>
      <div ref={marks} className={css.flags} aria-hidden="true">{flags.map(([n, h, t, dir]) => <span key={n} data-h={h! - day * 24} data-dir={dir}><b>{n}</b>{t}</span>)}</div>
      <div ref={head} className={css.head}>
        <div role="slider" tabIndex={0} aria-label="Time of day on the ribbon" aria-valuemin={0} aria-valuemax={23} aria-valuenow={hour % 24} aria-valuetext={describeHour(w!, hour, units, PROFILES[profile].noun, scored[hour]?.score ?? null)} onKeyDown={timeKeys} />
      </div>
    </div>
  );
}
