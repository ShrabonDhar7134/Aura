/**
 * The offline preview replays one real, recorded session (scripts/tape.mjs). Nothing here is invented:
 * each web address maps to the exact answer it gave that day. The normal build never uses this.
 */
type Entry = [chunk: number, from: number, size: number, type: string];
const tape: { files: Record<string, Entry> } = { files: {} };
/** The day of the recording, in words. */
export const tapeDay = { text: '' };
const at = (url: string) => tape.files[url] ?? tape.files[encodeURI(url)];
const chunks = new Map<number, Promise<ArrayBuffer>>();
let real: typeof fetch = (...a) => window.fetch(...a);
const home = () => new URL('tape/', document.baseURI).href;

export const onTape = (part: string) => Object.keys(tape.files).some((u) => u.includes(part));

export async function playBack(url: string): Promise<{ data: ArrayBuffer; type: string }> {
  const e = at(url); if (!e) throw new TypeError('Not on the recording');
  let c = chunks.get(e[0]);
  if (!c) { c = real(`${home()}${e[0]}.bin`).then((r) => { if (!r.ok) throw new TypeError('The recording did not load'); return r.arrayBuffer(); }); c.catch(() => chunks.delete(e[0])); chunks.set(e[0], c); }
  return { data: (await c).slice(e[1], e[1] + e[2]), type: e[3] };
}
/** An address an image can load. */
export const picture = async (url: string): Promise<string> => { const { data, type } = await playBack(url); return URL.createObjectURL(new Blob([data], { type })); };

export async function startTape(): Promise<void> {
  real = window.fetch.bind(window);
  const book = (await (await real(`${home()}index.json`)).json()) as { at: number; files: Record<string, Entry> }, own = new URL('.', document.baseURI).href;
  tape.files = book.files;
  tapeDay.text = new Date(book.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
  const clock = Date.now.bind(Date), skew = book.at - clock();
  Date.now = () => clock() + skew;
  window.fetch = async (input, init) => {
    const u = input instanceof Request ? input.url : String(input);
    if (!/^https?:/.test(u) || u.startsWith(own)) return real(input, init);
    const { data, type } = await playBack(u); return new Response(data, { headers: { 'content-type': type } });
  };
}
