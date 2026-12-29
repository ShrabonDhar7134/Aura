import { LazyMotion, MotionConfig } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { CommandMenu } from '../components/CommandMenu';
import { Dock } from '../components/Dock';
import { TopBar } from '../components/TopBar';
import Now from '../screens/Now';
import { useAdvice, useCalm } from '../store/hooks';
import { useStore } from '../store/store';
import { startClock } from '../store/time';
import { startEnv } from '../world/env';
import { stage, wake } from '../world/stage';
import { Backdrop } from './Backdrop';
import { screenAt } from './routes';

const features = () => import('./motion').then((x) => x.default);

export function App() {
  const { pathname, hash } = useLocation();
  const calm = useCalm();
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

  // A new screen: move the camera, start at the top, and put focus on its heading.
  useEffect(() => {
    stage.scene = here?.scene ?? 'now';
    wake(2400);
    document.title = `${here && here.path !== '/' ? `${here.title}, ` : ''}AURA`;
    if (first.current) { first.current = false; if (!hash) return; }
    const id = setTimeout(() => {
      const target = hash ? document.getElementById(hash.slice(1)) : null;
      if (target) { target.scrollIntoView({ block: 'start' }); target.focus({ preventScroll: true }); } else { scrollTo(0, 0); document.getElementById('title')?.focus({ preventScroll: true }); }
    }, 60);
    return () => clearTimeout(id);
  }, [pathname, hash, here]);

  return (
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion={calm ? 'always' : 'never'}>
        <Backdrop />
        <TopBar />
        <main key={pathname} className="page">
          <Routes>
            <Route path="/" element={<Now onHero={onHero} />} />
          </Routes>
        </main>
        <Dock hideTime={pathname === '/' && hero} />
        <CommandMenu />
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
