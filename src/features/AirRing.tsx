import { fetchRing } from '../data/around';
import { compass } from '../engine';
import { useLoad } from '../places/usePlaces';
import { useStore } from '../store/store';
import css from './AirRing.module.css';

/** Live fine particles in eight directions, and which of them the wind is bringing here. */
export function AirRing() {
  const { weather, now } = useStore(), city = weather!.city, x = weather!.hours[Math.floor(now)];
  const got = useLoad(`${city.lat.toFixed(2)},${city.lon.toFixed(2)}`, (s) => fetchRing(city, s)), r = got.data;
  if (got.state === 'failed') return <><h2>Air around you</h2><p>The live air readings did not arrive. <button className="link" onClick={got.again}>Try again</button></p></>;
  if (!r) return <><h2>Air around you</h2><p role="status">Reading the air in eight directions.</p></>;
  const max = Math.max(r.here, ...r.sides.map((s) => s.pm25), 1), low = r.sides.reduce((a, b) => (b.pm25 < a.pm25 ? b : a)), dir = x?.windDir ?? null;
  const from = dir === null ? null : r.sides.reduce((a, b) => { const d = (s: number) => Math.abs(((s - dir + 540) % 360) - 180); return d(b.bearing) < d(a.bearing) ? b : a; });
  const diff = from ? from.pm25 - r.here : 0, say = !from ? null : Math.abs(diff) < Math.max(3, r.here * 0.15) ? `The wind is from the ${compass(dir!)}, where the air is much the same.` : diff > 0 ? `The wind is from the ${compass(dir!)}, and it is bringing dustier air.` : `The wind is from the ${compass(dir!)}, and it is bringing cleaner air.`;
  const P = (b: number, k: number) => { const a = (b * Math.PI) / 180; return [160 + Math.sin(a) * k, 160 - Math.cos(a) * k] as const; };
  return (
    <div className={css.wrap}>
      <div>
        <h2>Air around you</h2>
        <p className={css.lead}>{say} {low.pm25 < r.here * 0.85 ? `Cleanest nearby: ${r.km} km ${compass(low.bearing)}, at ${Math.round(low.pm25)} µg/m³.` : 'Nowhere within reach is much cleaner.'}</p>
        <p className={css.note}>PM2.5 now, here and {r.km} km out, from the CAMS model. Its squares are about 40 km wide, so it cannot tell one street or park from the next.</p>
      </div>
      <svg className={css.ring} viewBox="0 0 320 320" role="img" aria-label={`PM2.5 in micrograms: here ${Math.round(r.here)}. ${r.sides.map((s) => `${compass(s.bearing)} ${Math.round(s.pm25)}`).join(', ')}.`}>
        <circle cx="160" cy="160" r="112" className={css.track} />
        {dir !== null && Array.from({ length: 5 }, (_, i) => { const [a, b] = P(dir, 96 - i * 11); return <circle key={i} cx={a} cy={b} r="3" className={css.wind} style={{ animationDelay: `${i * 0.16}s` }} />; })}
        {r.sides.map((s) => { const [a, b] = P(s.bearing, 112), q = 13 + 14 * Math.sqrt(s.pm25 / max); return <g key={s.bearing}><circle cx={a} cy={b} r={q} className={css.dot} data-low={s === low || undefined} data-from={s === from || undefined} /><text x={a} y={b + 5}>{Math.round(s.pm25)}</text></g>; })}
        <circle cx="160" cy="160" r={16 + 14 * Math.sqrt(r.here / max)} className={css.here} /><text x="160" y="166" className={css.big}>{Math.round(r.here)}</text>
        {(['N', 'E', 'S', 'W'] as const).map((n, i) => { const [a, b] = P(i * 90, 151); return <text key={n} x={a} y={b + 5} className={css.pole}>{n}</text>; })}
      </svg>
    </div>
  );
}
