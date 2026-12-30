import type { FindId } from '../data/finds';
import { useStore } from '../store/store';

/** Short notes for touches, only when sound is already on. Each kind of thing has its own few notes. */
const NOTES: Partial<Record<FindId, [OscillatorType, number[], number]>> = {
  tower: ['triangle', [262, 330, 392, 523], 0.07], boat: ['sawtooth', [116, 116], 0.34], tram: ['sine', [988, 784], 0.12], car: ['square', [392, 392], 0.09], lighthouse: ['sine', [147, 110], 0.4], wheel: ['triangle', [523, 659, 784, 1047, 784], 0.1],
  gull: ['sine', [1480, 1180, 1480], 0.09], dolphin: ['sine', [900, 1500, 1100], 0.08], firework: ['triangle', [196, 98], 0.12], lantern: ['sine', [587, 880], 0.24], visitor: ['sine', [440, 554, 440, 370], 0.16], cloud: ['sine', [330, 247], 0.18], sun: ['triangle', [523, 784, 1047], 0.09],
};
let ac: AudioContext | null = null;
export function blip(id: FindId): void {
  navigator.vibrate?.(6);
  if (!useStore.getState().sound) return;
  ac ??= new AudioContext();
  const [type, notes, gap] = NOTES[id] ?? ['sine', [659, 880], 0.09];
  notes.forEach((f, i) => {
    const o = ac!.createOscillator(), g = ac!.createGain(), t = ac!.currentTime + i * gap;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(type === 'sawtooth' || type === 'square' ? 0.035 : 0.1, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + gap * 2.2 + 0.1);
    o.connect(g).connect(ac!.destination); o.start(t); o.stop(t + gap * 2.4 + 0.15);
  });
}
