import { useState } from 'react';
import { Layer, Sky } from '../components/Ground';
import { Headline } from '../components/Headline';
import { Icon } from '../components/Icon';
import { Segmented } from '../components/Segmented';
import { DEMOS } from '../data/demos';
import { CoreEditor } from '../features/CoreEditor';
import { Journal } from '../features/Journal';
import { Postcard } from '../features/Postcard';
import { clockHour, MODULE_NAMES, PROFILE_IDS, PROFILES, TUNABLE, type ModuleId, type Sensitivity } from '../engine';
import { SHOWCASE_BUILD, useStore } from '../store/store';
import css from './MyAura.module.css';

type Ask = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };

export default function MyAura() {
  const s = useStore();
  const { set, profile, sens, units, motion, quality, trip, saved, tilt, sound, paint, bustle } = s;
  const [sure, setSure] = useState(false);
  const [tiltNote, setTiltNote] = useState('');
  const toggleTilt = (on: boolean) => {
    const req = typeof DeviceOrientationEvent === 'undefined' ? undefined : (DeviceOrientationEvent as Ask).requestPermission;
    if (!on || !req) { set({ tilt: on }); return; }
    void req.call(DeviceOrientationEvent).then((r) => { if (r === 'granted') set({ tilt: true }); else setTiltNote('Motion access is off for this site.'); }).catch(() => setTiltNote('Motion access is not available here.'));
  };
  const hours = Array.from({ length: 24 }, (_, h) => h);
  return (
    <>
      <Sky><Headline text={`Your sky, tuned for ${{ runner: 'running', asthma: 'your lungs', parent: 'play', commuter: 'the trip', rider: 'the ride', worker: 'the site', gardener: 'the garden', photographer: 'light' }[profile]}.`} focusId="title" size="mid" lines={2} /></Sky>
      <Layer n={0} label="Homepage"><CoreEditor /></Layer>
      <Layer n={1} label="You">
        <h2>What the sky should know about you</h2>
        <div className={css.grid}>
          <Segmented label="Who is asking" value={profile} options={PROFILE_IDS.map((p) => [p, PROFILES[p].name] as const)} onChange={(p) => set({ profile: p })} />
          <fieldset className={css.trip}>
            <legend>Your usual trip</legend>
            {(['Out', 'Back'] as const).map((n, i) => <label key={n}>{n}<select value={trip[i]} onChange={(e) => { const t: [number, number] = [...trip]; t[i] = Number(e.target.value); set({ trip: t }); }}>{hours.filter((h) => (i ? h > trip[0] : h < trip[1])).map((h) => <option key={h} value={h}>{clockHour(h)}</option>)}</select></label>)}
          </fieldset>
          {TUNABLE.map((f) => <Segmented key={f} label={`${MODULE_NAMES[f as ModuleId]} bothers me`} value={(sens[f] ?? 0) as Sensitivity} options={[[-1, 'Less'], [0, 'As usual'], [1, 'More']] as const} onChange={(v) => set({ sens: { ...sens, [f]: v } })} />)}
        </div>
      </Layer>
      <Layer n={2} id="postcard" label="Sky Postcard"><Postcard /></Layer>
      <Layer n={3} id="journal" label="Sky Journal"><Journal /></Layer>
      <Layer n={4} label="How AURA behaves">
        <h2>How AURA behaves</h2>
        <div className={css.grid}>
          <Segmented label="Temperature" value={units.temp} options={[['c', 'Celsius'], ['f', 'Fahrenheit']] as const} onChange={(temp) => set({ units: { ...units, temp } })} />
          <Segmented label="Wind speed" value={units.speed} options={[['kmh', 'km/h'], ['mph', 'mph']] as const} onChange={(speed) => set({ units: { ...units, speed } })} />
          <Segmented label="Movement" hint="Calm removes camera moves and drifting. Everything still works." value={motion} options={[['system', 'Match device'], ['full', 'Full'], ['calm', 'Calm']] as const} onChange={(v) => set({ motion: v })} />
          <Segmented label="3D detail" hint="Automatic adjusts itself to keep your device smooth. Off uses a flat sky." value={quality} options={[['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['off', 'Off']] as const} onChange={(v) => set({ quality: v })} />
          <Segmented label="City paint" value={paint} options={[['paper', 'Paper'], ['candy', 'Candy'], ['brick', 'Brick'], ['ink', 'Ink']] as const} onChange={(v) => set({ paint: v })} />
          <Segmented label="Streets" hint="How crowded the toy city is. It is imagined, not measured." value={bustle} options={[['quiet', 'Quiet'], ['usual', 'Usual'], ['busy', 'Busy']] as const} onChange={(v) => set({ bustle: v })} />
          <Segmented label="Sound" hint="Wind, rain and night, made in your browser. It stops when you leave." value={sound ? 1 : 0} options={[[0, 'Off'], [1, 'On']] as const} onChange={(v) => set({ sound: v === 1 })} />
          <div><Segmented label="Tilt to look around" hint={tiltNote || 'On phones, moving the device shifts the view a little.'} value={tilt ? 1 : 0} options={[[0, 'Off'], [1, 'On']] as const} onChange={(v) => toggleTilt(v === 1)} /></div>
        </div>
      </Layer>
      <Layer n={5} label="Cities and presentation">
        <div className={css.two}>
          {!SHOWCASE_BUILD && <div>
            <h2>Saved cities</h2>
            {saved.length ? <ul className={css.cities}>{saved.map((c) => <li key={c.id}><button onClick={() => void s.loadCity(c)}><b>{c.name}</b> {c.region}</button><button className={css.x} onClick={() => s.toggleSaved(c)} aria-label={`Remove ${c.name}`}><Icon name="close" size={20} /></button></li>)}</ul> : <p className={css.muted}>None saved. Add some from the Globe.</p>}
          </div>}
          <div>
            <h2>Present AURA</h2>
            <p className={css.muted}>A guided three-minute tour of the best moments. It uses demo data and puts your settings back afterwards.</p>
            <button className="btn" onClick={() => set({ touring: true })}><Icon name="play" size={18} />Start the tour</button>
            <h3>Demo scenarios</h3>
            <ul className={css.demos}>{DEMOS.map((d) => <li key={d.id}><button className="link" aria-pressed={s.weather?.demoId === d.id} onClick={() => s.loadDemo(d.id)}>{d.name}</button><span>{d.blurb}</span></li>)}</ul>
            {s.weather?.source === 'demo' && !SHOWCASE_BUILD && <button className="btn quiet" onClick={s.leaveDemo}>Back to the live forecast</button>}
          </div>
        </div>
      </Layer>
      <Layer n={6} id="sources" label="Sources and limits">
        <h2>Where this comes from, and what it cannot do</h2>
        <ul className={css.limits}>
          <li><b>Weather</b> is from <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0), refreshed every 30 minutes while you use AURA. <a href="https://api.met.no/">MET Norway</a> (CC BY 4.0) checks it, and takes over if it fails.</li>
          <li><b>Air quality</b> is modelled by <a href="https://atmosphere.copernicus.eu/">CAMS</a> and served by Open-Meteo. Outside Europe one value covers an area about 45 km wide, updated every three hours. A busy road near you can be much worse.</li>
          <li><b>The scale</b> is the US AQI, not India's national AQI.</li>
          <li><b>Scores</b> are design assumptions, not science. They compare hours with each other and are not a medical or safety judgement. If you have asthma, follow your own care plan.</li>
          <li><b>Pollen</b> is sample data, because no open pollen forecast covers India. It never changes your advice.</li>
          <li><b>The city</b> is imaginary. Only its light, wind, rain and haze follow the data.</li>
          <li><b>Privacy:</b> settings and journal stay in this browser. Only a city's coordinates are sent, to fetch its forecast.</li>
        </ul>
        {sure
          ? <p className={css.reset}>This clears settings and layouts, not your journal. <button className="btn" onClick={() => { s.resetAll(); setSure(false); }}>Reset AURA</button> <button className="btn quiet" onClick={() => setSure(false)}>Keep everything</button></p>
          : <button className="btn quiet" onClick={() => setSure(true)}>Reset AURA</button>}
      </Layer>
    </>
  );
}
