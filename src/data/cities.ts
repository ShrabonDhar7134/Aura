import type { City } from './types';

const c = (id: string, name: string, region: string, lat: number, lon: number): City => ({ id, name, region, lat, lon });

export const CHENNAI = c('chennai', 'Chennai', 'Tamil Nadu, India', 13.0827, 80.2707);

/** A small offline list, so search is useful before the network answers. */
export const KNOWN_CITIES: City[] = [
  CHENNAI,
  c('mumbai', 'Mumbai', 'Maharashtra, India', 19.076, 72.8777),
  c('delhi', 'Delhi', 'India', 28.6139, 77.209),
  c('bengaluru', 'Bengaluru', 'Karnataka, India', 12.9716, 77.5946),
  c('kolkata', 'Kolkata', 'West Bengal, India', 22.5726, 88.3639),
  c('hyderabad', 'Hyderabad', 'Telangana, India', 17.385, 78.4867),
  c('pune', 'Pune', 'Maharashtra, India', 18.5204, 73.8567),
  c('ahmedabad', 'Ahmedabad', 'Gujarat, India', 23.0225, 72.5714),
  c('jaipur', 'Jaipur', 'Rajasthan, India', 26.9124, 75.7873),
  c('kochi', 'Kochi', 'Kerala, India', 9.9312, 76.2673),
  c('visakhapatnam', 'Visakhapatnam', 'Andhra Pradesh, India', 17.6868, 83.2185),
  c('guwahati', 'Guwahati', 'Assam, India', 26.1445, 91.7362),
  c('srinagar', 'Srinagar', 'Jammu and Kashmir, India', 34.0837, 74.7973),
  c('leh', 'Leh', 'Ladakh, India', 34.1526, 77.5771),
  c('puducherry', 'Puducherry', 'India', 11.9416, 79.8083),
  c('dhaka', 'Dhaka', 'Bangladesh', 23.8103, 90.4125),
  c('colombo', 'Colombo', 'Sri Lanka', 6.9271, 79.8612),
  c('singapore', 'Singapore', 'Singapore', 1.3521, 103.8198),
  c('dubai', 'Dubai', 'United Arab Emirates', 25.2048, 55.2708),
  c('london', 'London', 'United Kingdom', 51.5072, -0.1276),
  c('reykjavik', 'Reykjavík', 'Iceland', 64.1466, -21.9426),
  c('cairo', 'Cairo', 'Egypt', 30.0444, 31.2357),
  c('nairobi', 'Nairobi', 'Kenya', -1.2921, 36.8219),
  c('cape-town', 'Cape Town', 'South Africa', -33.9249, 18.4241),
  c('new-york', 'New York', 'United States', 40.7128, -74.006),
  c('san-francisco', 'San Francisco', 'United States', 37.7749, -122.4194),
  c('mexico-city', 'Mexico City', 'Mexico', 19.4326, -99.1332),
  c('sao-paulo', 'São Paulo', 'Brazil', -23.5505, -46.6333),
  c('tokyo', 'Tokyo', 'Japan', 35.6762, 139.6503),
  c('sydney', 'Sydney', 'Australia', -33.8688, 151.2093),
];

/** Cities on the preview's recording. Chennai and Kolkata also carry their maps. */
export const TAPED = ['chennai', 'kolkata', 'bengaluru', 'delhi', 'leh', 'london', 'tokyo', 'reykjavik'].map((id) => KNOWN_CITIES.find((x) => x.id === id)!);

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function searchKnown(q: string): City[] {
  const f = fold(q.trim());
  if (!f) return [];
  return KNOWN_CITIES.filter((x) => fold(x.name).startsWith(f) || fold(x.region).includes(f)).slice(0, 6);
}
