/** Bundles the game into one readable, self-contained page: dist/world-empire.html (opens by double click, works offline). */
import { build } from 'esbuild';
import fs from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const js = (await build({ entryPoints: [`${root}src/main.js`], bundle: true, format: 'iife', target: 'es2021', charset: 'utf8', write: false, legalComments: 'none' })).outputFiles[0].text;
const css = fs.readFileSync(`${root}styles/main.css`, 'utf8').replace(/url\('(fonts\/[^']+)'\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(`${root}styles/${f}`).toString('base64')})`);
const html = fs.readFileSync(`${root}index.html`, 'utf8')
  .replace('<link rel="stylesheet" href="styles/main.css">', () => `<style>\n${css}</style>`)
  .replace('<script type="module" src="src/main.js"></script>', () => `<script>\n${js.replace(/<\/script/gi, '<\\/script')}</script>`);
fs.mkdirSync(`${root}dist`, { recursive: true });
fs.writeFileSync(`${root}dist/world-empire.html`, html);
console.log(`dist/world-empire.html ${(html.length / 1024).toFixed(0)} KB`);
