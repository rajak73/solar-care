// Puts the page, its style, its code and a made-up example into one file that opens without a server.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { makeFleet } from './fleet.js';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const plain = (code) => code.replace(/^import .*;$/gm, '').replace(/^export /gm, '');
const { homes, readings } = makeFleet({ seed: 4, perArea: 10, areas: ['Danapur', 'Hajipur'], faultShare: 0.2 });
const visits = homes.map((h, i) => ({ home: h.id, date: i % 9 === 4 ? '2026-09-12' : `2026-1${1 + (i % 2)}-${String(3 + (i % 15)).padStart(2, '0')}` }));
const complaints = [
  { home: homes[3].id, received: '2026-12-19', number: '', problem: 'The app shows no power since last week.' },
  { home: homes[14].id, received: '2026-12-12', number: '', problem: 'The installer did not come for the free service.' },
];
const example = JSON.stringify({ today: '2026-12-24', homes, readings, visits, complaints, price: 7 });
const script = `(() => {\n'use strict';\nconst EXAMPLE = ${example};\n${['src/care.js', 'src/texts.js', 'src/files.js', 'web/app.js'].map((f) => plain(read(f))).join('\n')}\n})();`;
if (/<\/script/i.test(script)) throw new Error('The code would close its own script tag.');
const page = read('web/index.html').replace('/*STYLE*/', () => read('web/style.css')).replace('/*SCRIPT*/', () => script);
mkdirSync(new URL('../dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('../dist/solar-care.html', import.meta.url), page);
console.log(`dist/solar-care.html, ${Math.round(page.length / 1024)} KB`);
