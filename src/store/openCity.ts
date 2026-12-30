import { SAMPLES } from '../data/demos';
import type { City } from '../data/types';
import { SHOWCASE_BUILD, useStore } from './store';

/** Goes to a city. In the offline preview every city is a labelled sample. */
export function openCity(c: City): void {
  const s = useStore.getState();
  const sample = SAMPLES.find((x) => x.city!.id === c.id);
  if (SHOWCASE_BUILD) s.loadDemo(sample ? sample.id : 'clear-dawn'); else void s.loadCity(c);
}
