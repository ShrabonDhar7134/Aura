/**
 * The offline preview replays one real, recorded session (scripts/tape.mjs). Nothing here is invented:
 * each web address maps to the exact answer it gave that day. The normal build never uses this.
 */
export const tape: { at: number; files: Record<string, string>; day: string } = { at: 0, files: {}, day: '' };
const home = () => new URL('tape/', document.baseURI).href;
export const taped = (url: string): string => { const f = tape.files[url] ?? tape.files[encodeURI(url)]; return f ? home() + f : url; };
export const onTape = (part: string) => Object.keys(tape.files).some((u) => u.includes(part));

export async function startTape(): Promise<void> {
  const real = window.fetch.bind(window);
  const book = (await (await real(`${home()}index.json`)).json()) as { at: number; files: Record<string, string> };
  Object.assign(tape, book, { day: new Date(book.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }) });
  const skew = book.at - Date.now(), clock = Date.now.bind(Date);
  Date.now = () => clock() + skew;
  window.fetch = (input, init) => { const u = input instanceof Request ? input.url : String(input); return /^https?:/.test(u) && !u.startsWith(new URL('.', document.baseURI).href) && !tape.files[u] ? Promise.reject(new TypeError('Not on the recording')) : real(typeof input === 'string' || input instanceof URL ? taped(u) : input, init); };
}
