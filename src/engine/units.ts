export interface Units { temp: 'c' | 'f'; speed: 'kmh' | 'mph' }
export const METRIC: Units = { temp: 'c', speed: 'kmh' };

export const tempOf = (c: number, u: Units) => Math.round(u.temp === 'c' ? c : c * 1.8 + 32);
export const deg = (c: number, u: Units) => `${tempOf(c, u)}°`;
export const speed = (k: number, u: Units) => (u.speed === 'kmh' ? `${Math.round(k)} km/h` : `${Math.round(k * 0.6214)} mph`);
export const km = (m: number) => (m < 1000 ? `${Math.round(m / 100) * 100} m` : `${m < 10_000 ? Math.round(m / 100) / 10 : Math.round(m / 1000)} km`);

const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const compass = (d: number) => POINTS[Math.round((((d % 360) + 360) % 360) / 45) % 8]!;
