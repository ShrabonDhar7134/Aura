import { LazyMotion, MotionConfig } from 'motion/react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { Touched } from '../components/Touched';
import { MoreSheet } from '../components/MoreSheet';
import { Welcome } from '../components/Welcome';
import { CommandMenu } from '../components/CommandMenu';
import { Dock } from '../components/Dock';
import { TopBar } from '../components/TopBar';
import Now from '../screens/Now';
import { NotFound } from '../screens/NotFound';
import { useAdvice, useCalm } from '../store/hooks';
import { useStore } from '../store/store';
import { startClock } from '../store/time';
import { startEnv } from '../world/env';
import { stage, wake } from '../world/stage';
import { Backdrop } from './Backdrop';
import { screenAt } from './routes';

const Go = lazy(() => import('../screens/Go'));
const Timeline = lazy(() => import('../screens/Timeline'));
const Breathe = lazy(() => import('../screens/Breathe'));
const Move = lazy(() => import('../screens/Move'));
const Globe = lazy(() => import('../screens/Globe'));
const Duel = lazy(() => import('../features/Duel'));
const Explore = lazy(() => import('../screens/Explore'));
const Alerts = lazy(() => import('../screens/Alerts'));
const MyAura = lazy(() => import('../screens/MyAura'));
const Tour = lazy(() => import('../features/Tour').then((x) => ({ default: x.Tour })));

const features = () => import('./motion').then((x) => x.default);

export function App() {
  const { pathname, hash } = useLocation();
  const calm = useCalm();
  const touring = useStore((s) => s.touring);
  const sound = useStore((s) => s.sound);
  const [hero, setHero] = useState(true);
  const onHero = useCallback((v: boolean) => setHero(v), []);
  const here = screenAt(pathname);
  const first = useRef(true);

  useEffect(() => {
    const { lastDemo, city, loadDemo, loadCity } = useStore.getState();
    const a = startClock(), b = startEnv();
    if (lastDemo) loadDemo(lastDemo); else void loadCity(city);
    const online = () => { const s = useStore.getState(); if (!s.lastDemo) void s.loadCity(s.city); };
    addEventListener('online', online);
    return () => { a(); b(); removeEventListener('online', online); };
  }, []);

  useEffect(() => { if (calm) document.documentElement.dataset.calm = ''; else delete document.documentElement.dataset.calm; }, [calm]);

  useEffect(() => {
    if (!sound) return;
    let stop: (() => void) | null = null, gone = false;
    void import('../features/sound').then((x) => { if (!gone) stop = x.startSound(); });
    return () => { gone = true; stop?.(); };
  }, [sound]);

  // A new screen: move the camera, start at the top, and put focus on its heading.
  useEffect(() => {
    stage.scene = pathname.startsWith('/globe/duel') ? 'duel' : here?.scene ?? 'now';
    wake(2400);
    document.title = `${here && here.path !== '/' ? `${here.title}, ` : ''}AURA`;
    if (first.current) { first.current = false; if (!hash) return; }
    // Screens load on demand, so wait for the one we asked for.
    let tries = 0, busy = false;
    // If someone acts while the screen is still loading, never pull focus away from them.
    const act = () => { busy = true; };
    addEventListener('keydown', act, true); addEventListener('pointerdown', act, true);
    const done = () => { clearInterval(id); removeEventListener('keydown', act, true); removeEventListener('pointerdown', act, true); };
    const id = setInterval(() => {
      const target = hash ? document.getElementById(hash.slice(1)) : null;
      if (!(target ?? document.getElementById('title')) && ++tries < 40) return;
      done();
      if (target) target.scrollIntoView({ block: 'start' }); else scrollTo(0, 0);
      if (!busy) (target ?? document.getElementById('title'))?.focus({ preventScroll: true });
    }, 60);
    return done;
  }, [pathname, hash, here]);

  return (
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion={calm ? 'always' : 'never'}>
        <Backdrop />
        <TopBar />
        <main key={pathname} className="page">
          <Suspense fallback={<div className="hold" />}>
            <Routes>
              <Route path="/" element={<Now onHero={onHero} />} />
              <Route path="/go" element={<Go />} />
              <Route path="/timeline" element={<Timeline />} />
              <Route path="/breathe" element={<Breathe />} />
              <Route path="/move" element={<Move />} />
              <Route path="/globe" element={<Globe />} />
              <Route path="/globe/duel" element={<Duel />} />
              <Route path="/explore" element={<Explore />} />
              <Route path="/alerts" element={<Alerts />} />
              <Route path="/my-aura" element={<MyAura />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>
        <Dock hideTime={(pathname === '/' && hero) || pathname === '/timeline'} />
        <CommandMenu />
        <MoreSheet />
        <Welcome />
        <Touched />
        {touring && <Suspense fallback={null}><Tour /></Suspense>}
        <Announcer />
      </MotionConfig>
    </LazyMotion>
  );
}

/** Speaks a changed recommendation once things have settled, never during a drag. */
function Announcer() {
  const text = useAdvice()?.text;
  const [say, setSay] = useState('');
  const start = useRef(true);
  useEffect(() => {
    if (!text) return;
    if (start.current) { start.current = false; return; }
    const id = setTimeout(() => setSay(text), 1100);
    return () => clearTimeout(id);
  }, [text]);
  return <p className="sr" role="status">{say}</p>;
}
