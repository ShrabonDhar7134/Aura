import { lazy, Suspense, type ReactNode } from 'react';
import type { CityWeather, Hour, Maybe } from '../../data/types';
import { SAMPLE_POLLEN } from '../../data/pollen';
import {
  aqiBand, clockHour, clockMinute, compass, deg, HEAT, km, lightSpells, MODULE_NAMES, pack, scoreHour, rulesFor, span, speed, sunAt, tempOf, verdictOf,
  type ModuleId, type Size, type Units,
} from '../../engine';
import { useStore } from '../../store/store';
import css from './Modules.module.css';
import { PackArt } from './PackArt';

const toys = () => import('../../toys/Toys');
const Brolly = lazy(() => toys().then((x) => ({ default: x.Brolly }))), Jar = lazy(() => toys().then((x) => ({ default: x.Jar }))), Lolly = lazy(() => toys().then((x) => ({ default: x.Lolly })));
const SunFace = lazy(() => toys().then((x) => ({ default: x.SunFace }))), Washing = lazy(() => toys().then((x) => ({ default: x.Washing }))), Window = lazy(() => toys().then((x) => ({ default: x.Window })));

export interface Ctx { w: CityWeather; h: number; /** The exact moment while live; light changes within an hour. */ at?: number | undefined; u: Units; size: Size }
interface Part { value: ReactNode; note: string; art: ReactNode; /** What a finger can do with it. */ play?: string }

const dayOf = (w: CityWeather, h: number) => w.hours.slice(Math.floor(h / 24) * 24, Math.floor(h / 24) * 24 + 24);
const gone: Part = { value: 'No data', note: 'This is missing from the forecast, so AURA leaves it out of the advice.', art: null };

function heat({ w, h, u }: Ctx, x: Hour): Part {
  if (x.feels === null) return gone;
  const d = dayOf(w, h).filter((y): y is Hour & { feels: number } => y.feels !== null);
  const hi = Math.max(...d.map((y) => y.feels)), top = d.find((y) => y.feels === hi)!;
  const note = x.feels >= HEAT.danger ? 'Dangerous for long effort' : x.feels >= HEAT.extreme ? 'Heavy going' : x.feels >= HEAT.caution ? 'Warm' : x.feels >= 12 ? 'Comfortable' : 'Cool';
  return { value: deg(x.feels, u), note: `Feels like, at ${clockHour(h)}. ${note}. Peaks at ${deg(hi, u)} by ${clockHour(top.h)}.`, play: x.feels > 30 ? 'Eat it quickly.' : 'Take a bite.', art: <Lolly feels={x.feels} curve={d.map((y) => y.feels)} /> };
}

function air({ size }: Ctx, x: Hour): Part {
  if (x.aqi === null) return gone;
  const b = aqiBand(x.aqi);
  const bar = (name: string, v: Maybe, max: number) => (
    <li><b>{name}</b><span>{v === null ? 'No data' : `${Math.round(v)} µg/m³`}</span><i style={{ '--v': v === null ? 0 : Math.min(1, v / max) } as React.CSSProperties} /></li>
  );
  return {
    value: Math.round(x.aqi), note: `US AQI, ${b.name.toLowerCase()}. A modelled estimate, not a local station.`, play: 'Swirl the jar.',
    art: <div className={css.air}><Jar pm={x.pm25 ?? 0} />{size === 'l' && <ul className={css.bars}>{bar('PM2.5', x.pm25, 150)}{bar('PM10', x.pm10, 250)}{bar('Ozone', x.o3, 240)}{bar('NO₂', x.no2, 200)}</ul>}</div>,
  };
}

function uv({ w, h }: Ctx, x: Hour): Part {
  if (x.uv === null) return gone;
  const d = dayOf(w, h), strong = d.filter((y) => (y.uv ?? 0) >= 3), [a, b] = [strong[0], strong.at(-1)];
  const max = Math.max(...d.map((y) => y.uv ?? 0));
  return { value: Math.round(x.uv), note: a && b ? `UV now. Cover up from ${span(a.h, b.h + 1)}. Peak ${Math.round(max)}.` : 'UV now. It stays below 3 all day.', play: x.uv < 0.5 ? 'Shh.' : 'Poke it.', art: <SunFace uv={x.uv} /> };
}

