import type { FindId } from '../data/finds';
import { wake } from './stage';

/** The bridge between taps in the page and things in the city. No 3D code in here, so every screen can import it cheaply. */
export interface Toys { rain?: number; wind?: number; cloud?: number; visibility?: number }

export const toybox = {
  /** Weather being played with. It changes the picture only, never the forecast or the advice. */
  weather: {} as Toys,
  /** Finds what is under a point in CSS pixels. With `touch` it also makes it react. Set by the 3D city. */
  pick: null as null | ((x: number, y: number, touch: boolean) => FindId | null),
  /** Makes one of a kind react without a tap, and says where it is on screen. */
  show: null as null | ((id: FindId) => { x: number; y: number; /** Where it is by the time the camera has arrived. */ now?: () => { x: number; y: number; below: boolean } }),
  filming: false,
  /** Asks the canvas for a picture. */
  photo: null as null | (() => HTMLCanvasElement),
  /** Free camera of the Explore screen: angles in radians, distance and the point being looked at. */
  orbit: { az: 0.18, el: 0.2, far: 50, x: 1, y: 3, z: 1 },
};
export const HOME = { az: 0.18, el: 0.2, far: 50, x: 1, y: 3, z: 1 };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export function orbitBy(az: number, el: number, zoom = 1): void {
  const o = toybox.orbit;
  o.az += az; o.el = clamp(o.el + el, 0.05, 1.25); o.far = clamp(o.far * zoom, 11, 78);
  wake(900);
}
export function lookAt(x: number, y: number, z: number, far = 17): void {
  const o = toybox.orbit;
  Object.assign(o, { x, y: Math.max(1.2, y), z, far, el: y > 6 ? 0.08 : 0.3 });
  wake(2600);
}
export function resetOrbit(): void { Object.assign(toybox.orbit, HOME); wake(1500); }

type Fn = () => void;
const subs = new Set<Fn>();
export const onToys = (f: Fn): (() => void) => { subs.add(f); return () => void subs.delete(f); };
export function setToys(t: Toys): void { toybox.weather = t; subs.forEach((f) => f()); wake(3000); }

/** Things only a person can start. Set by the 3D city. */
export const toys = { firework: null as null | (() => void), lanterns: null as null | (() => void) };
