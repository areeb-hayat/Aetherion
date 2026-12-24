/**
 * Put the game on the desktop.
 *
 * The NSIS installer in `release/` makes a desktop shortcut, but the build a
 * developer actually plays — the `Daisy Doctrine.exe` that `pnpm desktop` refreshes
 * at the repo root — installs nothing, so nothing points at it. This writes the
 * one `.lnk` that does, and rewrites it every build so the icon never points at
 * an executable that has moved.
 *
 * The icon is the executable's own: `tauri build` embeds `icons/icon.ico` into
 * it, so there is no second copy of the artwork to keep in step.
 *
 * Run via `pnpm shortcut`, or automatically as the tail of `pnpm desktop`.
 */
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const repo = resolve(import.meta.dirname, '../..');
const exe = join(repo, 'Daisy Doctrine.exe');

if (!existsSync(exe)) {
  console.error(`missing ${exe}\nRun \`pnpm desktop\` first (it builds the executable this points at).`);
  process.exit(1);
}

/** A Windows path as a PowerShell SINGLE-quoted literal — the only quoting in
 *  which a backslash is just a backslash. `JSON.stringify` looks right and is
 *  wrong here: it escapes for JavaScript, PowerShell keeps the doubled
 *  backslashes verbatim, and the shortcut is written with a working directory
 *  and an icon path that nothing can resolve. */
const psPath = (p) => `'${p.replace(/'/g, "''")}'`;

// Ask Windows where the desktop is rather than assuming `%USERPROFILE%\Desktop`:
// under OneDrive backup it is somewhere else entirely, and a shortcut written to
// the wrong folder is invisible in exactly the way that looks like a failure.
const ps = `
$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop 'Daisy Doctrine.lnk'
# the shortcut from before the new name becomes this one, where the player put it
$old = Join-Path $desktop 'Aetherion.lnk'
if ((Test-Path $old) -and -not (Test-Path $lnk)) { Rename-Item $old 'Daisy Doctrine.lnk' }
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$s.TargetPath = ${psPath(exe)}
$s.WorkingDirectory = ${psPath(repo)}
$s.IconLocation = ${psPath(exe + ',0')}
$s.Description = 'Lead one real country'
$s.Save()
Write-Output $lnk
`;

const lnk = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).trim();
console.log(`desktop shortcut  ${lnk}\n            -> ${exe}`);
