/**
 * Per-slice performance harness (S0). `node scripts/perf.mjs <label>` runs the game-day and frame checks and one eight-year campaign,
 * prints the figures and writes docs/perf/<label>.json. Compare two labels with `node scripts/perf.mjs --diff before after`.
 * A slice may not leave the frame figures worse than its baseline by more than 25% (docs/RUN_LOG.md, S0).
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dir = resolve(import.meta.dirname, '../../docs/perf');
mkdirSync(dir, { recursive: true });
const run = (only) => spawnSync('node', ['--expose-gc', 'scripts/check.mjs', '--only', only], { cwd: resolve(import.meta.dirname, '..'), encoding: 'utf8', maxBuffer: 1 << 26 }).stdout;

if (process.argv[2] === '--diff') {
  const [a, b] = [process.argv[3], process.argv[4]].map((l) => JSON.parse(readFileSync(join(dir, `${l}.json`), 'utf8')));
  let bad = 0;
  for (const [k, v] of Object.entries(b)) {
    const w = a[k];
    if (typeof v !== 'number' || typeof w !== 'number') continue;
    const worse = v > w * 1.25 && v - w > 2;
    if (worse) bad++;
    console.log(`${worse ? 'WORSE' : 'ok   '} ${k}: ${w} -> ${v}`);
  }
  process.exit(bad ? 1 : 0);
}

const label = process.argv[2] ?? 'now';
const out = { label };
for (const line of run('performance:').split('\n')) {
  const m = line.match(/^PERF (.*)$/);
  if (!m) continue;
  const j = JSON.parse(m[1]);
  if (j.gameDay) for (const [k, v] of Object.entries(j.gameDay)) out[`gameDay.${k}`] = v;
  if (j.frames) for (const [k, v] of Object.entries(j.frames)) out[`frame.${k}`] = v;
}
const camp = run('campaign: NGA').match(/campaign: NGA, 8 years\s+\((\d+)ms\)/);
if (camp) out['campaign.NGA8yMs'] = Number(camp[1]);
writeFileSync(join(dir, `${label}.json`), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 2));
