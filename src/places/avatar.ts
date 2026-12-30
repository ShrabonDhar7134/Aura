import type { CustomLayerInterface, CustomRenderMethodInput, Map as GlMap } from 'maplibre-gl';
import { MercatorCoordinate } from 'maplibre-gl';
import { AmbientLight, Camera, CircleGeometry, DirectionalLight, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, Scene, SRGBColorSpace, WebGLRenderer } from 'three';
import { loadActor, type Actor, type CastId, type ClipId } from '../cast/actor';
import { ride, scooter } from '../cast/scooter';
import type { ProfileId } from '../engine';
import type { Theme } from '../design/palette';
import type { Spot } from './geo';

const PX = 104;
const GOES: Record<ProfileId, ClipId> = { runner: 'run', asthma: 'walk', parent: 'walk', commuter: 'walk', rider: 'sit', worker: 'walk', gardener: 'walk', photographer: 'walk' };
export const ARRIVES: Record<ProfileId, ClipId> = { runner: 'cheer', asthma: 'wave', parent: 'wave', commuter: 'wave', rider: 'sit', worker: 'wave', gardener: 'cheer', photographer: 'wave' };

export class AvatarLayer implements CustomLayerInterface {
  readonly id = 'avatar'; readonly type = 'custom' as const; readonly renderingMode = '3d' as const;
  private map: GlMap | null = null;
  private renderer: WebGLRenderer | null = null;
  private scene = new Scene();
  private camera = new Camera();
  private hold = new Group();
  private actor: Actor | null = null;
  private kid: Actor | null = null;
  private at: Spot | null = null;
  private heading = 0;
  private moving = false;
  private last = 0;
  private sun = new DirectionalLight('#fff2dc', 3);
  private sky = new HemisphereLight('#dcefff', '#a99a80', 1.7);
  private rest = 0;

  private who: ProfileId;
  constructor(who: ProfileId) { this.who = who; }

  onAdd(map: GlMap, gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    this.map = map;
    this.renderer = new WebGLRenderer({ canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true });
    this.renderer.autoClear = false; this.renderer.outputColorSpace = SRGBColorSpace;
    const shade = new Mesh(new CircleGeometry(0.4, 40), new MeshBasicMaterial({ color: '#0b1620', transparent: true, opacity: 0.24, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.y = 0.02;
    this.sun.position.set(2, 4, 2);
    this.hold.add(shade);
    this.scene.add(this.hold, this.sun, this.sky, new AmbientLight('#ffffff', 0.25));
    void this.dress();
  }
  onRemove(): void { this.actor?.dispose(); this.kid?.dispose(); this.renderer = null; this.map = null; }
  private async dress(): Promise<void> {
    const who = this.who, [a, k] = await Promise.all([loadActor(who as CastId), who === 'parent' ? loadActor('child') : null]).catch(() => [null, null] as const);
    if (!a || who !== this.who || !this.map) return;
    for (const o of [...this.hold.children].slice(1)) this.hold.remove(o);
    this.actor?.dispose(); this.kid?.dispose();
    this.actor = a; this.kid = k;
    this.hold.add(a.root);
    if (k) { a.root.position.x = 0.32; k.root.position.set(-0.36, 0, 0.12); this.hold.add(k.root); }
    if (who === 'rider') { this.hold.add(scooter()); a.pose = ride; }
    this.go(this.moving);
  }
  setWho(w: ProfileId): void { if (w !== this.who) { this.who = w; void this.dress(); } }
  light(t: Theme, s: { altitude: number; azimuth: number }): void {
    const az = (s.azimuth * Math.PI) / 180, up = Math.max(0.35, Math.sin((Math.max(8, s.altitude) * Math.PI) / 180));
    // Three's scene here is east, up, south.
    this.sun.position.set(Math.sin(az), up, -Math.cos(az)); this.sun.intensity = t.dark ? 1.1 : 3; this.sun.color.set(t.dark ? '#bcd0ff' : s.altitude < 14 ? '#ffc98a' : '#fff2dc'); this.sky.intensity = t.dark ? 1.35 : 1.7;
    this.map?.triggerRepaint();
  }
  stand(at: Spot, heading: number): void { this.at = at; this.heading = heading; this.map?.triggerRepaint(); }
  go(on: boolean): void { this.moving = on; const c: ClipId = this.who === 'rider' ? 'sit' : on ? GOES[this.who] : 'idle'; this.actor?.play(c); this.kid?.play(on ? 'run' : 'idle'); this.rest = performance.now() + 5000; this.map?.triggerRepaint(); }
  arrive(): void { this.moving = false; this.actor?.play(ARRIVES[this.who]); this.kid?.play('cheer'); this.rest = performance.now() + 6000; this.map?.triggerRepaint(); }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, o: CustomRenderMethodInput): void {
    const { map, renderer, at, actor } = this;
    if (!map || !renderer || !at || !actor || map.getZoom() < 10.5) return;
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    actor.update(dt); this.kid?.update(dt);
    const lat = (at.lat * Math.PI) / 180, mpp = (40_075_016.7 * Math.cos(lat)) / (512 * 2 ** map.getZoom()), size = Math.max(1, (PX * mpp) / 1.9);
    const ground = map.queryTerrainElevation([at.lon, at.lat]) ?? 0, m = MercatorCoordinate.fromLngLat([at.lon, at.lat], ground), k = m.meterInMercatorCoordinateUnits() * size;
    this.hold.rotation.y = Math.PI - (this.heading * Math.PI) / 180;
    const world = new Matrix4().makeTranslation(m.x, m.y, m.z ?? 0).scale({ x: k, y: -k, z: k } as never).multiply(new Matrix4().makeRotationX(Math.PI / 2));
    this.camera.projectionMatrix = new Matrix4().fromArray(o.defaultProjectionData.mainMatrix as unknown as number[]).multiply(world);
    renderer.resetState();
    renderer.clearDepth(); // Never hidden behind a wall: this is you.
    renderer.render(this.scene, this.camera);
    renderer.resetState();
    if (this.moving || now < this.rest) map.triggerRepaint();
  }
}
