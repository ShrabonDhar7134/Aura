import type { IconName } from '../components/Icon';
import type { Scene } from '../world/stage';

export interface Screen { path: string; name: string; title: string; icon: IconName; scene: Scene; timed: boolean; hint: string; /** Reached from Now, More and search. The dock stays at its size. */ off?: boolean }
export const SCREENS: Screen[] = [
  { path: '/', name: 'Now', title: 'Now', icon: 'now', scene: 'now', timed: true, hint: 'What today means for you' },
  { path: '/go', name: 'Go', title: 'Go', icon: 'go', scene: 'go', timed: true, hint: 'Real places near you, and the way there' },
  { path: '/timeline', name: 'Timeline', title: 'Timeline', icon: 'timeline', scene: 'timeline', timed: true, hint: 'The whole day as one ribbon' },
  { path: '/breathe', name: 'Breathe', title: 'Breathe', icon: 'breathe', scene: 'breathe', timed: true, hint: 'Fly through the air' },
  { path: '/move', name: 'Move', title: 'Move', icon: 'move', scene: 'move', timed: true, hint: 'Find a window, or ask what if' },
  { path: '/explore', name: 'Explore', title: 'Explore', icon: 'city', scene: 'explore', timed: true, hint: 'Touch the city, change its weather, film your day', off: true },
  { path: '/globe', name: 'Globe', title: 'Globe', icon: 'globe', scene: 'globe', timed: false, hint: 'Search and jump between cities' },
  { path: '/alerts', name: 'Alerts', title: 'Alerts', icon: 'alerts', scene: 'alerts', timed: false, hint: 'Heat, UV, wind, rain and air notices' },
  { path: '/my-aura', name: 'My Aura', title: 'My Aura', icon: 'aura', scene: 'aura', timed: false, hint: 'Profile, layout, units and keepsakes' },
];
export const screenAt = (path: string): Screen | undefined => {
  const p = path.replace(/\/+$/, '') || '/';
  return SCREENS.find((s) => s.path === (p === '/globe/duel' ? '/globe' : p));
};
