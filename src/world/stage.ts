/** Small bridge between HTML and the canvas. Plain values, read every frame. */
export type Scene = 'now' | 'timeline' | 'breathe' | 'move' | 'globe' | 'alerts' | 'aura' | 'duel';

export const stage = {
  scene: 'now' as Scene,
  /** Where the sun handle sits, 0 to 1 from the top left of the screen. Null lets the camera decide. */
  sun: null as { x: number; y: number } | null,
  /** 0 at the top of Now, 1 once the hero has scrolled away. */
  scroll: 0,
  /** Pointer, -1 to 1, for parallax. */
  px: 0,
  py: 0,
  /** Breathe: forward speed from dragging. */
  thrust: 0,
  /** 0 to 1 share of particles to draw, when a screen wants to override the data. */
  motes: null as number | null,
  /** Duel divider, 0 to 1 across the screen. */
  split: null as number | null,
  /** Overrides how far the picture is raised, share of height. */
  lift: null as number | null,
  /** Globe spin from dragging, radians. */
  spin: { x: 0, y: 0, vx: 0, vy: 0 },
  pins: [] as { lat: number; lon: number; on: boolean }[],
};

/** Rendering budget: 60 fps while something is happening, a slow drift otherwise, nothing when paused. */
let until = 0;
const subs = new Set<() => void>();
export const activity = { until: () => until };
export const onWake = (f: () => void): (() => void) => { subs.add(f); return () => void subs.delete(f); };
export function wake(ms = 1600): void {
  until = Math.max(until, performance.now() + ms);
  subs.forEach((f) => f());
}

interface Stir { x: number; y: number; dx: number; dy: number; life: number }
export const stirs: Stir[] = [];
/** Touch the Sky: called with positions from 0 to 1 (y up) and movement since the last call. */
export function stir(x: number, y: number, dx: number, dy: number): void {
  const last = stirs.at(-1);
  if (last && last.life > 0.75 && Math.hypot(last.x - x, last.y - y) < 0.07) {
    last.x = x; last.y = y; last.dx = last.dx * 0.8 + dx; last.dy = last.dy * 0.8 + dy; last.life = 1;
  } else {
    stirs.push({ x, y, dx, dy, life: 1 });
    if (stirs.length > 6) stirs.shift();
  }
  wake(2600);
}

export const shooting = { t: 0, x: 0, y: 0 };
export function shootingStar(x: number, y: number): void { Object.assign(shooting, { t: 1, x, y }); wake(2000); }

/** Lets the postcard maker read a finished frame. */
export const capture: { frame: (() => HTMLCanvasElement | null) | null } = { frame: null };
export const webgl = { ready: false };