function wind({ u }: Ctx, x: Hour): Part {
  if (x.wind === null) return gone;
  return { value: speed(x.wind, u), note: `From the ${compass(x.windDir ?? 0)}${x.gust === null ? '' : `, gusts to ${speed(x.gust, u)}`}.`, play: 'Brush the washing.', art: <Washing kmh={x.wind} gust={x.gust ?? x.wind * 1.4} /> };
}

function rain({ w, h }: Ctx, x: Hour): Part {
  if (x.rain === null && x.rainChance === null) return gone;
  const next = w.hours.slice(h, h + 24), wet = next.filter((y) => (y.rain ?? 0) >= 0.2);
  return {
    value: x.rainChance === null ? `${x.rain} mm` : `${Math.round(x.rainChance)}%`, note: wet.length ? `${x.rainChance === null ? 'Rain' : 'Chance of rain'} at ${clockHour(h)}. ${Math.round(wet.reduce((s, y) => s + (y.rain ?? 0), 0) * 10) / 10} mm over the next day.` : `Chance of rain at ${clockHour(h)}. Dry for the next day.`,
    play: (x.rain ?? 0) > 0.15 ? 'Move the umbrella.' : 'Tap for pretend rain.', art: <Brolly mm={x.rain ?? 0} />,
  };
}

function humidity(_: Ctx, x: Hour): Part {
  if (x.humidity === null) return gone;
  return { value: `${Math.round(x.humidity)}%`, note: x.humidity > 75 ? 'Damp air. Sweat dries slowly.' : x.humidity < 35 ? 'Dry air.' : 'Easy humidity.', play: 'Wipe the window.', art: <Window humidity={x.humidity} /> };
}

function pollen(): Part {
  return {
    value: <>{SAMPLE_POLLEN[0].word}<em className="tag">Sample</em></>, note: 'Example only. Pollen forecasts do not cover India yet, and this never affects your advice.',
    art: <ul className={css.pollen}>{SAMPLE_POLLEN.map((p) => <li key={p.name}><span aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <i key={i} data-on={i < p.level || undefined} />)}</span>{p.name}, {p.word.toLowerCase()}</li>)}</ul>,
  };
}

function light({ w, h, at }: Ctx, x: Hour): Part {
  const t = at ?? h, all = lightSpells(w), next = all.find((s) => s.to > t);
  if (!next) return { value: 'None', note: 'The sun does not rise or set here in these days.', art: null };
  const day = Math.floor(next.from / 24), today = all.filter((s) => Math.floor(s.from / 24) === day);
  const sky = sunAt(w, at ?? h + 0.5).altitude;
  return {
    value: clockMinute(next.from), note: `${next.name === 'golden' ? 'Golden' : 'Blue'} hour${next.from <= t ? ' now' : ''}, until ${clockMinute(next.to)}. Cloud ${x.cloud === null ? 'unknown' : `${Math.round(x.cloud)}%`}. Sun ${sky > 0 ? `${Math.round(sky)}° up` : 'below the horizon'}.`,
    art: (
      <div className={css.lights}>
        {today.map((s) => <div key={s.from} data-k={s.name}><i style={{ flexGrow: 1 }} /><b>{clockMinute(s.from)}</b><span>{s.name === 'golden' ? 'Golden' : 'Blue'}, {Math.round((s.to - s.from) * 60)} min</span></div>)}
      </div>
    ),
  };
}

