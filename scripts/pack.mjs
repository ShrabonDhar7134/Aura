/**
 * Prepares the recording for the preview. Weather, air and routes go into one readable file. Map data is packed into chunks of about 1.5 MB, in the order
 * it was recorded, so each view loads only a few. Pictures stay ordinary image files, so they can be reviewed.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const from = 'showcase/tape', to = 'dist-showcase/tape', { at, files } = JSON.parse(readFileSync(`${from}/index.json`, 'utf8'));
const TYPE = { json: 'application/json', jpg: 'image/jpeg', png: 'image/png', bin: 'application/octet-stream' };
mkdirSync(to, { recursive: true });
const list = Object.entries(files).sort((a, b) => Number(b[1].endsWith('json')) - Number(a[1].endsWith('json'))), book = {}, said = {};
let parts = [], size = 0, n = 0, pics = 0;
const close = () => { writeFileSync(`${to}/${n++}.bin`, Buffer.concat(parts)); parts = []; size = 0; };
for (const [url, f] of list) {
  const ext = f.split('.').pop();
  if (ext === 'jpg' || ext === 'png') { const name = `${pics++}.${ext}`; copyFileSync(`${from}/${f}`, `${to}/${name}`); book[url] = [name, 0, 0, TYPE[ext]]; continue; }
  if (ext === 'json') { said[url] = JSON.parse(readFileSync(`${from}/${f}`, 'utf8')); book[url] = ['said.json', 0, 0, TYPE.json]; continue; }
  const b = readFileSync(`${from}/${f}`); if (size && size + b.length > 1_500_000) close();
  book[url] = [`${n}.bin`, size, b.length, TYPE[ext]]; parts.push(b); size += b.length;
}
close(); writeFileSync(`${to}/said.json`, JSON.stringify(said)); writeFileSync(`${to}/index.json`, JSON.stringify({ at, files: book })); console.log(`${list.length} answers in ${n} chunks and ${pics} pictures`);
