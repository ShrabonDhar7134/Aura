import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Layer } from '../components/Ground';
import { Headline } from '../components/Headline';
import { Icon, type IconName } from '../components/Icon';
import { aqiBand, clockHour, clockMinute, dayName, deg, FAIR, HARD, PROFILES, rulesFor, scoreAll, speed, windows, type ProfileId, type Window } from '../engine';
import type { Atlas, Pin } from '../places/Atlas';
import { TAPED } from '../data/cities';
import { exactSpot } from '../data/locate';
import { metres, walkable, type Spot } from '../places/geo';
import { called, candidates, crowd, judge, kindWord, survey, type Pick } from '../places/pick';
import { bestWindow, BY_WORD, guessMinutes, links, makePlan, type Plan, type Shop } from '../places/plan';
import { TASTES, type Spotkind } from '../places/places.config';
import { choose, type Way } from '../places/route';
import type { Kind } from '../places/tiles';
import { useArea, usePicks, useSights, useWays } from '../places/usePlaces';
import { useCalm } from '../store/hooks';
import { openCity } from '../store/openCity';
import { SHOWCASE_BUILD, useStore } from '../store/store';
import { env, onEnv } from '../world/env';
import css from './Go.module.css';

const SAY: Record<ProfileId, string> = { runner: 'Run at', asthma: 'Walk in', parent: 'Play at', commuter: 'Leave from', rider: 'Ride to', worker: 'Rest at', gardener: 'Visit', photographer: 'Shoot' };
const WHOM: Record<ProfileId, string> = { runner: 'a runner', asthma: 'someone with asthma', parent: 'a parent', commuter: 'a commuter', rider: 'a rider', worker: 'a site worker', gardener: 'a gardener', photographer: 'a photographer' };
const GLYPH: Partial<Record<Kind, IconName>> = { water: 'water', toilets: 'toilets', cafe: 'food', food: 'food', ice: 'food', bakery: 'food', grocery: 'shop', market: 'shop', sportshop: 'shop', bikeshop: 'shop', gardenshop: 'shop', hardware: 'shop', pharmacy: 'health', hospital: 'health', fuel: 'fuel', bus: 'commuter', rail: 'commuter' };
const away = (m: number) => (m < 95 ? 'right there' : walkable(m));

