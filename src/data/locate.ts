import { KNOWN_CITIES } from './cities';
import type { City } from './types';

/** Only ever called from a tap. The position is rounded to about a kilometre and stays on this device, apart from the forecast request. */
export function locate(): Promise<City> {
  return new Promise((ok, no) => {
    if (!('geolocation' in navigator)) { no(new Error('unavailable')); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const lat = Math.round(coords.latitude * 100) / 100, lon = Math.round(coords.longitude * 100) / 100;
      const far = (c: City) => Math.hypot(c.lat - lat, (c.lon - lon) * Math.cos((lat * Math.PI) / 180));
      const near = KNOWN_CITIES.reduce((a, b) => (far(b) < far(a) ? b : a));
      ok({ id: `here-${lat}-${lon}`, name: far(near) < 0.6 ? `Near ${near.name}` : 'Your location', region: '', lat, lon });
    }, () => no(new Error('denied')), { timeout: 10_000, maximumAge: 600_000 });
  });
}
