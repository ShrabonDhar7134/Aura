import { metres, type Spot } from './geo';

export interface Sight extends Spot { title: string; text: string; url: string; m: number; photo: { src: string; w: number; h: number; author: string; licence: string; page: string } | null }

const WIKI = 'https://en.wikipedia.org/w/api.php', COMMONS = 'https://commons.wikimedia.org/w/api.php';
const q = (base: string, p: Record<string, string>) => `${base}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', ...p })}`;
export const sightsUrl = (s: Spot, reach: number) => q(WIKI, { generator: 'geosearch', ggscoord: `${s.lat.toFixed(4)}|${s.lon.toFixed(4)}`, ggsradius: String(reach), ggslimit: '8', prop: 'pageimages|extracts|coordinates', piprop: 'thumbnail|name', pithumbsize: '640', pilicense: 'free', exintro: '1', explaintext: '1', exsentences: '2', exlimit: '8' });
export const creditUrl = (files: string[]) => q(COMMONS, { titles: files.map((f) => `File:${f}`).join('|'), prop: 'imageinfo', iiprop: 'extmetadata|url', iiextmetadatafilter: 'Artist|LicenseShortName' });

interface Page { title?: string; extract?: string; pageimage?: string; thumbnail?: { source: string; width: number; height: number }; coordinates?: { lat: number; lon: number }[]; imageinfo?: { descriptionurl?: string; extmetadata?: Record<string, { value?: string }> }[] }
const pages = (raw: unknown): Page[] => { const p = (raw as { query?: { pages?: unknown } } | null)?.query?.pages; return Array.isArray(p) ? (p as Page[]) : []; };
/** Credits arrive as HTML. Only their words are kept. */
export const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&[a-z#0-9]+;/gi, '').replace(/\s+/g, ' ').trim().slice(0, 60);
const same = (a: string) => a.replace(/^File:/, '').replace(/_/g, ' ');

export function parseSights(raw: unknown, credits: unknown, near: Spot): Sight[] {
  const by = new Map(pages(credits).map((p) => [same(p.title ?? ''), p.imageinfo?.[0]]));
  return pages(raw).flatMap((p) => {
    const c = p.coordinates?.[0];
    if (!p.title || !p.extract || !c) return [];
    const info = p.pageimage ? by.get(same(p.pageimage)) : undefined, licence = plain(info?.extmetadata?.LicenseShortName?.value ?? '');
    // A picture without a known licence is not shown.
    const photo = p.thumbnail && info?.descriptionurl && licence ? { src: p.thumbnail.source, w: p.thumbnail.width, h: p.thumbnail.height, author: plain(info.extmetadata?.Artist?.value ?? '') || 'Unknown author', licence, page: info.descriptionurl } : null;
    return [{ title: p.title, text: p.extract, lat: c.lat, lon: c.lon, m: metres(near, c), url: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, photo }];
  }).sort((a, b) => Number(!a.photo) - Number(!b.photo) || a.m - b.m);
}

const kept = new Map<string, Sight[]>();
export async function findSights(near: Spot, signal?: AbortSignal, reach = 900): Promise<Sight[]> {
  const key = `${near.lat.toFixed(3)},${near.lon.toFixed(3)}`, hit = kept.get(key);
  if (hit) return hit;
  const get = async (u: string) => { const stop = AbortSignal.timeout(12_000), r = await fetch(u, { signal: signal ? AbortSignal.any([signal, stop]) : stop }); if (!r.ok) throw new Error(`wiki ${r.status}`); return (await r.json()) as unknown; };
  const raw = await get(sightsUrl(near, reach)), files = pages(raw).flatMap((p) => (p.pageimage ? [p.pageimage] : []));
  const out = parseSights(raw, files.length ? await get(creditUrl(files)).catch(() => null) : null, near);
  kept.set(key, out);
  return out;
}
