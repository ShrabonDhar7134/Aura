import * as gl from 'maplibre-gl';
import type { GeoJSONSource, Marker } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { toHex, type Theme } from '../design/palette';
import { bearing, metres, type Spot } from './geo';
import { along } from './route';
import { mapColours, mapStyle, photoFade, type Look } from './style';
import type { AvatarLayer } from './avatar';
import type { ProfileId } from '../engine';
import { playBack } from '../data/tape';
import { SHOWCASE_BUILD } from '../store/store';

gl.setWorkerUrl(workerUrl);
if (SHOWCASE_BUILD) gl.addProtocol('tape', async (r) => { const { data } = await playBack(decodeURIComponent(r.url.slice(7))); return { data: r.type === 'json' ? JSON.parse(new TextDecoder().decode(data)) : data }; });
const lineOf = (l: Spot[]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: l.map((s) => [s.lon, s.lat]) } });
const NONE = { type: 'FeatureCollection' as const, features: [] };

export interface Pin extends Spot { id: string; label: string; short: string; kind: 'you' | 'place' | 'chosen' | 'help'; glyph?: string; onTap?: () => void }

/** The real map: from orbit, down to the street, with a person who walks the real route. */
export class Atlas {
  readonly map: gl.Map;
  private pins = new Map<string, Marker>();
  private avatar: AvatarLayer | null = null;
  private way: Spot[] = [];
  private raf = 0;
  private look: Look = 'drawn';
  private dead = false;
  private seen: [Theme, { altitude: number; azimuth: number }] | null = null;
  private who: ProfileId;
  private calm: boolean;
  onTrip: (share: number, running: boolean) => void = () => {};

