/**
 * What we hand to people, from a finished `tauri build` (`pnpm release` builds first). Windows only.
 *
 *   release/<version>/
 *     DaisyDoctrine-Setup-<version>.exe   installs, with a Start menu entry and a way to remove it
 *     DaisyDoctrine-portable/             the game itself, installs nothing
 *     Guide.html                          one page in plain words (docs/guide.html, with its picture inside)
 *   release/DaisyDoctrine-<version>-windows.zip   all of it, the one file to share
 *
 * Older versions in release/ are left alone. Nothing is published.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..'), repo = resolve(root, '..');
const version = JSON.parse(readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8')).version;
const setup = join(root, `src-tauri/target/release/bundle/nsis/Daisy Doctrine_${version}_x64-setup.exe`), exe = join(root, 'src-tauri/target/release/Daisy Doctrine.exe');
for (const f of [setup, exe]) if (!existsSync(f)) { console.error(`missing ${f}\nRun \`pnpm release\`, which builds first.`); process.exit(1); }

const out = join(repo, 'release', version), portable = join(out, 'DaisyDoctrine-portable'), zip = join(repo, 'release', `DaisyDoctrine-${version}-windows.zip`);
rmSync(out, { recursive: true, force: true }); rmSync(zip, { force: true }); mkdirSync(portable, { recursive: true });
copyFileSync(setup, join(out, `DaisyDoctrine-Setup-${version}.exe`)); copyFileSync(exe, join(portable, 'Daisy Doctrine.exe'));
const picture = `data:image/jpeg;base64,${readFileSync(join(repo, 'docs/img/ship/guide.jpg')).toString('base64')}`;
writeFileSync(join(out, 'Guide.html'), readFileSync(join(repo, 'docs/guide.html'), 'utf8').replaceAll('{{VERSION}}', version).replace('{{PICTURE}}', picture));
execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${out}\\*' -DestinationPath '${zip}' -CompressionLevel Fastest`], { stdio: 'inherit' });

const mb = (p) => `${(statSync(p).size / 1048576).toFixed(0)} MB`;
console.log(`release/${version}/  installer ${mb(join(out, `DaisyDoctrine-Setup-${version}.exe`))}, the game ${mb(join(portable, 'Daisy Doctrine.exe'))}, Guide.html`);
console.log(`${zip} (${mb(zip)}): the file to share`);
