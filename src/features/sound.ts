import { env, onEnv } from '../world/env';

/** Wind, rain and night insects, made from filtered noise and two oscillators. Nothing is downloaded. */
export function startSound(): () => void {
  const ac = new AudioContext();
  const master = ac.createGain();
  master.gain.value = 0; master.connect(ac.destination);
  master.gain.setTargetAtTime(0.5, ac.currentTime, 0.8);
  const buf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const noise = (type: BiquadFilterType, f: number, q: number) => {
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
    const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q;
    const g = ac.createGain(); g.gain.value = 0;
    s.connect(b).connect(g).connect(master); s.start(0, Math.random() * 3);
    return { b, g };
  };
  const wind = noise('bandpass', 380, 0.9), rain = noise('highpass', 1900, 0.4), low = noise('lowpass', 160, 0.5);
  // Slow swells keep the wind from sounding like a fan.
  const lfo = ac.createOscillator(), depth = ac.createGain();
  lfo.frequency.value = 0.11; depth.gain.value = 170; lfo.connect(depth).connect(wind.b.frequency); lfo.start();
  // Night: a high tone, chopped quickly and then slowly, like crickets.
  const tone = ac.createOscillator(), chop = ac.createGain(), pulse = ac.createOscillator(), pg = ac.createGain(), night = ac.createGain();
  tone.frequency.value = 4300; chop.gain.value = 0.5; pulse.type = 'square'; pulse.frequency.value = 17; pg.gain.value = 0.5; night.gain.value = 0;
  pulse.connect(pg).connect(chop.gain); tone.connect(chop).connect(night).connect(master); tone.start(); pulse.start();
  const chirp = ac.createOscillator(), cg = ac.createGain();
  chirp.type = 'square'; chirp.frequency.value = 0.7; cg.gain.value = 8.5; chirp.connect(cg).connect(pulse.frequency); chirp.start();
  const set = () => {
    const e = env.a, t = ac.currentTime, to = (g: AudioParam, v: number) => g.setTargetAtTime(v, t, 0.6);
    const w = Math.min(1, e.wind / 50), r = Math.min(1, e.rain / 9);
    to(wind.g.gain, 0.05 + w * 0.7); to(wind.b.frequency, 300 + w * 420); to(low.g.gain, 0.1 + w * 0.3); to(rain.g.gain, r > 0 ? 0.05 + r * 0.3 : 0);
    to(night.gain, e.altitude < -5 && r < 0.1 ? 0.018 : 0);
  };
  set();
  const off = onEnv(set);
  const vis = () => void (document.hidden ? ac.suspend() : ac.resume());
  document.addEventListener('visibilitychange', vis);
  return () => { off(); document.removeEventListener('visibilitychange', vis); master.gain.setTargetAtTime(0, ac.currentTime, 0.15); setTimeout(() => void ac.close(), 700); };
}
