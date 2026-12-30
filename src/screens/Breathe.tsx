import { useEffect, useMemo, useState } from 'react';
import { Layer, Sky } from '../components/Ground';
import { Headline } from '../components/Headline';
import { smooth } from '../design/palette';
import { aqiBand, clockHour } from '../engine';
import type { Hour } from '../data/types';
import { useCalm } from '../store/hooks';
import { useStore } from '../store/store';
import { jumpTo } from '../store/time';
import { stage, wake } from '../world/stage';
import { AirRing } from '../features/AirRing';
import { NoWeather } from './NoWeather';
import css from './Breathe.module.css';

/** Compares each pollutant with the top of its "moderate" US AQI band, in µg/m³. */
const MODERATE = [['Fine particles (PM2.5)', 'pm25', 35.4], ['Coarse particles (PM10)', 'pm10', 154], ['Ozone', 'o3', 137], ['Nitrogen dioxide', 'no2', 188]] as const;
export function mainPollutant(x: Hour): string | null {
  const found = MODERATE.flatMap(([n, k, m]) => (x[k] === null ? [] : [[n, x[k] / m] as const])).sort((a, b) => b[1] - a[1])[0];
  return found?.[0] ?? null;
}

export default function Breathe() {
  const { weather, hour, paused } = useStore();
  const calm = useCalm();
  const [clean, setClean] = useState(false);
  const day = Math.floor(hour / 24);
  const best = useMemo(() => weather?.hours.slice(day * 24, day * 24 + 24).filter((x) => x.pm25 !== null).reduce<Hour | null>((m, x) => (!m || x.pm25! < m.pm25! ? x : m), null) ?? null, [weather, day]);
  const here = weather?.hours[hour];
  const x = clean && best ? best : here;
  useEffect(() => {
    stage.motes = x?.pm25 === null || x?.pm25 === undefined ? 0 : 0.012 + 0.988 * smooth(0, 200, x.pm25);
    wake(2500);
    return () => { stage.motes = null; };
  }, [x]);
  if (!weather || !here) return <NoWeather title="Breathe" />;
  if (weather.airMissing || !x || x.pm25 === null) return <Sky tall><Headline text="No air data for this place yet." focusId="title" size="mid" /><p className={css.gap}>The forecast arrived without its air quality part. The other screens still work.</p></Sky>;
  const band = x.aqi === null ? null : aqiBand(x.aqi);
  const drop = best && here.pm25 ? Math.round((1 - best.pm25! / here.pm25) * 100) : 0;
  return (
    <>
      <Sky tall>
        <Headline text={x.aqi === null ? `${Math.round(x.pm25)} micrograms of fine particles.` : `${{ 0: 'Light', 1: 'Fair', 2: 'Heavy', 3: 'Very heavy', 4: 'Thick', 5: 'Hazardous' }[band!.level]} air. US AQI ${Math.round(x.aqi)}.`} focusId="title" lines={2} />
        <p className={css.cat}>{band?.name}. Mostly {mainPollutant(x)?.toLowerCase().replace('pm2.5', 'PM2.5').replace('pm10', 'PM10') ?? 'unknown'}.</p>
      </Sky>
      <Layer n={0} label="Compare the air">
        <div className={css.row}>
          <div role="radiogroup" aria-label="Which air to look at" className={css.toggle}>
            <button role="radio" aria-checked={!clean} onClick={() => setClean(false)}><b>{Math.round(here.pm25 ?? 0)}</b> µg/m³ at {clockHour(hour)}</button>
            <button role="radio" aria-checked={clean} onClick={() => setClean(true)}><b>{Math.round(best?.pm25 ?? 0)}</b> µg/m³ at {clockHour(best?.h ?? 0)}, the cleanest</button>
          </div>
          <div className={css.side}>
            <p>{drop > 4 ? `The cleanest hour has about ${drop}% fewer fine particles than this one.` : 'This is about as clean as the air gets that day.'}</p>
            <div className={css.acts}>
              <button className="btn" onClick={() => { stage.thrust = 15; wake(3500); }} disabled={calm || paused}>Fly forward</button>
              {best && best.h !== hour && <button className="btn quiet" onClick={() => { setClean(false); jumpTo(best.h + 0.5); }}>Go to {clockHour(best.h)}</button>}
            </div>
          </div>
        </div>
        <p className={css.note}>The floating dots are an artistic scale: more dots mean more fine particles, but they are not a literal count. Drag across the sky to fly. Values are modelled estimates over a wide area, not readings from a local station. The US AQI averages particles over 24 hours, so it moves slowly while the hourly values above move faster.</p>
      </Layer>
      {weather.source !== 'demo' && <Layer n={1} label="Air around you"><AirRing /></Layer>}
    </>
  );
}
