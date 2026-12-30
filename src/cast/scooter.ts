import { BoxGeometry, CapsuleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry } from 'three';
import type { Actor } from './actor';

/** A small scooter for the rider, made of simple solids. */
export function scooter(): Group {
  const g = new Group(), paint = new MeshStandardMaterial({ color: '#1fa7a0', roughness: 0.28 }), dark = new MeshStandardMaterial({ color: '#1d2026', roughness: 0.6 }), steel = new MeshStandardMaterial({ color: '#c9ced4', roughness: 0.25, metalness: 0.7 });
  const add = (geo: ConstructorParameters<typeof Mesh>[0], m: MeshStandardMaterial, x: number, y: number, z: number, rx = 0, rz = 0) => { const o = new Mesh(geo, m); o.castShadow = true; o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  for (const z of [-0.46, 0.62]) { add(new TorusGeometry(0.17, 0.055, 14, 28), dark, 0, 0.22, z).rotation.y = Math.PI / 2; add(new CylinderGeometry(0.10, 0.10, 0.07, 20), steel, 0, 0.22, z, 0, Math.PI / 2); }
  add(new CapsuleGeometry(0.17, 0.44, 8, 18), paint, 0, 0.52, -0.33, Math.PI / 2); add(new BoxGeometry(0.30, 0.05, 0.50), dark, 0, 0.26, 0.10); add(new CapsuleGeometry(0.12, 0.42, 8, 16), dark, 0, 0.70, -0.28, Math.PI / 2);
  add(new CapsuleGeometry(0.15, 0.36, 8, 16), paint, 0, 0.56, 0.42, -0.24).scale.set(1.15, 1, 0.38); add(new CylinderGeometry(0.026, 0.026, 0.74, 12), steel, 0, 0.77, 0.45, -0.24); add(new CapsuleGeometry(0.022, 0.52, 6, 12), dark, 0, 1.12, 0.35, 0, Math.PI / 2); add(new CylinderGeometry(0.075, 0.075, 0.05, 20), steel, 0, 0.98, 0.47, Math.PI / 2 - 0.24);
  return g;
}
/** Sits on the scooter with both hands on the bar. */
export const ride = (b: Actor['bones']) => {
  b.hips!.position.set(0, 0.80, -0.20);
  for (const [s, k] of [['.l', 1], ['.r', -1]] as const) { b[`upperarm${s}`]!.rotation.set(0.0, 0, 0); b[`upperarm${s}`]!.rotation.set(1.05, 0, -k * 2.75, 'ZXY'); b[`lowerarm${s}`]!.rotation.set(0.75, 0, 0); }
};
