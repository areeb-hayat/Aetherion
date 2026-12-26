/** What a province is known by: its landmarks and its natural wonder, with a photograph, what each gives, and who gets it. */
import { LANDMARK_GIVES, WONDER_GIVES, wonderIn, type Landmark, type Wonder } from '@/config/landmarks';
import { landmarksSeen } from '@/features/living/world/stands';
import { Shot, shot } from '@/features/living/Shot';
import { money } from '@/lib/format';
import { playerActor } from '@/store/diplomacyStore';
import { landmarkGives, wonderGives, type Gives } from '@/store/landmarks';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

const points = (n: number) => n.toFixed(1).replace(/\.0$/, '');
/** What it brings, in plain words, for whoever has it. */
export function givesWords(g: Gives, of = 'this province'): string[] {
  if (g.shut) return [`${g.shut}: it brings in nothing.`];
  const out: string[] = [];
  if (g.trade + g.output > 0) out.push(`${money(g.trade)} a year from visitors${g.output > 0 ? `, and ${money(g.output)} of business round it` : ''}`);
  if (g.living >= 0.05) out.push(`People live better: +${points(g.living)}`);
  if (g.trust >= 0.05) out.push(`Trust in the government: +${points(g.trust)}`);
  if (g.calm > 0) out.push(`Calms ${of}: -${points(g.calm)} unrest`);
  return out;
}
function Row({ id, name, kind, says, g, of, ban }: { id: string; name: string; kind: string; says: string; g: Gives; /** Its province. */ of?: string; ban?: boolean }) {
  const me = playerActor(), who = useWorldStore.getState().nations.get(g.holder)?.name ?? '', mine = g.holder === me;
  return (
    <div className="flex gap-3 border-b border-th-hair py-2" data-testid="landmark-card">
      <Shot src={shot(id)} className="h-[72px] w-[96px] shrink-0 object-cover" />
      <div className="min-w-0 text-th-label">
        <div className="text-th-row font-semibold">{name}</div>
        <div className="text-th-muted">{kind}. {says}</div>
        <ul className="mt-1">{givesWords(g, of).map((w) => <li key={w}>{w}</li>)}</ul>
        <div className="mt-1 text-th-muted">{mine ? (g.taken ? 'It works for us while we hold it: less than it would for its own country, because its people are angry.' : 'It works for us.') : `It works for ${who}. Whoever holds ${ban ? 'this zone' : of ?? 'the province'} gets it.`}{ban ? ' Nobody can build on its zone.' : ''}</div>
      </div>
    </div>
  );
}
export const KnownBy = ({ l }: { l: Landmark }) => <Row id={`lm-${l.piece}`} name={l.name} kind={LANDMARK_GIVES[l.kind].label} says={l.says} g={landmarkGives(l)} of={useWorldStore.getState().provinces.get(l.pid)?.name} />;
export const WonderRow = ({ w }: { w: Wonder }) => <Row id={`nat-${w.piece}`} name={w.name} kind={WONDER_GIVES.label} says={w.says} g={wonderGives(w)} ban />;

/** For the table: what a province is known for, first among what stands there, with the first thing it brings. */
export function knownFor(pid: number): { id: string; name: string; says: string; gain: string; ours: boolean }[] {
  const one = (id: string, name: string, says: string, g: Gives) => ({ id, name, says, ours: g.holder === playerActor(), gain: g.shut ? 'Brings nothing now' : `${money(g.trade + g.output)} a year` }), w = wonderIn(pid);
  return [...landmarksSeen(pid).map((l) => one(`lm-${l.piece}`, l.name, l.says, landmarkGives(l))), ...(w ? [one(`nat-${w.piece}`, w.name, w.says, wonderGives(w))] : [])];
}

/** `zone`: the zone whose own card stands below, which shows what is on it. */
export function LandmarksBlock({ pid, zone }: { pid: number; zone?: number | null }) {
  useUnitStore((s) => s.rev); useSimStore((s) => Math.floor(s.gameHours / 24));
  const below = zone == null ? [] : landmarksSeen(pid, zone), list = landmarksSeen(pid).filter((l) => !below.includes(l)), known = wonderIn(pid), w = known?.zone === zone ? undefined : known;
  if (!list.length && !w) return null;
  return <div className="mb-2">{list.map((l) => <KnownBy key={l.piece} l={l} />)}{w && <WonderRow w={w} />}<p className="pt-1 text-th-label text-th-muted">Visitors stay away as goods do: in a war, under sanctions, behind a blockade. A siege or a nuclear weapon stops it all.</p></div>;
}
