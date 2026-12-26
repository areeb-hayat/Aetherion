/** The flag of our country, or of a vassal of ours, and a new one for it (docs/SPEC_REALISM.md 8). How much of it changes decides who has a say (config/flags). */
import { useEffect, useState } from 'react';
import type { FlagDesign } from '@/config/flagParts';
import { FlagSvg } from '@/features/flags/FlagSvg';
import { flagUrl, pictureOf } from '@/features/flags/flagPicture';
import { drawFlag } from '@/features/flags/flagStore';
import { gameDate } from '@/lib/format';
import { playerActor } from '@/store/diplomacyStore';
import { useEmblemStore } from '@/store/emblemStore';
import { useMarks } from '@/store/marks';
import { useSimStore } from '@/store/simStore';
import { order } from '@/store/undo';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';
import { Button } from '@/ui/kit';

const Small = ({ children }: { children: React.ReactNode }) => <p className="text-th-label text-th-muted">{children}</p>;
const W = 48, H = 32;
async function dots(src: string): Promise<Uint8ClampedArray> {
  const i = new Image(); i.src = src; await i.decode();
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(i, 0, 0, W, H);
  return g.getImageData(0, 0, W, H).data;
}
/** How much of a flag another one changes, 0 to 1: laid over each other, the share of the cloth whose colour is another. */
export async function flagChange(from: string, to: string): Promise<number> {
  const [a, b] = await Promise.all([dots(from), dots(to)]); let sum = 0;
  for (let i = 0; i < a.length; i += 4) sum += Math.min(1, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]) / 130);
  return sum / (W * H);
}

export function OurFlag({ target }: { target: string }) {
  const nation = useWorldStore((s) => s.nations.get(target)), own = useMarks((s) => s.flags[target]), pending = useEmblemStore((s) => s.pending.find((p) => p.target === target)), last = useEmblemStore((s) => s.results.find((r) => r.target === target));
  const [drawn, setDrawn] = useState<FlagDesign | null>(null), [change, setChange] = useState<number | null>(null), [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { let on = true; setChange(null); if (drawn && nation?.flag) void flagChange(flagUrl(nation.flag), pictureOf(drawn)).then((c) => on && setChange(c), () => on && setChange(1)); else if (drawn) setChange(1); return () => { on = false; }; }, [drawn, nation?.flag]);
  if (!nation) return null;
  const ours = target === playerActor(), kind = ours ? 'nation' as const : 'vassal' as const, store = useEmblemStore.getState();
  const q = drawn && change !== null ? store.quote(kind, target, change) : null, hard = drawn && change !== null ? store.quote(kind, target, change, { bypass: true, force: true }) : null;
  const go = (force: boolean) => { let r: { ok: boolean; reason?: string } = { ok: false }; order(ours ? 'A new flag' : `A new flag for ${nation.name}`, () => { r = store.propose({ kind, target, flagId: drawn!.name || 'New flag', design: drawn!, change: change!, bypass: force, force }); }); if (r.ok) { setDrawn(null); setMsg(null); } else setMsg(r.reason ?? null); };
  const anger = (points: number) => (points >= 0.5 ? `Unrest rises by ${Math.round(points)} ${Math.round(points) === 1 ? 'point' : 'points'} everywhere, and fades over a year and a half` : 'Nobody minds');
  const draw = () => drawFlag({ start: drawn ?? own, label: ours ? 'Use it for our country' : `Use it for ${nation.name}`, note: ours ? 'The flag of our country.' : `The flag of ${nation.name}.`, use: setDrawn });
  return (
    <div className="space-y-2" data-testid="our-flag">
      <div className="flex items-center gap-3">
        <Flag iso2={nation.flag} className="h-14" />
        {drawn && <><span aria-hidden className="text-th-title">→</span><FlagSvg design={drawn} className="h-14" /></>}
        {!pending && !drawn && <Button className="ml-auto" onClick={draw}>{ours ? 'Draw a new flag' : 'Draw it a new flag'}</Button>}
      </div>
      {pending && <Small>{pending.path === 'ASSEMBLY' ? 'Parliament votes' : 'The people vote'} on the new flag on {gameDate(pending.resolveAt)}.</Small>}
      {drawn && q && hard && (
        <>
          <Small>{(q.ok ? q : hard).why.join('. ')}. {q.ok ? `${q.days ? `The vote is on ${gameDate(useSimStore.getState().gameHours + q.days * 24)}. If they agree: ` : ''}${anger(q.unrest)}.` : ''}</Small>
          <div className="flex flex-wrap gap-2">
            {q.ok && <Button kind="primary" onClick={() => go(false)}>{q.days ? 'Put it to the vote' : 'Raise it'}</Button>}
            {(!q.ok || (q.days > 0 && hard.unrest > q.unrest)) && <Button kind="danger" title={`${anger(hard.unrest)}.`} onClick={() => go(true)}>{ours ? 'Raise it without a vote' : 'Force it on them'}</Button>}
            <Button onClick={draw}>Change the drawing</Button><Button onClick={() => { setDrawn(null); setMsg(null); }}>Leave it</Button>
          </div>
          {(!q.ok || q.days > 0) && <Small>{ours ? 'Without a vote' : 'By force'}: {anger(hard.unrest).toLowerCase()}.</Small>}
        </>
      )}
      {!drawn && !pending && last && <Small>{last.reason}</Small>}
      {msg && <p role="status" className="text-th-label">{msg}.</p>}
    </div>
  );
}
