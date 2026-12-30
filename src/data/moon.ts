import { getMoonIllumination } from 'suncalc';

export function moonName(ms: number): string {
  const { fraction, waxing } = getMoonIllumination(new Date(ms));
  if (fraction < 0.03) return 'New moon';
  if (fraction > 0.97) return 'Full moon';
  const side = waxing ? 'Waxing' : 'Waning';
  return Math.abs(fraction - 0.5) < 0.06 ? (waxing ? 'First quarter moon' : 'Last quarter moon') : `${side} ${fraction < 0.5 ? 'crescent' : 'gibbous'} moon`;
}
