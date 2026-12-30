// Renders public/icon.svg to the PNG sizes phones ask for. Usage: node scripts/icons.mjs
import fs from 'node:fs';
import { chromium } from '@playwright/test';
const svg = fs.readFileSync('public/icon.svg', 'utf8');
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const p = await b.newPage();
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
  await p.screenshot({ path: `public/${name}.png` });
}
await b.close();
