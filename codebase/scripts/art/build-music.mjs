/** build-music.mjs : the music of the game from the files its author offers. Evens the loudness, trims silence at both ends, makes them small. Needs ffmpeg.
 *  Usage: node scripts/art/build-music.mjs <folder with the author's mp3 files>   (each named as its title, see config/sound.ts) */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
const from = process.argv[2], out = 'public/audio/music/', src = readFileSync('src/config/sound.ts', 'utf8');
mkdirSync(out, { recursive: true });
const list = [...src.matchAll(/piece\('([a-z-]+)', '([^']+)'/g)].map(([, file, title]) => ({ file, title }));
await Promise.all(list.map(({ file, title }) => new Promise((done) => {
  const a = `${from}/${title}.mp3`, b = `${out}${file}.ogg`; if (!existsSync(a)) { console.log('missing', title); return done(); }
  execFile('ffmpeg', ['-v', 'error', '-y', '-i', a, '-map', '0:a', '-map_metadata', '-1', '-af', 'silenceremove=start_periods=1:start_threshold=-55dB,loudnorm=I=-19:TP=-2:LRA=14,aresample=48000', '-metadata', `title=${title}`, '-metadata', 'artist=Kevin MacLeod (incompetech.com)', '-metadata', 'license=CC BY 4.0', '-c:a', 'libopus', '-b:a', '80k', b], (e) => { console.log(e ? `failed ${title}: ${e.message}` : `${file} ${(statSync(b).size / 1e6).toFixed(1)} MB`); done(); });
})));
