import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { PROFILES } from '../engine';
import { walkable } from '../places/geo';
import { called, kindWord, pickPlaces } from '../places/pick';
import { useArea } from '../places/usePlaces';
import { SHOWCASE_BUILD, useStore } from '../store/store';
import css from './WhereTo.module.css';

const ASK: Record<string, string> = { runner: 'Where to run', asthma: 'Where to breathe easier', parent: 'Where to take them', commuter: 'Where to catch it', rider: 'Where to ride', worker: 'Where to rest and refill', gardener: 'Where to find plants', photographer: 'Where to shoot' };

/** Three real places near you, from the map, with the reason each one suits you. */
export function WhereTo() {
  const { weather, profile } = useStore(), city = weather!.city, box = useRef<HTMLElement>(null), [near, setNear] = useState(false);
  useEffect(() => { const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '300px' }); io.observe(box.current!); return () => io.disconnect(); }, []);
  const area = useArea(near ? city : null), list = area.data ? pickPlaces(area.data, profile).slice(0, 3) : [];
  return (
    <section ref={box} className={css.where} aria-labelledby="where">
      <h2 id="where">{ASK[profile] ?? `Places for ${PROFILES[profile].noun}`}</h2>
      {area.state === 'loading' && <p role="status">Looking around {city.name}.</p>}
      {area.state === 'failed' && (SHOWCASE_BUILD ? <p>This preview carries maps for Chennai and Kolkata only. The full site has them everywhere.</p> : <p>The map for {city.name} did not arrive. <button className="link" onClick={area.again}>Try again</button></p>)}
      {area.data && !list.length && <p>Nothing on the map near the centre of {city.name} suits this yet. Go lets you search for a place yourself.</p>}
      <ol>{list.map((x) => <li key={x.id}><b>{called(x.name).replace(/^the (.)/, (_, c: string) => c.toUpperCase())}</b><span>{kindWord(x.kind)}, {walkable(x.m)}{x.reasons[0] && `. ${x.reasons[0]}`}.</span></li>)}</ol>
      <Link className="btn" to="/go"><Icon name="go" size={20} />See the way there</Link>
    </section>
  );
}