  constructor(el: HTMLElement, o: { from: Spot; theme: Theme; sun: { altitude: number; azimuth: number }; who: ProfileId; calm: boolean; fromSpace: boolean; onReady: () => void; onFail: () => void }) {
    this.who = o.who; this.calm = o.calm;
    const style = mapStyle(o.theme);
    style.sources.way = { type: 'geojson', data: NONE }; style.sources.other = { type: 'geojson', data: NONE };
    const space = o.fromSpace && !o.calm;
    this.map = new gl.Map({ container: el, style, ...(SHOWCASE_BUILD && { transformRequest: (url: string) => ({ url: /^https:/.test(url) ? `tape://${encodeURIComponent(url)}` : url }) }), center: [space ? o.from.lon - 28 : o.from.lon, space ? o.from.lat + 6 : o.from.lat], zoom: space ? 1.4 : 13.6, pitch: space ? 0 : 50, maxPitch: 72, attributionControl: false, canvasContextAttributes: { antialias: true }, cooperativeGestures: true, fadeDuration: o.calm ? 0 : 200, locale: { 'Map.Title': 'Map of the way there' } });
    this.map.addControl(new gl.AttributionControl({ compact: true }), 'bottom-left');
    this.map.on('error', () => {});
    this.map.on('moveend', () => this.tidy()); this.map.on('idle', () => this.tidy());
    const late = setTimeout(() => { if (!this.dead && !this.map.isStyleLoaded()) o.onFail(); }, 25_000);
    this.map.once('load', () => {
      clearTimeout(late);
      if (this.dead) return;
      this.recolour(o.theme, o.sun);
      o.onReady();
      // The credits open by themselves, then fold into their (i) button.
      setTimeout(() => el.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show'), 5000);
      void import('./avatar').then((x) => { if (this.dead) return; this.avatar = new x.AvatarLayer(this.who); this.map.addLayer(this.avatar); if (this.seen) this.avatar.light(...this.seen); this.avatar.stand(this.way[0] ?? o.from, 160); });
    });
  }

  recolour(t: Theme, sun?: { altitude: number; azimuth: number }): void {
    const c = mapColours(t), m = this.map, set = (id: string, k: string, v: unknown) => { if (m.getLayer(id)) m.setPaintProperty(id, k as 'fill-color', v as string); };
    set('land', 'background-color', c.land); set('green', 'fill-color', c.green); set('pitch', 'fill-color', c.green); set('sand', 'fill-color', c.sand); set('water', 'fill-color', c.water); set('river', 'line-color', c.water);
    set('road', 'line-color', c.road); set('main', 'line-color', c.main); set('path', 'line-color', c.path); set('rail', 'line-color', c.rail);
    set('built', 'fill-extrusion-color', ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 5], 0, c.wall, 60, c.tall]);
    for (const id of ['names', 'places']) { set(id, 'text-color', c.text); set(id, 'text-halo-color', c.halo); }
    set('way-under', 'line-color', t.dark ? '#081420' : '#ffffff'); set('way-other', 'line-color', t.dark ? '#c9d6df' : '#3f5866');
    set('photo', 'raster-brightness-max', t.dark ? 0.55 : 1); set('earth', 'raster-brightness-max', t.dark ? 0.7 : 1);
    const top = toHex(t.top), hor = toHex(t.horizon);
    m.setSky({ 'sky-color': top, 'horizon-color': hor, 'fog-color': hor, 'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.75, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 1, 9, 0] });
    // The real sun lights the real buildings.
    if (sun) { this.seen = [t, sun]; m.setLight({ anchor: 'map', position: [1.4, sun.azimuth, Math.min(82, Math.max(15, 90 - sun.altitude))], intensity: t.dark ? 0.25 : 0.42, color: toHex(t.sun) }); this.avatar?.light(t, sun); }
  }

  setLook(look: Look): void {
    this.look = look;
    if (this.map.getLayer('photo')) this.map.setPaintProperty('photo', 'raster-opacity', photoFade(look));
    if (this.map.getLayer('built')) this.map.setPaintProperty('built', 'fill-extrusion-opacity', look === 'photo' ? 0.55 : 0.94);
    this.map.setTerrain(look === 'photo' ? { source: 'hills', exaggeration: 1.15 } : null);
  }
  get looking(): Look { return this.look; }

  setPins(pins: Pin[]): void {
    const keep = new Set(pins.map((p) => `${p.id}|${p.kind}`));
    for (const [k, m] of this.pins) if (!keep.has(k)) { m.remove(); this.pins.delete(k); }
    for (const p of pins) {
      const key = `${p.id}|${p.kind}`;
      if (this.pins.has(key)) continue;
      const el = document.createElement(p.onTap ? 'button' : 'div');
      el.className = 'pin'; el.dataset.kind = p.kind;
      if (p.glyph) el.innerHTML = p.glyph;
      if (p.short) { const s = document.createElement('span'); s.textContent = p.short; el.append(s); }
      el.setAttribute('aria-label', p.label);
      if (!p.onTap) el.setAttribute('role', 'img'); else el.addEventListener('click', (e) => { e.stopPropagation(); p.onTap!(); });
      this.pins.set(key, new gl.Marker({ element: el, anchor: p.kind === 'chosen' || p.kind === 'place' ? 'bottom' : 'center', opacityWhenCovered: '0' }).setLngLat([p.lon, p.lat]).addTo(this.map));
    }
    this.tidy();
  }

  /** Labels never pile up: the chosen place first, then you, then the nearest neighbours that fit. */
  private tidy(): void {
    const rank = { chosen: 0, you: 1, place: 2, help: 3 } as Record<string, number>, taken: [number, number, number, number][] = [], low = this.map.getZoom() < 13.8;
    for (const [k, m] of [...this.pins].sort((a, b) => rank[a[0].split('|').at(-1)!]! - rank[b[0].split('|').at(-1)!]!)) {
      const el = m.getElement(), kind = k.split('|').at(-1)!, p = this.map.project(m.getLngLat()), w = el.offsetWidth / 2 + 3, h = el.offsetHeight, r: [number, number, number, number] = kind === 'you' || kind === 'help' ? [p.x - w, p.y - h / 2, p.x + w, p.y + h / 2] : [p.x - w, p.y - h, p.x + w, p.y];
      const off = kind === 'help' && low || kind !== 'chosen' && taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1]);
      el.toggleAttribute('data-off', off);
      if (!off && kind !== 'you') taken.push(r);
    }
  }

  setWay(way: Spot[] | null, other: Spot[] | null): void {
    this.halt();
    this.way = way ?? [];
    const put = (id: string, l: Spot[] | null) => (this.map.getSource(id) as GeoJSONSource | undefined)?.setData(l?.length ? lineOf(l) : NONE);
    put('way', way); put('other', other);
    if (way?.length) this.avatar?.stand(way[0]!, along(way, 0).heading);
  }

  private pad() { const { clientWidth: w, clientHeight: h } = this.map.getContainer(); return { top: Math.min(150, h * 0.34), bottom: h * 0.12, left: w * 0.14, right: w * 0.14 }; }

  /** Shows the whole way, tilted, with north turned so you look along it. */
  frame(a: Spot, b: Spot, slow = false): void {
    const box = new gl.LngLatBounds([a.lon, a.lat], [a.lon, a.lat]);
    for (const s of [a, b, ...this.way]) box.extend([s.lon, s.lat]);
    const turn = bearing(a, b), cam = this.map.cameraForBounds(box, { padding: this.pad(), bearing: turn, pitch: 56, maxZoom: 16.4 });
    if (!cam) return;
    this.map.stop();
    if (this.calm) this.map.jumpTo({ ...cam, pitch: 50 });
    else this.map.flyTo({ ...cam, pitch: 58, duration: slow ? 7200 : 2600, curve: slow ? 1.55 : 1.3, essential: true });
  }
  /** Out to orbit first, then down. */
  fromSpace(a: Spot, b: Spot): void {
    if (this.calm) { this.frame(a, b); return; }
    this.halt();
    this.map.easeTo({ center: [a.lon - 20, a.lat + 5], zoom: 1.4, pitch: 0, bearing: 0, duration: 2400, essential: true });
    this.map.once('moveend', () => { if (!this.dead) setTimeout(() => this.frame(a, b, true), 350); });
  }
  /** Circles slowly around one spot, close to the ground. */
  visit(b: Spot): void {
    this.halt();
    const t = { center: [b.lon, b.lat] as [number, number], zoom: this.look === 'photo' ? 14.6 : 16.6, pitch: 62, bearing: this.map.getBearing() + 40 };
    this.map.stop();
    if (this.calm) this.map.jumpTo(t); else this.map.flyTo({ ...t, duration: 2600, essential: true });
  }

  /** Follow the character along the real route, faster than life, about 20 seconds whatever the length. */
  travel(from = 0): void {
    if (this.way.length < 2) return;
    this.halt();
    const way = this.way, len = way.slice(1).reduce((s, p, i) => s + metres(way[i]!, p), 0), secs = Math.min(34, Math.max(14, len / 130));
    let share = from, last = performance.now(), turn = along(way, from).heading;
    this.avatar?.go(true);
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      share = Math.min(1, share + dt / secs);
      const { at, heading } = along(way, share), aim = along(way, Math.min(1, share + 0.03)).heading;
      turn += ((((aim - turn) % 360) + 540) % 360 - 180) * Math.min(1, dt * 1.6);
      this.avatar?.stand(at, heading);
      if (!this.calm) this.map.jumpTo({ center: [at.lon, at.lat], zoom: this.map.getZoom() + ((this.look === 'photo' ? 14.3 : 16.7) - this.map.getZoom()) * Math.min(1, dt * 1.5), pitch: this.map.getPitch() + (64 - this.map.getPitch()) * Math.min(1, dt * 1.5), bearing: turn });
      this.onTrip(share, share < 1);
      if (share >= 1) { this.raf = 0; this.avatar?.arrive(); this.map.triggerRepaint(); return; }
      this.raf = requestAnimationFrame(step);
    };
    if (this.calm) { const { at, heading } = along(way, 1); this.avatar?.stand(at, heading); this.avatar?.go(false); this.onTrip(1, false); this.map.triggerRepaint(); return; }
    this.raf = requestAnimationFrame(step);
  }
  halt(): void { if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; this.onTrip(0, false); } this.avatar?.go(false); }
  setWho(who: ProfileId): void { this.who = who; this.avatar?.setWho(who); }
  destroy(): void { this.dead = true; cancelAnimationFrame(this.raf); this.pins.forEach((m) => m.remove()); this.map.remove(); }
}