export default function Go() {
  const { weather, city, profile, sens, units, now, live, hour } = useStore();
  const spot = useStore((s) => s.spot), base = weather?.city ?? city;
  const from = useMemo<Spot>(() => (spot && metres(spot, base) < 40_000 ? { lat: spot.lat, lon: spot.lon } : { lat: base.lat, lon: base.lon }), [spot, base.lat, base.lon]);
  const exact = from.lat !== base.lat || base.id.startsWith('here');
  const area = useArea(from);

  const best = (travel: number): Window | null => {
    if (!weather) return null;
    if (live) return bestWindow(weather, profile, now, sens, undefined, travel);
    const p = PROFILES[profile];
    return windows(scoreAll(weather, rulesFor(profile, sens)), p.duration, hour, hour + 2, [0, 24])[0] ?? null;
  };
  const quarter = Math.floor(now * 4), any = useMemo(() => best(0), [weather, profile, sens, live, hour, quarter]);
  const rough = !!any && any.score < FAIR - 15, stay = !!any && any.score < HARD;
  const [inside, setInside] = useState<boolean | null>(null);
  const indoors = inside ?? rough;
  const picks = usePicks(area.data, profile, indoors);

  const [params, setParams] = useSearchParams();
  const [own, setOwn] = useState<Pick | null>(null);
  const chosen = own ?? picks.find((x) => x.id === params.get('at')) ?? picks[0] ?? null;
  const pickOne = (x: Pick) => { setOwn(picks.some((p) => p.id === x.id) ? null : x); setParams({ at: x.id }, { replace: true, preventScrollReset: true }); };
  useEffect(() => setOwn(null), [profile, area.data]);

  const ways = useWays(from, chosen, profile, area.data), t = TASTES[profile];
  const [wantCalm, setWantCalm] = useState(profile === 'asthma');
  useEffect(() => setWantCalm(profile === 'asthma'), [profile]);
  const both = ways.data && choose(ways.data), way = both && (wantCalm && both.calm ? both.calm : both.quick), other = both?.calm ? (way === both.calm ? both.quick : both.calm) : null;
  const mins = way ? Math.max(1, Math.round(way.seconds / 60)) : chosen ? guessMinutes(chosen.m, t.by) : 0;
  // You cannot arrive before you could get there, so the hour is chosen after the way.
  const win = useMemo(() => best(mins), [weather, profile, sens, live, hour, quarter, mins]);
  const plan = useMemo(() => (weather && win && chosen ? makePlan(weather, profile, chosen, win, mins) : null), [weather, win, chosen, profile, mins]);

  const when = win ? `${clockHour(win.start)}${dayName(win.start, now) === 'today' ? '' : ` ${dayName(win.start, now)}`}` : '';
  const text = area.state === 'loading' ? 'Looking at the map around you.' : area.state === 'failed' ? (SHOWCASE_BUILD ? 'No recorded map for this city.' : 'The map did not answer.') : !chosen ? 'Nothing suitable on the map here.' : stay ? 'Best to stay in today.' : indoors ? `Better indoors. Try ${called(chosen.name)}.` : `${SAY[profile]} ${called(chosen.name)}${when && `, ${when}`}.`;
  const x = win && weather ? weather.hours[Math.floor(win.start)] : null;
  return (
    <div className={css.go}>
      <section className={css.lead}>
        <Headline text={text} focusId="title" size="mid" lines={2} />
        {chosen && plan && x && (
          <p className={css.sum}>
            {stay && indoors && `If you must go out, ${called(chosen.name)} is indoors. `}{mins} min {BY_WORD[t.by]}{!way && ', roughly'}. {x.feels !== null && `Feels ${deg(x.feels, units)} then. `}{x.aqi !== null && `${aqiBand(x.aqi).name} air. `}{plan.crowd.word}, by our estimate.
          </p>
        )}
        {area.state === 'failed' && !SHOWCASE_BUILD && <button className="btn" onClick={area.again}>Try again</button>}
        {area.state === 'failed' && SHOWCASE_BUILD && <><p className={css.sum}>This preview carries maps for Chennai and Kolkata. The full site has them everywhere.</p><div className={css.pair}>{TAPED.slice(0, 2).map((c) => <button key={c.id} className="btn" onClick={() => openCity(c)}>Go to {c.name}</button>)}</div></>}
        {area.data && (
          <div className={css.picks} role="group" aria-label={indoors ? 'Indoor places' : t.title}>
            {picks.map((p, i) => (
              <button key={p.id} className={css.pick} aria-pressed={p.id === chosen?.id} onClick={() => pickOne(p)}>
                <b>{p.name}</b><span>{kindWord(p.kind)}, {walkable(p.m)}{i === 0 && '. Best match'}</span>
              </button>
            ))}
            <button className={css.pick} data-alt onClick={() => { setInside(!indoors); setOwn(null); }}><b>{indoors ? 'Show outdoor places' : 'Show indoor places'}</b><span>{indoors ? 'For better weather' : 'For rain, heat or heavy air'}</span></button>
          </div>
        )}
      </section>
      <MapStage from={from} chosen={chosen} picks={picks} way={way} other={other} waiting={ways.state === 'loading'} onPick={pickOne} profile={profile} />
      <div className={css.below}>
        {chosen && plan && weather && (
          <>
            <Layer n={0} label="Getting there">
              <h2>{mins} minutes {BY_WORD[t.by]}</h2>
              {ways.state === 'failed' && <p className={css.lede}>{SHOWCASE_BUILD ? 'This route is not on the recording' : 'The route service did not answer'}, so this time is a rough guess from the distance. {!SHOWCASE_BUILD && <button className="link" onClick={ways.again}>Try again</button>}</p>}
              {way && <p className={css.lede}>{(way.metres / 1000).toFixed(1)} km. {way.busy !== null && t.by === 'foot' && (way.busy < 0.1 ? 'Almost none of it is beside a main road.' : `About ${Math.round(way.busy * 10) * 10}% of it is beside a main road.`)}</p>}
              {both?.calm && (
                <div className={css.ways} role="group" aria-label="Which way">
                  <button aria-pressed={!wantCalm} onClick={() => setWantCalm(false)}><b>Quickest</b><span>{Math.round(both.quick.seconds / 60)} min, {Math.round((both.quick.busy ?? 0) * 100)}% by main roads</span></button>
                  <button aria-pressed={wantCalm} onClick={() => setWantCalm(true)}><b>Less traffic</b><span>{Math.round(both.calm.seconds / 60)} min, {Math.round((both.calm.busy ?? 0) * 100)}% by main roads</span></button>
                </div>
              )}
              <Start exact={exact} name={base.name} />
              {way && <details className={css.steps}><summary>Every turn, {way.steps.length} steps</summary><ol>{way.steps.map((s, i) => <li key={i}><span>{s.text}</span>{s.m > 5 && <b className="num">{s.m < 1000 ? `${Math.max(10, Math.round(s.m / 10) * 10)} m` : `${(s.m / 1000).toFixed(1)} km`}</b>}</li>)}</ol></details>}
              <Out place={chosen} by={t.by} />
            </Layer>
            <Fit x={chosen} plan={plan} day={plan.arrive} />
            <Layer n={2} label="Your plan">
              <h2>Your plan, start to finish</h2>
              {x && <p className={css.lede}>At {clockHour(win!.start)}: feels {x.feels === null ? 'unknown' : deg(x.feels, units)}{x.uv !== null && `, UV ${Math.round(x.uv)}`}{x.wind !== null && `, wind ${speed(x.wind, units)}`}{x.rain !== null && (x.rain >= 0.2 ? `, ${Math.round(x.rain * 10) / 10} mm rain` : ', dry')}{x.aqi !== null && `, US AQI ${Math.round(x.aqi)}`}. It is {walkable(chosen.m)} from your start, so both share one forecast.</p>}
              {plan.light && <p className={css.lede}>{plan.light}</p>}
              <ol className={css.beats}>{plan.beats.map((b, i) => <li key={i} data-tone={b.tone}><time className="num">{clockMinute(b.at)}</time><p>{b.text}</p></li>)}</ol>
              <p className={css.back}>Home by about {clockMinute(plan.back)}.</p>
            </Layer>
            <Bring plan={plan} />
            <There x={chosen} />
          </>
        )}
        {area.data && <Check area={area.data} profile={profile} onPick={pickOne} />}
        <Layer n={5} label="Where this comes from">
          <h2>What is real here</h2>
          <ul className={css.truth}>
            <li><b>Places, shops and paths</b> are from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, made by volunteers. Some things are missing, and shops close or move.</li>
            <li><b>The way there</b> is worked out by <a href="https://routing.openstreetmap.de/about.html">routing.openstreetmap.de</a> on the same map.</li>
            <li><b>How busy it is</b> is our estimate from the hour, the day and what is nearby. Nobody counts people for us. Google Maps shows live crowds for some places.</li>
            <li><b>The match score</b> is our opinion for {WHOM[profile]}: kind of place, distance, greenery, main roads and what is close by.</li>
            <li><b>Shops</b> are the right kind of shop. We cannot see their shelves or opening hours, so check before you rely on one.</li>
          </ul>
        </Layer>
      </div>
    </div>
  );
}

