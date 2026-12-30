import type { City } from '../data/types';
import { useStore } from './store';

/** Goes to a city. */
export function openCity(c: City): void { void useStore.getState().loadCity(c); }