/** Five ridgelines. The ones you could not see today are the ones that fade. */
function sight(_: Ctx, x: Hour): Part {
  if (x.visibility === null) return gone;
  const reach = [500, 1500, 4000, 8000, 14000];
  const v = x.visibility;
  return {
    value: km(v), note: v < 1000 ? 'Fog or thick haze. Leave extra time.' : v < 4000 ? 'Murky. Distant things fade.' : 'Clear enough to see far.',
    art: (
      <svg viewBox="0 0 400 110" className={css.wide} preserveAspectRatio="none" aria-hidden="true">
        {reach.map((r, i) => { const b = 100 - i * 19; return { r, i, d: `M0 110V${b}${Array.from({ length: 9 }, (_, k) => `Q${k * 50 + 12} ${b - 22 + ((k * 37 + i * 53) % 29)} ${(k + 1) * 50} ${b - ((k * 23 + i * 31) % 17)}`).join('')}V110Z` }; }).reverse().map(({ r, i, d }) => (
          <path key={r} d={d} fill="var(--ink)" opacity={Math.max(0.05, Math.min(1, v / r) ** 1.4 * (0.72 - i * 0.13))} className={css.sweep} />
        ))}
      </svg>
    ),
  };
}

function Trip({ w, h, u }: Ctx) {
  const { trip, now, sens } = useStore();
  const base = Math.floor(h / 24) * 24;
  const late = Math.floor(now / 24) * 24 === base && now > base + trip[1] + 0.5 ? 24 : 0;
  return (
    <div className={css.trip}>
      {trip.map((t, i) => {
        const at = Math.min(w.hours.length - 1, base + late + t), x = w.hours[at]!, s = scoreHour(w, x, rulesFor('commuter', sens));
        const wet = (x.rain ?? 0) >= 0.2;
        return (
          <div key={i}>
            <span>{i ? 'Home' : 'Out'}{late ? ', tomorrow' : ''}</span><b className="num">{clockHour(at)}</b>
            <p>{s.verdict === null ? 'No data' : { good: 'Easy', fair: 'Fine', hard: 'Hard going', avoid: 'Rough' }[verdictOf(s.score!)]}</p>
            <p>{x.feels === null ? '' : `Feels ${tempOf(x.feels, u)}°`}{wet ? `, ${x.rain} mm rain` : ', dry'}{x.visibility !== null && x.visibility < 4000 ? `, see ${km(x.visibility)}` : ''}</p>
          </div>
        );
      })}
    </div>
  );
}

function packing({ w, h, u }: Ctx): Part {
  const items = pack(w, h, u), take = items.filter((i) => i.need);
  return {
    value: take.length ? take.map((i) => i.name).join(', ') : 'Nothing special', note: take.length ? 'For the 12 hours from the time shown.' : 'The next 12 hours ask for no extras.',
    art: <ul className={css.pack} tabIndex={0} aria-label="Things to carry">{items.map((i) => <li key={i.id} data-need={i.need || undefined}><PackArt id={i.id} /><b>{i.name}</b><span>{i.why}</span></li>)}</ul>,
  };
}

const PARTS: Record<Exclude<ModuleId, 'trip'>, (c: Ctx, x: Hour) => Part> = { heat, air, uv, wind, rain, humidity, pollen, light, sight, pack: packing };
const WORDY: ModuleId[] = ['pack', 'pollen', 'light'];

export function Module({ id, ...c }: Ctx & { id: ModuleId }) {
  const x = c.w.hours[c.h];
  if (!x) return null;
  if (id === 'trip') return <div className={css.module} data-size={c.size} data-id="trip"><h2 className={css.tripTitle}>{MODULE_NAMES.trip}</h2><Trip {...c} /></div>;
  const p = PARTS[id](c, x);
  return (
    <div className={css.module} data-size={c.size} data-id={id}>
      <div className={css.words}>
        <h2>{MODULE_NAMES[id]}</h2>
        <p className={`num ${css.value}`} data-words={WORDY.includes(id) || typeof p.value === 'string' && p.value.length > 8 || undefined}>{p.value}</p>
        <p className={css.note}>{p.note}</p>
        {p.play && <p className={css.play} aria-hidden="true">{p.play}</p>}
      </div>
      {p.art && <div className={css.art}><Suspense fallback={null}>{p.art}</Suspense></div>}
    </div>
  );
}