function MapStage({ from, chosen, picks, way, other, waiting, onPick, profile }: { waiting: boolean; from: Spot; chosen: Pick | null; picks: Pick[]; way: Way | null; other: Way | null; onPick: (p: Pick) => void; profile: ProfileId }) {
  const box = useRef<HTMLDivElement>(null), atlas = useRef<Atlas | null>(null), tap = useRef(onPick);
  tap.current = onPick;
  const calm = useCalm();
  const [state, setState] = useState<'off' | 'loading' | 'ready' | 'failed'>('loading'), [photo, setPhoto] = useState(false), [trip, setTrip] = useState({ share: 0, on: false }), [n, setN] = useState(0);
  const flown = useRef('');

  useEffect(() => {
    let gone = false, off = () => {};
    setState('loading'); flown.current = '';
    void import('../places/Atlas').then(({ Atlas: A }) => {
      if (gone || !box.current) return;
      const a = new A(box.current, { from, theme: env.a.theme, sun: env.a, who: profile, calm, fromSpace: true, onReady: () => { if (!gone) setState('ready'); }, onFail: () => { if (!gone) setState('failed'); } });
      a.onTrip = (share, on) => setTrip((o) => (o.on === on && Math.abs(o.share - share) < 0.02 && share < 1 ? o : { share, on }));
      atlas.current = a;
      let last = 0;
      off = onEnv(() => { if (performance.now() - last < 220 || !a.map.isStyleLoaded()) return; last = performance.now(); a.recolour(env.a.theme, env.a); });
    }).catch(() => { if (!gone) setState('failed'); });
    return () => { gone = true; off(); atlas.current?.destroy(); atlas.current = null; };
    // A new city is a new flight. Everything else is updated in place.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from.lat, from.lon, calm, n]);

  useEffect(() => { atlas.current?.setWho(profile); }, [profile, state]);
  useEffect(() => {
    const a = atlas.current;
    if (state !== 'ready' || !a) return;
    const help: Pin[] = !chosen ? [] : (['water', 'toilets', 'pharmacy', 'cafe', 'food', 'grocery', 'fuel'] as Kind[]).flatMap((k) => (TASTES[profile].near.includes(k) || k === 'water' ? (chosen.near[k] ?? []).slice(0, 2) : [])).slice(0, 8).map(({ poi, m }) => ({ id: poi.id, lat: poi.lat, lon: poi.lon, kind: 'help', short: '', glyph: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${MARK[GLYPH[poi.kind] ?? 'shop']}"/></svg>`, label: `${kindWord(poi.kind)}${poi.name ? `, ${poi.name}` : ''}, ${away(m)}` }));
    a.setPins([{ ...from, id: 'you', kind: 'you', label: 'Your start', short: '' }, ...picks.filter((p) => p.id !== chosen?.id).map((p): Pin => ({ id: p.id, lat: p.lat, lon: p.lon, kind: 'place', short: p.name, label: `Choose ${p.name}`, onTap: () => tap.current(p) })), ...(chosen ? [{ id: chosen.id, lat: chosen.lat, lon: chosen.lon, kind: 'chosen' as const, short: chosen.name, label: chosen.name }] : []), ...help]);
  }, [state, picks, chosen, from, profile]);
  useEffect(() => {
    const a = atlas.current;
    if (state !== 'ready' || !a || !chosen) return;
    a.setWay(way?.line ?? null, other?.line ?? null);
    // Wait for the real way, but not for ever: without one, the flight still goes to the place.
    if (waiting) return;
    if (flown.current !== chosen.id) { const first = flown.current === ''; flown.current = chosen.id; a.frame(from, chosen, first); }
  }, [state, chosen, way, other, from, waiting]);

  const a = () => atlas.current;
  return (
    <section className={css.stage} aria-label="Map" data-solid data-state={state}>
      <div ref={box} className={css.map} />
      {state === 'loading' && <p className={css.wait} role="status">Flying in from orbit</p>}
      {state === 'failed' && <div className={css.wait}><p>The 3D map could not start here. The plan below still works.</p><button className="btn" onClick={() => setN(n + 1)}>Try the map again</button></div>}
      {state === 'ready' && chosen && (
        <div className={css.tools}>
          <button className="btn" disabled={!way} onClick={() => { if (trip.on) a()?.halt(); else a()?.travel(trip.share > 0 && trip.share < 0.99 ? trip.share : 0); }}><Icon name={trip.on ? 'pause' : 'play'} />{trip.on ? 'Stop' : 'Follow the way'}</button>
          <button className={css.round} onClick={() => a()?.visit(chosen)} aria-label={`Look around ${chosen.name}`} title="Look around"><Icon name="search" /></button>
          <button className={css.round} onClick={() => a()?.fromSpace(from, chosen)} aria-label="Fly in from space again" title="Fly in from space"><Icon name="globe" /></button>
          <button className={css.round} aria-pressed={photo} onClick={() => { a()?.setLook(photo ? 'drawn' : 'photo'); setPhoto(!photo); }} aria-label="Satellite picture" title="Satellite picture"><Icon name="camera" /></button>
        </div>
      )}
      {trip.on && <div className={css.bar} aria-hidden="true"><i style={{ transform: `scaleX(${trip.share})` }} /></div>}
    </section>
  );
}
const MARK: Partial<Record<IconName, string>> = {
  water: 'M12 4c3 3.8 5 6.5 5 9.5a5 5 0 0 1-10 0C7 10.500 9 7.800 12 4', toilets: 'M8 5.500v.1M16 5.500v.1M6 19v-6H5l2-5h2l2 5h-1v6M15 19v-5h-1V8h4v6h-1v5', food: 'M7 4v6a2 2 0 0 0 4 0V4M9 12v8M16 4c-2 2-2 6 0 8v8', shop: 'M5 9h14l-1 11H6zM9 9V7a3 3 0 0 1 6 0v2', health: 'M12 5v14M5 12h14', fuel: 'M6 20V5h8v15M5 20h10M8 8h4M14 11h2v6a1.500 1.500 0 0 0 3 0V9l-3-3',
};

function Start({ exact, name }: { exact: boolean; name: string }) {
  const set = useStore((s) => s.set), loadCity = useStore((s) => s.loadCity), city = useStore((s) => s.city);
  const [state, setState] = useState<'idle' | 'busy' | 'no'>('idle');
  const go = () => { setState('busy'); exactSpot().then(({ spot, city: c }) => { set({ spot }); setState('idle'); if (metres(spot, city) > 15_000) void loadCity(c); }, () => setState('no')); };
  if (exact) return <p className={css.note}>Starting from your position. It is not saved. Only the map and route services receive it.</p>;
  return <p className={css.note}>Starting from the centre of {name}. <button className="link" onClick={go} disabled={state === 'busy'}>{state === 'busy' ? 'Finding you' : 'Start from where I am'}</button>{state === 'no' && <span role="status"> Your browser did not share a position. The centre still works.</span>}</p>;
}

function Out({ place, by }: { place: Pick; by: 'foot' | 'bike' | 'car' }) {
  const l = links(place, by);
  return (
    <ul className={css.out} aria-label="Open elsewhere">
      <li><a href={l.directions} target="_blank" rel="noreferrer">Navigate in Google Maps</a></li><li><a href={l.busy} target="_blank" rel="noreferrer">See live crowds, if Google has them</a></li><li><a href={l.street} target="_blank" rel="noreferrer">Street View</a></li><li><a href={l.earth} target="_blank" rel="noreferrer">Google Earth</a></li>
    </ul>
  );
}

function Fit({ x, plan, day }: { x: Pick; plan: Plan; day: number }) {
  const w = useStore((s) => s.weather)!, profile = useStore((s) => s.profile);
  const wd = new Date((w.dayStart / 1000 + w.utcOffsetSec + day * 3600) * 1000).getUTCDay(), hod = Math.floor(day) % 24, hours = Array.from({ length: 19 }, (_, i) => i + 5);
  return (
    <Layer n={1} label="Why this place">
      <div className={css.fit}>
        <div>
          <h2>Why {called(x.name)}</h2>
          <p className={css.score}><span className="num">{x.score}</span> of 100 for {WHOM[profile]}</p>
          <ul className={css.why}>{x.reasons.map((r) => <li key={r}><Icon name="check" size={20} />{r}</li>)}</ul>
          {x.caution && <p className={css.caution}>{x.caution}.</p>}
        </div>
        <div>
          <h2>{plan.crowd.word} at {clockHour(day)}</h2>
          <p className={css.lede}>Our estimate, not a count: {plan.crowd.why}.{plan.calmer && ` ${clockHour(plan.calmer.hour)} is usually calmer.`}</p>
          <div className={css.crowd} role="img" aria-label={`Estimated crowd by hour. ${plan.crowd.word} at ${clockHour(day)}.`}>{hours.map((h) => { const c = crowd(x, h, wd, plan.window.score); return <i key={h} style={{ height: `${8 + 92 * Math.min(1, c.v)}%` }} data-on={h === hod || undefined}>{h % 6 === 0 && <span>{clockHour(h)}</span>}</i>; })}</div>
        </div>
      </div>
    </Layer>
  );
}
const ShopLine = ({ s }: { s: Shop[] }) => (!s.length ? null : <span className={css.shops}>{s.map((q, i) => <span key={q.name}>{i > 0 && ', or '}<a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${q.name} ${q.near.lat.toFixed(5)},${q.near.lon.toFixed(5)}`)}`} target="_blank" rel="noreferrer">{q.name}</a> {q.m < 95 ? 'right there' : `${walkable(q.m)} away`}</span>)}</span>);

function Bring({ plan }: { plan: Plan }) {
  const [on, setOn] = useState<string[]>([]);
  return (
    <Layer n={3} label="Take with you">
      <h2>Take with you{on.length > 0 && `, ${on.length} of ${plan.carry.length} packed`}</h2>
      <ul className={css.bring}>
        {plan.carry.map((c) => (
          <li key={c.what}><label><input type="checkbox" checked={on.includes(c.what)} onChange={(e) => setOn(e.target.checked ? [...on, c.what] : on.filter((q) => q !== c.what))} /><i aria-hidden="true"><Icon name="check" size={18} /></i><span><b>{c.what}</b><span>{c.why}</span></span></label>{c.shops.length > 0 && <p>Forgot it? Try <ShopLine s={c.shops} /></p>}</li>
        ))}
      </ul>
    </Layer>
  );
}

function There({ x }: { x: Pick }) {
  const sights = useSights(x);
  const kinds: Kind[] = ['water', 'toilets', 'cafe', 'food', 'ice', 'bakery', 'market', 'grocery', 'sportshop', 'pharmacy', 'hospital', 'fuel', 'bikeshop', 'rail', 'bus'];
  const see = (['beach', 'viewpoint', 'monument', 'museum', 'castle', 'garden', 'zoo', 'gallery', 'worship'] as Spotkind[]).flatMap((k) => (k === 'beach' ? [] : (x.near[k as Kind] ?? []).filter((n) => n.poi.name && n.poi.name !== x.name).slice(0, 2))).sort((a, b) => a.m - b.m).slice(0, 6);
  return (
    <Layer n={4} label="What is there">
      <h2>What you can see there</h2>
      {see.length > 0 && <ul className={css.see}>{see.map(({ poi, m }) => <li key={poi.id}><b>{poi.name}</b><span>{kindWord(poi.kind)}, {away(m)}</span></li>)}</ul>}
      {sights.state === 'loading' && <p className={css.lede}>Asking Wikipedia about this spot.</p>}
      {sights.state === 'failed' && <p className={css.lede}>{SHOWCASE_BUILD ? 'Wikipedia is not on the recording for this spot. The full site asks it live.' : 'Wikipedia did not answer, so there are no photos right now. '}{!SHOWCASE_BUILD && <button className="link" onClick={sights.again}>Try again</button>}</p>}
      {sights.data?.length === 0 && see.length === 0 && <p className={css.lede}>Neither the map nor Wikipedia names anything within a short walk.</p>}
      {!!sights.data?.length && (
        <ul className={css.sights}>
          {sights.data.slice(0, 4).map((s) => (
            <li key={s.title}>
              {s.photo && <figure><img src={s.photo.src} width={s.photo.w} height={s.photo.h} alt={s.title} loading="lazy" /><figcaption>Photo: <a href={s.photo.page} target="_blank" rel="noreferrer">{s.photo.author}, {s.photo.licence}</a></figcaption></figure>}
              <h3><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></h3><p>{s.text}</p><p className={css.dist}>{s.m < 95 ? 'Right there' : `${walkable(s.m)} away`}. From Wikipedia, CC BY-SA.</p>
            </li>
          ))}
        </ul>
      )}
      <h2 className={css.gap}>Close by</h2>
      <ul className={css.close}>
        {kinds.flatMap((k) => { const n = x.near[k]; return n?.length ? [<li key={k}><Icon name={GLYPH[k] ?? 'shop'} size={24} /><div><b>{kindWord(k)}</b>{n.slice(0, 2).map((q) => <span key={q.poi.id}>{q.poi.name ? `${q.poi.name}, ${away(q.m)}` : q.m < 95 ? 'Right there' : `${walkable(q.m)} away`}</span>)}{n.length > 2 && <span>{n.length - 2} more within 700 m</span>}</div></li>] : []; })}
      </ul>
      {!kinds.some((k) => x.near[k]?.length) && <p className={css.lede}>The map shows no shops, water or toilets within 700 m. Bring what you need.</p>}
    </Layer>
  );
}

/** Any named place on the map can be judged, not only the ones we suggest. */
function Check({ area, profile, onPick }: { area: NonNullable<ReturnType<typeof useArea>['data']>; profile: ProfileId; onPick: (p: Pick) => void }) {
  const [q, setQ] = useState('');
  const hits = useMemo(() => {
    const f = q.trim().toLowerCase();
    if (f.length < 2) return [];
    return candidates(area, [...new Set(area.pois.map((p) => p.kind))]).filter((c) => c.name.toLowerCase().includes(f)).sort((a, b) => Number(!a.name.toLowerCase().startsWith(f)) - Number(!b.name.toLowerCase().startsWith(f)) || Math.hypot(...a.p) - Math.hypot(...b.p)).slice(0, 6);
  }, [area, q]);
  return (
    <Layer n={5} label="Check another place">
      <h2>Have a place in mind?</h2>
      <label className={css.find}><span>Type its name and we will judge it for {WHOM[profile]}.</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="A park, stadium, station or shop" autoComplete="off" /></label>
      <ul className={css.hits}>{hits.map((h) => <li key={h.id}><button onClick={() => { onPick(judge(survey(area).look(h), profile)); setQ(''); scrollTo({ top: 0, behavior: 'smooth' }); }}><b>{h.name}</b><span>{kindWord(h.kind)}, {walkable(Math.hypot(...h.p))} from you</span></button></li>)}</ul>
      {q.trim().length > 1 && !hits.length && <p className={css.lede}>Not on the map within about {Math.round(area.reach / 1000)} km of your start.</p>}
    </Layer>
  );
}
