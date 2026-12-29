import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry, ShaderMaterial } from 'three';
import { HEAD, U } from './uniforms';

const frag = /* glsl */ `
  ${HEAD}
  uniform vec4 uStir[6], uMoon, uStar;
  uniform float uSunR, uRainbow; uniform int uOct;
  varying vec2 vUv;
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float a = .5, s = 0.; for (int k = 0; k < 5; k++) { if (k >= uOct) break; s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
  void main() {
    int i = gl_FragCoord.x > uSplit ? 1 : 0;
    vec2 uv = vUv; float asp = uRes.x / uRes.y; vec2 q = vec2(uv.x * asp, uv.y);
    float hz = uHorizon;
    // Heat makes the air near the ground waver.
    float low = smoothstep(.22, 0., abs(uv.y - hz));
    uv.y += uHeat[i] * low * .006 * sin(uv.x * 60. + uT * 2.2 + sin(uv.y * 90.));
    float pos = clamp((1. - uv.y) / max(.05, 1. - hz), 0., 1.);
    vec3 col = mix(uTop[i], uHor[i], pos * pos);
    if (uv.y < hz) col = mix(uHor[i], mix(uHor[i], uTop[i], .55), smoothstep(0., .9, (hz - uv.y) / hz));

    vec2 sp = vec2(uSunP[i].x * asp, uSunP[i].y);
    float sd = distance(q, sp), up = smoothstep(.0, .1, uv.y - hz + .04);
    // Fingers bend the sky: each stir drags the cloud field with it and swirls it.
    vec2 w = vec2(0.); float churn = 0.;
    for (int k = 0; k < 6; k++) { vec4 s = uStir[k]; vec2 d = q - s.xy; float g = exp(-dot(d, d) * 26.); w += (s.zw + vec2(-d.y, d.x) * length(s.zw) * 5.) * g; churn += length(s.zw) * g; }
    float persp = 1. / (.34 + max(0., uv.y - hz) * 1.7);
    vec2 cp = vec2((q.x - asp * .5) * persp * 1.5, persp * 2.4) + uDrift - w * 1.8;
    float n = fbm(cp + .55 * fbm(cp * 1.7 + uT * .012));
    float cov = mix(.74, .2, uCloud[i]);
    float c = smoothstep(cov, cov + mix(.16, .42, uCloud[i]), n + churn * .22) * up;
    float body = fbm(cp * 2.1 + 3.7);
    vec3 cc = mix(uCloudC[i], uTop[i], (1. - uCloud[i] * .3) * smoothstep(.3, .75, body) * .4);
    cc += uSunC[i] * .22 * exp(-sd * 3.2) * uSunOn[i];
    col = mix(col, cc, c * mix(.55, .9, uCloud[i]) * (1. - uHaze[i] * .75));

    // Sun: humidity and haze soften its edge.
    float soft = mix(.0025, .03, max(uHaze[i], smoothstep(.6, 1., uHum[i]) * .35));
    float veil = 1. - c * .85 * uCloud[i];
    col += uSunC[i] * (.34 * exp(-sd * mix(6.5, 3., uHaze[i])) + .22 * exp(-sd * 20.)) * uSunOn[i] * mix(1., .35, uWet[i]) * veil;
    col = mix(col, uSunC[i], smoothstep(uSunR + soft, uSunR - soft * .4, sd) * uSunOn[i] * mix(1., .25, uWet[i]) * mix(1., veil, .7));

    // Night: stars, and a moon showing tonight's real phase.
    float nt = max(uNight[i], uSpace);
    if (nt > .01) {
      vec2 g = q * mix(70., 46., uSpace), id = floor(g); float r = hash(id);
      vec2 off = (vec2(hash(id + 3.1), hash(id + 7.7)) - .5) * .7;
      float star = smoothstep(.09 * r, 0., length(fract(g) - .5 - off)) * step(mix(.95, .86, uSpace), r);
      col += star * nt * (.35 + .65 * r) * (1. - c) * (1. - uHaze[i]) * smoothstep(hz - uSpace, hz + .25, uv.y) * vec3(.85, .95, 1.);
      vec2 m = q - vec2(uMoon.x * asp, uMoon.y);
      float disc = smoothstep(.0225, .021, length(m)), shade = smoothstep(.0245, .0225, length(m - vec2(uMoon.z, .0)));
      col = mix(col, vec3(.93, .95, .9), disc * (1. - shade * uMoon.w) * uNight[i] * (1. - uSpace) * (1. - c * .8));
      if (uStar.w > 0.) { vec2 a = q - vec2(uStar.x * asp, uStar.y); vec2 dir = normalize(vec2(.86, -.5)); float t = 1. - uStar.w;
        float al = dot(a, dir) - t * .55, ac = abs(dot(a, vec2(-dir.y, dir.x)));
        col += smoothstep(.0022, 0., ac) * smoothstep(-.16, 0., al) * step(al, 0.) * uStar.w * 1.2; }
    }
    // A rainbow only where physics allows one: sun low, rain falling, sky not closed.
    if (uRainbow > .01) { float rr = (length(q - vec2((1. - uSunP[0].x) * asp, hz - .16)) - .44) / .055;
      if (rr > 0. && rr < 1.) { vec3 bow = clamp(abs(mod((1. - rr) * .78 * 6. + vec3(0, 4, 2), 6.) - 3.) - 1., 0., 1.); col = mix(col, bow * .5 + col * .62, sin(rr * 3.1416) * .5 * uRainbow * up); } }

    col = mix(col, vec3(.004, .035, .045), uSpace * (1. - .0 * uv.y));
    col += (hash(gl_FragCoord.xy + fract(uT)) - .5) * .02;
    gl_FragColor = vec4(col, 1.);
  }
`;

export function Sky() {
  const [geo, mat] = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    return [g, new ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, .9999, 1.); }', fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false })];
  }, []);
  return <mesh geometry={geo} material={mat} renderOrder={-10} frustumCulled={false} />;
}
