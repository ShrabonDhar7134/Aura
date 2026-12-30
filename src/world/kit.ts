import { MeshLambertMaterial } from 'three';
import { HEAD, U } from './uniforms';

/** Fading reactions, 1 at the moment of touch. The still parts of the city read these too. */
export const kick = { sun: 0, lighthouse: 0, turbine: 0, boats: [0, 0, 0, 0], turns: [0, 0, 0, 0], wheel: 0, tram: 0, balloon: 0, gull: 0, visitor: 0, moon: 0 };

export const rnd = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
export const shoreZ = (x: number) => 5.2 + 2.3 * Math.sin(x * 0.16 + 0.5) + 0.07 * x;

/** Adds the shared sky lighting, mist, lit windows, wet surfaces and the duel split to a standard material. */
export function skyLit(kind: 'building' | 'ground' | 'tree' | 'plain'): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color: 0xffffff });
  m.defines = { [`K_${kind.toUpperCase()}`]: '' };
  m.customProgramCacheKey = () => kind;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${HEAD}\nvarying vec3 vW, vN; varying float vR;`)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec3 transformed = position;
        #ifdef USE_INSTANCING
          vec4 base = instanceMatrix * vec4(0., 0., 0., 1.); vR = hash(base.xz * .37 + 1.7);
          #ifdef K_TREE
            float bend = position.y * position.y * .05 * (.4 + length(uWindV[0]) * .5);
            transformed.xz += (normalize(uWindV[0] + 1e-4) * (1. + .5 * sin(uT * (1.4 + vR) + vR * 9.)) + uGust * 2.) * bend;
          #endif
        #else
          vR = 0.;
        #endif
        #if defined(K_BUILDING) || defined(K_TREE)
          // A touch travels outwards and everything it passes gives a small hop.
          float hop = 0.;
          for (int k = 0; k < 4; k++) { float far = distance(base.xz, uPulse[k].xy), q = uPulse[k].z - far * .055; if (q > 0.) hop += sin(q * 12.) * exp(-q * 3.4 - far * .2) * uPulse[k].w; }
          transformed.y *= 1. + hop * .34; transformed.xz *= 1. - hop * .13;
        #endif`)
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        vec4 wp = vec4(transformed, 1.); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * (wn / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
        #endif
        vW = wp.xyz; vN = normalize(wn);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}\nuniform vec3 uLightC[2], uAmbC[2], uGndC[2]; varying vec3 vW, vN; varying float vR;
        vec3 toLin(vec3 c) { return pow(max(c, 0.), vec3(2.2)); }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        int si = gl_FragCoord.x > uSplit ? 1 : 0;
        #ifdef K_GROUND
          float d = shoreZ(vW.x) - vW.z;
          vec3 sand = vec3(.62, .48, .30), soil = vec3(.42, .45, .38), road = vec3(.2, .22, .24);
          vec3 g = mix(sand, soil, smoothstep(1.5, 1.9, d));
          g = mix(g, road, smoothstep(.03, 0., abs(d - 2.35) - .22));
          if (d > 2.9) { vec2 r = abs(fract(vec2(vW.x, vW.z) / 2.4 + .5) - .5) * 2.4; g = mix(g, road, smoothstep(.02, 0., min(r.x, r.y) - .2)); }
          if (vN.y < .5) { float y = vW.y + .22 * sin(vW.x * .55 + vW.z * .8) + .1 * sin(vW.x * 1.7); float b = floor((y + 6.) * 1.15);
            g = mix(vec3(.60, .47, .36), vec3(.24, .23, .25), fract(b * .37)); g *= .9 + .2 * hash(floor(vW.xy * vec2(9., 14.))); }
          diffuseColor.rgb = g;
        #endif
        diffuseColor.rgb *= 1. - .42 * uWet[si];`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        if (si == 1) { float nl = max(0., dot(vN, uLight[1])); outgoingLight = diffuseColor.rgb * (uLightC[1] * nl + mix(uGndC[1], uAmbC[1], vN.y * .5 + .5)); }
        #ifdef K_BUILDING
          if (abs(vN.y) < .5) {
            vec2 f = vec2(abs(vN.x) > .5 ? vW.z : vW.x, vW.y) * vec2(3.4, 3.);
            vec2 c = floor(f), e = fract(f); float r = hash(c + floor(vR * 97.));
            float pane = step(.24, e.x) * step(e.x, .76) * step(.28, e.y) * step(e.y, .78);
            float on = step(1. - (.5 * uNight[si] + .12 * uWet[si]), r);
            vec3 glow = mix(vec3(1., .62, .26), vec3(1., .82, .55), hash(c.yx));
            outgoingLight = mix(outgoingLight, outgoingLight * .72, pane * (1. - uNight[si]) * .6);
            outgoingLight += pane * on * glow * (.95 * uNight[si] + .2 * uWet[si]);
            float ring = 0.;
            for (int k = 0; k < 4; k++) { float q = uPulse[k].z * 9. - distance(vW.xz, uPulse[k].xy) - (vW.y * .4); ring += exp(-q * q * .16) * exp(-uPulse[k].z * .9) * uPulse[k].w; }
            outgoingLight += pane * glow * min(1., ring) * (1. - on * uNight[si]);
          }
        #endif
        float dist = length(vW - cameraPosition);
        float mist = 1. - exp(-max(0., dist - uFogBase) * uFogD[si] * mix(1.25, .55, smoothstep(0., 9., vW.y)));
        outgoingLight = mix(outgoingLight, toLin(mistOf(si)), clamp(mist, 0., .96) * (1. - uSpace));
        #include <opaque_fragment>`);
  };
  return m;
}

