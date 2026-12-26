/** A picture to send to friends: the world as it is, our land in ochre, and what we made of our country. Kept as a file, or copied to paste into a message. */
import { useState } from 'react';
import { flagUrl } from '@/features/flags/flagPicture';
import { gameDate, money } from '@/lib/format';
import { savePicture } from '@/lib/pictureFile';
import { gloryOf } from '@/store/aims';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useVictories } from '@/store/victories';
import { VICTORIES } from '@/config/victories';
import { useWorldStore } from '@/store/worldStore';
import { Button } from '@/ui/kit';
import { worldPainter } from './worldCanvas';

const W = 1600, H = 900, INK = '#1d1915', PAPER = '#efe6d2', FONT = "Bahnschrift, 'Inter', system-ui, sans-serif";
const image = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
export async function paintPicture(): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, me = playerActor() ?? '', nation = useWorldStore.getState().nations.get(me), v = useVictories.getState(), glory = gloryOf(me), now = v.facts[me], was = v.start, h = useSimStore.getState().gameHours;
  c.width = W; c.height = H; g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  const paper = await image(getComputedStyle(document.documentElement).getPropertyValue('--th-paper').trim().replace(/^url\(["']?|["']?\)$/g, ''));
  const grain = () => { if (paper) { const p = g.createPattern(paper, 'repeat'); if (p) { g.fillStyle = p; g.fillRect(0, 0, W, H); } } };
  const map = worldPainter(g, W - 80, 610, me, 40, 130, 10); map.sea(); await new Promise<void>((ok) => { map.all((pid) => useWorldStore.getState().provinces.get(pid)?.nationId ?? '', ok); });
  grain(); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(40, 130, W - 80, 610); g.strokeRect(8, 8, W - 16, H - 16);
  const flag = nation?.flag ? await image(flagUrl(nation.flag)) : null; let x = 40; if (flag) { const fh = 68, fw = Math.min(140, (flag.width / flag.height || 1.5) * fh); g.drawImage(flag, x, 34, fw, fh); g.lineWidth = 2; g.strokeRect(x, 34, fw, fh); x += fw + 24; }
  const write = (s: string, px: number, py: number, size: number, weight = 600, align: CanvasTextAlign = 'left', colour = INK, most?: number) => { g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.fillStyle = colour; g.fillText(s, px, py, most); };
  write(nation?.name ?? '', x, 86, 58, 800, 'left', INK, 900); write(`${gameDate(was?.at ?? 0)} to ${gameDate(h)}`, W - 40, 82, 32, 600, 'right');
  const facts: [string, string][] = [['Glory', `${glory.total} of 100`], ['Our land', `${((now?.land ?? 0) * 100).toFixed(1)}% of the world`], ['Output a year', money(now?.gdp ?? 0)], ['Since we began', was?.gdp ? `${now && now.gdp >= was.gdp ? '+' : '−'}${Math.abs(Math.round(((now?.gdp ?? was.gdp) / was.gdp - 1) * 100))}%` : '']];
  if (v.won) facts.push([v.won.nation === me ? 'Won' : `${useWorldStore.getState().nations.get(v.won.nation)?.name} won`, VICTORIES[v.won.victory].won.replace(v.won.nation === me ? ' its ' : '\n', ' our ')]);
  const each = (W - 80) / facts.length; facts.forEach(([a, b], i) => { write(a, 40 + i * each, 786, 24, 500, 'left', '#6b6152', each - 20); write(b, 40 + i * each, 826, 38, 800, 'left', INK, each - 20); });
  write('Daisy Doctrine', W - 40, 872, 24, 700, 'right', '#6b6152'); return c;
}
export function SendPicture() {
  const [say, setSay] = useState(''), [busy, setBusy] = useState(false);
  const blob = async () => new Promise<Blob>((ok, no) => { void paintPicture().then((c) => c.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/png'), no); });
  const run = (f: () => Promise<string>) => { setBusy(true); setSay('Painting it…'); f().then(setSay, () => setSay('That did not work. Try the other button.')).finally(() => setBusy(false)); };
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2" data-testid="send-picture">
      <Button data-noorder disabled={busy} onClick={() => run(async () => { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]); return 'Copied. Paste it into a message.'; })}>Copy a picture</Button>
      <Button data-noorder disabled={busy} onClick={() => run(async () => { const name = useWorldStore.getState().nations.get(playerActor() ?? '')?.name ?? 'Our country'; return `Saved: ${await savePicture(`${name} ${gameDate(useSimStore.getState().gameHours)}`, await blob())}`; })}>Save a picture</Button>
      <span role="status" className="min-w-0 break-words text-left text-th-label text-th-muted" title={say}>{say}</span>
    </span>
  );
}
