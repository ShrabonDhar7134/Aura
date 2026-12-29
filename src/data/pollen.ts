/**
 * SAMPLE DATA. Open-Meteo's pollen covers Europe only, so AURA shows this fixed illustration
 * with a visible "Sample" tag. The engine never imports this file.
 */
export const SAMPLE_POLLEN = [
  { name: 'Grass', level: 2, word: 'Moderate' },
  { name: 'Tree', level: 1, word: 'Low' },
  { name: 'Weed', level: 1, word: 'Low' },
] as const;
