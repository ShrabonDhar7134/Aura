import { Canvas, useThree } from '@react-three/fiber';
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { BasicShadowMap, NoToneMapping, PCFShadowMap } from 'three';
import { useStore, type Quality } from '../store/store';
import { isCalm } from '../store/time';
import { onEnv } from './env';
import { Rig } from './Rig';
import { activity, capture, onWake, wake, webgl } from './stage';
import css from './World.module.css';

type Tier = 'low' | 'medium' | 'high';
const TIERS: Record<Tier, { dpr: number; shadow: number }> = { low: { dpr: 0.85, shadow: 0 }, medium: { dpr: 1.25, shadow: 1024 }, high: { dpr: 1.75, shadow: 2048 } };
const ORDER: Tier[] = ['low', 'medium', 'high'];

function firstGuess(): Tier {
  const small = Math.min(innerWidth, innerHeight) < 700;
  const cores = navigator.hardwareConcurrency || 4;
  return cores <= 4 ? 'low' : small ? 'medium' : 'high';
}

/** Draws only when needed and measures itself: slow frames step the quality down, long smooth spells step it up once. */
function Pulse({ onTier }: { onTier: (step: -1 | 1) => void }) {
  const { gl, scene, camera, invalidate } = useThree();
  useEffect(() => {
    let raf = 0, last = 0, busy: number[] = [], judged = performance.now() + 2500, ups = 0;
    const loop = (t: number) => {
      const s = useStore.getState();
      const active = t < activity.until();
      const asleep = document.hidden || (!active && (s.paused || isCalm()));
      if (asleep) { raf = 0; last = 0; busy = []; return; }
      raf = requestAnimationFrame(loop);
      // Left alone, the sky drifts at a reduced rate. Rain needs a little more to read as rain.
      const gap = active ? 0 : (s.weather?.hours[s.hour]?.rain ?? 0) > 0.2 ? 30 : 46;
      if (last && t - last < gap) return;
      if (last && active) busy.push(t - last);
      last = t;
      invalidate();
      if (busy.length >= 50 && t > judged) {
        const mid = [...busy].sort((a, b) => a - b)[25]!;
        busy = []; judged = t + 1500;
        if (mid > 27) onTier(-1);
        else if (mid < 17.5 && ups++ === 5) onTier(1);
      }
    };
    const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } };
    const offs = [onWake(start), onEnv(() => wake(700)), useStore.subscribe((s, p) => { if (s.paused !== p.paused) wake(300); })];
    const vis = () => { if (!document.hidden) wake(500); };
    document.addEventListener('visibilitychange', vis);
    capture.frame = () => { gl.render(scene, camera); return gl.domElement; };
    webgl.ready = true;
    wake(6000);
    return () => { offs.forEach((f) => f()); document.removeEventListener('visibilitychange', vis); cancelAnimationFrame(raf); capture.frame = null; webgl.ready = false; };
  }, [gl, scene, camera, invalidate, onTier]);
  return null;
}

class Guard extends Component<{ onFail: () => void; children: ReactNode }, { bad: boolean }> {
  override state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  override componentDidCatch() { this.props.onFail(); }
  override render() { return this.state.bad ? null : this.props.children; }
}

export default function World({ onFail }: { onFail: () => void }) {
  const quality = useStore((s) => s.quality) as Exclude<Quality, 'off'>;
  const [auto, setAuto] = useState<Tier>(firstGuess);
  const [shown, setShown] = useState(false);
  const step = useRef((d: -1 | 1) => setAuto((t) => ORDER[Math.min(2, Math.max(0, ORDER.indexOf(t) + d))]!));
  const tier = quality === 'auto' ? auto : quality;
  const { dpr, shadow } = TIERS[tier];
  return (
    <Guard onFail={onFail}>
      <Canvas
        className={css.canvas} data-shown={shown || undefined} data-tier={tier} aria-hidden="true" frameloop="demand"
        dpr={Math.min(dpr, (window.devicePixelRatio || 1) * (tier === 'low' ? 0.85 : 1))}
        shadows={shadow ? { type: tier === 'high' ? PCFShadowMap : BasicShadowMap, enabled: true, autoUpdate: false } : false}
        gl={{ antialias: tier !== 'low', powerPreference: 'high-performance', alpha: false, stencil: false }}
        camera={{ position: [0, 7, 60], fov: 32 }}
        onCreated={({ gl }) => {
          gl.toneMapping = NoToneMapping;
          gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onFail(); });
          requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
        }}
      >
        <ShadowSize size={shadow} />
        <Rig key={shadow ? 'lit' : 'flat'} />
        <Pulse onTier={step.current} />
      </Canvas>
    </Guard>
  );
}

function ShadowSize({ size }: { size: number }) {
  const { scene, gl } = useThree();
  useEffect(() => {
    scene.traverse((o) => {
      const l = o as typeof o & { isDirectionalLight?: boolean; shadow?: { mapSize: { set: (a: number, b: number) => void }; map: { dispose: () => void } | null } };
      if (!l.isDirectionalLight || !l.shadow || !size) return;
      l.shadow.mapSize.set(size, size); l.shadow.map?.dispose(); l.shadow.map = null;
    });
    gl.shadowMap.needsUpdate = true;
    wake(500);
  }, [scene, gl, size]);
  return null;
}
