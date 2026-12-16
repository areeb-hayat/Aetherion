/** docs/assets/asset-catalogue.pdf: every drawn asset with its code.
 *  node scripts/asset-catalog.mjs   (needs Chrome or Edge installed) */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { ASSETS } = await vite.ssrLoadModule('/src/features/units3d/catalog.ts');
const { IsoParts } = await vite.ssrLoadModule('/src/features/units3d/iso.tsx');
await vite.close();

const dup = ASSETS.map((a) => a.code).filter((c, i, all) => all.indexOf(c) !== i);
if (dup.length) throw new Error(`duplicate codes: ${dup}`);

const groups = [...new Set(ASSETS.map((a) => a.group))];
const card = (a) => `<figure><svg viewBox="-68 -70 136 112">${renderToStaticMarkup(h(IsoParts, { parts: a.parts }))}</svg><figcaption><b>${a.code}</b>${a.name}</figcaption></figure>`;
const html = `<!doctype html><meta charset="utf-8"><style>
@page{size:A4;margin:10mm}body{font:9px system-ui,sans-serif;color:#1c1917;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{font-size:20px;margin:0 0 2px}h2{font-size:12px;margin:10px 0 5px;border-bottom:2px solid #1c1917;break-after:avoid}
div{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}figure{margin:0;border:1.5px solid #1c1917;background:#f6f1e3;break-inside:avoid}
svg{display:block;width:100%}figcaption{border-top:1.5px solid #1c1917;padding:3px 5px}b{display:block;font:700 10px monospace}</style>
<h1>Aetherion asset catalogue</h1><p>${ASSETS.length} drawings. Ask for changes by code. -S1 is the cleared site, -S2 the half-built stage.</p>
${groups.map((g) => `<h2>${g}</h2><div>${ASSETS.filter((a) => a.group === g).map(card).join('')}</div>`).join('')}`;

const page = path.join(os.tmpdir(), 'aetherion-catalogue.html');
fs.writeFileSync(page, html);
const out = path.join(root, '..', 'docs', 'assets', 'asset-catalogue.pdf');
const browser = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
execFileSync(browser, ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${out}`, `file:///${page.replace(/\\/g, '/')}`]);
console.log(`${ASSETS.length} assets → ${out}`);
