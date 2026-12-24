/** Slice 16: what is in the installer is what the game needs, nothing more; the texts around it are true; the guide says what the game does. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { NAME } from '@/config/meta';
import { PACES, VICTORIES } from '@/config/victories';
import { UNSHIPPED } from '../unshipped.mjs';

interface Kit { run: (name: string, fn: () => void) => void; ok: (cond: boolean, what: string) => void }
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));

export function shipChecks({ run, ok }: Kit): void {
  run('ship: 1. the installer carries what the game reads, and nothing else', () => {
    const src = walk('src').filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n') + readFileSync('index.html', 'utf8');
    const files = walk('public').map((f) => f.slice('public/'.length)), named = (f: string) => src.includes(f) || src.includes(`'${f.split('/').pop()!}'`);
    const idle = files.filter((f) => !UNSHIPPED.includes(f) && !/^(data\/flags\/|audio\/)/.test(f) && !named(f));
    ok(!idle.length, `every file is read by the game${idle.length ? `; not: ${idle.join(', ')}` : ''}`);
    const missed = UNSHIPPED.filter((f) => !files.includes(f) || src.includes(f)); ok(!missed.length, `${UNSHIPPED.length} files for the tools stay out, and the game asks for none of them${missed.length ? `; but: ${missed.join(', ')}` : ''}`);
    const vite = readFileSync('vite.config.ts', 'utf8'); ok(/leaveOut\(\)/.test(vite) && /sourcemap: false/.test(vite), 'the build leaves them out, and our source too');
    const far = [...src.matchAll(/(?:fetch|import|src=|new Audio|url)\(?\s*['"`](https?:\/\/[^'"`]+)/g)].map((m) => m[1]); ok(!far.length, `the game asks nothing of the internet${far.length ? `; but: ${far.join(', ')}` : ''}`);
  });
  run('ship: 2. the installer, the guide and the credits are true', () => {
    const conf = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')) as { identifier: string; bundle: { targets: string[]; shortDescription: string; longDescription: string } }, guide = readFileSync('../docs/guide.html', 'utf8'), cargo = readFileSync('src-tauri/Cargo.toml', 'utf8');
    ok(conf.identifier === 'com.aetherion.game', 'the game keeps its first name for Windows, so an update finds the saves');
    const app = conf as unknown as { productName: string; mainBinaryName: string; app: { windows: { title: string }[] } };
    ok([app.productName, app.mainBinaryName, app.app.windows[0].title].every((n) => n === NAME) && readFileSync('index.html', 'utf8').includes(`<title>${NAME}</title>`) && guide.includes(`<h1>${NAME}</h1>`), `one name everywhere the player looks: ${NAME}`);
    const seen = walk('src').filter((f) => /\.tsx$/.test(f)).map((f) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')).join('\n'); ok(!/Aetherion|AETHERION/.test(seen + guide + readFileSync('../docs/MANUAL.md', 'utf8')), 'and the old one nowhere'); ok(conf.bundle.targets.join() === 'nsis', 'one installer');
    ok(![conf.bundle.shortDescription, conf.bundle.longDescription, cargo, guide].some((t) => /real-time/i.test(t)) && /turn-based/.test(conf.bundle.longDescription), 'nothing calls it a real-time game');
    ok(Object.values(VICTORIES).every((v) => guide.includes(`<b>${v.label}:</b>`)) && Object.values(PACES).every((p) => guide.toLowerCase().includes(p.label.toLowerCase())), 'the guide names the five victories and the three lengths');
    ok(/does not know the maker/.test(guide) && /Your saves stay/.test(guide) && /Test the speed/.test(guide), 'it warns of the question Windows asks, and says what happens to saves');
    ok(guide.replace(/<style>[\s\S]*?<\/style>|<[^>]+>/g, ' ').split(/\s+/).length < 620, 'and is one page'); ok(!/[—]|TODO|undefined/.test(guide), 'in plain words');
    const credits = readFileSync('../CREDITS.md', 'utf8'), main = readFileSync('src/main.tsx', 'utf8'), deps = Object.keys((JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> }).dependencies), papers = readFileSync('../THIRD_PARTY_LICENSES.md', 'utf8');
    const unnamed = deps.filter((d) => !d.startsWith('@types/') && !papers.includes(d)); ok(!unnamed.length, `every package in the game has its licence written down${unnamed.length ? `; not: ${unnamed.join(', ')}` : ''}`);
    const fonts = deps.filter((d) => d.startsWith('@fontsource/')); ok(fonts.every((f) => main.includes(f)), 'no typeface comes along unused');
    ok(['Kevin MacLeod', 'Kenney', 'game-icons.net', 'Natural Earth', 'geoBoundaries', 'NASA', 'GEBCO', 'Flagpedia'].every((n) => credits.includes(n)), 'and everybody whose work is in it is named'); ok(existsSync('../docs/img/ship/guide.jpg'), 'the guide has its picture');
  });
  run('ship: 3. nothing leaves the player stuck', () => {
    const src = (p: string) => readFileSync(`src/${p}`, 'utf8');
    ok(/<SafetyNet><App \/><\/SafetyNet>/.test(src('main.tsx')) && !/^import .*SafetyNet/m.test(src('main.tsx')), 'a screen that cannot be drawn says so and offers a way on, and brings no store in before the save is read');
    ok(/!v \|\| v\.id === seen/.test(src('features/state/NewGovernment.tsx')) && /!busy/.test(src('features/state/NewGovernment.tsx')) && !/gov-banner/.test(src('features/state/NewGovernment.tsx')), 'a new government is told once the week is over, on one card, and no banner stays behind');
    for (const [p, n] of [['features/winning/Ages.tsx', 2], ['features/menu/Welcome.tsx', 1], ['features/menu/MainMenu.tsx', 1], ['features/state/NewGovernment.tsx', 1]] as const) ok((src(p).match(/<Modal esc /g) ?? []).length >= n, `Esc closes the cards of ${p}`);
    const whole = ['map/land/Steps.ts', 'map/land/Names.ts', 'map/art/PaperRivers.ts', 'map/core/GlobeScene.ts'].filter((p) => !src(p).includes('wholeGlobe()')); ok(!whole.length, `no shape as large as the globe is measured point by point while the player waits${whole.length ? `: ${whole.join(', ')}` : ''}`);
  });
}
