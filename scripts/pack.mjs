/** Packs the recording into chunks of about 1.5 MB, in the order it was recorded, so each view loads only a few. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const from = 'showcase/tape', to = 'dist-showcase/tape', { at, files } = JSON.parse(readFileSync(`${from}/index.json`, 'utf8'));
const TYPE = { json: 'application/json', jpg: 'image/jpeg', png: 'image/png', bin: 'application/octet-stream' };
mkdirSync(to, { recursive: true });
const list = Object.entries(files).sort((a, b) => Number(b[1].endsWith('json')) - Number(a[1].endsWith('json'))), book = {};
let parts = [], size = 0, n = 0;
const close = () => { writeFileSync(`${to}/${n++}.bin`, Buffer.concat(parts)); parts = []; size = 0; };
for (const [url, f] of list) {
  const b = readFileSync(`${from}/${f}`); if (size && size + b.length > 1_500_000) close();
  book[url] = [n, size, b.length, TYPE[f.split('.').pop()]]; parts.push(b); size += b.length;
}
close(); writeFileSync(`${to}/index.json`, JSON.stringify({ at, files: book })); console.log(`${list.length} answers in ${n} chunks`);
