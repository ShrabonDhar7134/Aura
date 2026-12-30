import { Color, Vector2, Vector3, Vector4 } from 'three';

const two = <T,>(f: () => T): [T, T] => [f(), f()];

/** Every material shares this one object. Index 0 is the main city, 1 is the City Duel rival. */
export const U = {
  uT: { value: 0 },
  uRes: { value: new Vector2(1, 1) },
  /** Pixel column where the second sky starts. */
  uSplit: { value: 1e6 },
  /** Accumulated cloud travel. */
  uDrift: { value: new Vector2() },
  /** Extra push from Touch the Sky. */
  uGust: { value: new Vector2() },
  uStir: { value: Array.from({ length: 6 }, () => new Vector4(0, 0, 0, 0)) },
  uHorizon: { value: 0.4 },
  uSpace: { value: 0 },
  uOct: { value: 4 },
  uSunR: { value: 0.02 },
  uMoon: { value: new Vector4(0.8, 0.7, 0.3, 0) },
  uStar: { value: new Vector4(0, 0, 0, 0) },
  uRainbow: { value: 0 },
  uTop: { value: two(() => new Color()) },
  uHor: { value: two(() => new Color()) },
  uSunC: { value: two(() => new Color()) },
  uCloudC: { value: two(() => new Color()) },
  uSunP: { value: two(() => new Vector2(0.5, 0.5)) },
  uSunOn: { value: [1, 1] },
  uCloud: { value: [0, 0] },
  uWet: { value: [0, 0] },
  uHaze: { value: [0, 0] },
  uNight: { value: [0, 0] },
  uHum: { value: [0.5, 0.5] },
  uHeat: { value: [0, 0] },
  uFogD: { value: [0.004, 0.004] },
  uFogBase: { value: 40 },
  /** Direction towards the light, in world space. */
  uLight: { value: two(() => new Vector3(0, 1, 0)) },
  uLightC: { value: two(() => new Color()) },
  uAmbC: { value: two(() => new Color()) },
  uGndC: { value: two(() => new Color()) },
  uWindV: { value: two(() => new Vector2(1, 0)) },
  uRainAmt: { value: [0, 0] },
  uMotes: { value: 0 },
  uFly: { value: 0 },
  /** Ripples from touches: x, z, seconds since, strength. */
  uPulse: { value: Array.from({ length: 4 }, () => new Vector4(0, 0, 99, 0)) },
};

export const HEAD = /* glsl */ `
  uniform float uT, uSplit, uHorizon, uSpace, uFogBase, uMotes, uFly;
  uniform vec2 uRes, uDrift, uGust;
  uniform vec3 uTop[2], uHor[2], uSunC[2], uCloudC[2], uLight[2];
  uniform vec2 uSunP[2], uWindV[2];
  uniform float uSunOn[2], uCloud[2], uWet[2], uHaze[2], uNight[2], uHum[2], uHeat[2], uFogD[2], uRainAmt[2];
  uniform vec4 uPulse[4];
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float shoreZ(float x) { return 5.2 + 2.3 * sin(x * 0.16 + 0.5) + 0.07 * x; }
  vec3 mistOf(int i) { return mix(uHor[i], uTop[i], 0.12); }
`;
