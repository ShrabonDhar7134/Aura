import type { PackId } from '../../engine';

const ART: Record<PackId, React.ReactNode> = {
  water: <><path d="M24 8h16v7l5 8v31a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4V23l5-8z" /><path d="M19.500 36c5-3 8 3 13 0s8-2 12 0v18a3.500 3.500 0 0 1-3.500 3.500H23a3.500 3.500 0 0 1-3.500-3.500z" fill="var(--accent)" stroke="none" /></>,
  umbrella: <><path d="M8 33a24 24 0 0 1 48 0c-4-4-8-4-12 0-4-4-8-4-12 0-4-4-8-4-12 0-4-4-8-4-12 0z" fill="var(--accent)" /><path d="M32 7v44a5 5 0 0 0 10 0" /></>,
  sunscreen: <><path d="M22 20h20l3 34a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4z" /><path d="M26 8h12v12H26z" fill="var(--accent)" /><circle cx="32" cy="39" r="6" fill="var(--accent)" stroke="none" /><path d="M32 28v2M32 48v2M21 39h2M41 39h2" /></>,
  sunglasses: <><path d="M6 27h52l-3-7M9 20l-3 7" /><path d="M8 27h20v7a10 10 0 0 1-20 0zM36 27h20v7a10 10 0 0 1-20 0z" fill="var(--accent)" /></>,
  layer: <><path d="M23 10c4 5 14 5 18 0l13 8-6 12-4-2v28H20V28l-4 2-6-12z" fill="var(--accent)" /><path d="M32 14v42" /></>,
};
export const PackArt = ({ id }: { id: PackId }) => (
  <svg viewBox="0 0 64 64" width="64" height="64" fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{ART[id]}</svg>
);
