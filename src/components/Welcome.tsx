import { useEffect, useState } from 'react';
import { SAMPLES } from '../data/demos';
import { KNOWN_CITIES } from '../data/cities';
import { PROFILE_IDS, PROFILES } from '../engine';
import { openCity } from '../store/openCity';
import { SHOWCASE_BUILD, useStore } from '../store/store';
import { CityPicker } from './CityPicker';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import css from './Welcome.module.css';

/** Two questions, then you arrive. Nobody has to open this: Now already answers for a runner in Chennai. */
export function Welcome() {
  const { panel, set, profile, city } = useStore();
  const open = panel === 'welcome';
  const [step, setStep] = useState(0);
  useEffect(() => { if (open) setStep(0); }, [open]);
  const done = () => set({ panel: 'none', welcomed: true });
  return (
    <Sheet open={open} onClose={done} label="Make AURA yours" kind="full">
      <div className={css.welcome}>
        {step === 0 ? (
          <>
            <h2 tabIndex={-1}>Who is asking the sky?</h2>
            <ul className={css.who}>{PROFILE_IDS.map((p) => <li key={p}><button aria-pressed={p === profile} onClick={() => { set({ profile: p }); setStep(1); }}><Icon name={p} size={30} /><b>{PROFILES[p].question}</b><span>{PROFILES[p].name}</span></button></li>)}</ul>
          </>
        ) : (
          <>
            <h2 tabIndex={-1} ref={(el) => el?.focus()}>Where are you?</h2>
            <CityPicker label="Your city" list={SHOWCASE_BUILD ? [city, ...SAMPLES.map((s) => s.city!)] : KNOWN_CITIES.slice(0, 6)} onPick={(c) => { openCity(c); done(); scrollTo(0, 0); }} />
            <p className={css.foot}><button className="link" onClick={() => setStep(0)}>Back</button><button className="btn" onClick={done}>Stay in {city.name}</button></p>
          </>
        )}
      </div>
    </Sheet>
  );
}
