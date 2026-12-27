/** What the interface says without being asked: what End turn will do. It reads and changes nothing. */
import { STOCKS, TURN_DAYS, type StockId } from '@/config/stockpiles';
import { useBuildingStore } from '@/store/buildings';
import { comingFights, fightAt, seaFights } from '@/store/battles';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { battleClusters } from '@/store/landWar';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';

const HOURS = TURN_DAYS * 24;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const now = () => useSimStore.getState().gameHours;

export const stockLabel = (id: StockId): string => STOCKS[id].label;

/** Battles we are in. */
export const ourBattles = (me: string): { pids: number[]; attacker: string; defender: string; coming?: boolean }[] => [
  ...landBattles(me),
  // those that begin when the turn ends, and the fights between fleets
  ...(me === playerActor() ? [...comingFights(), ...seaFights().map((x) => x.cell)].flatMap((pid) => { const f = fightAt(pid); return f ? [{ pids: [pid], attacker: f.attacker, defender: f.defender, coming: f.coming }] : []; }) : []),
];
const landBattles = (me: string) => battleClusters().filter((c) => { const w = useDiplomacyStore.getState().wars; return Object.values(w).some((x) => { const a = [x.attacker, ...x.attackerAllies], d = [x.defender, ...x.defenderAllies]; return (a.includes(me) || d.includes(me)) && [...a, ...d].includes(c.attacker) && [...a, ...d].includes(c.defender); }); });

/** What the turn about to run will finish and what goes on: "4 orders finish, 1 battle goes on". */
/** The line on the button: orders given this turn and what this turn will finish. */
export const endSays = (me: string): string => turnWill(me);
export function turnWill(me: string): string {
  const h = now(), end = h + HOURS, units = useUnitStore.getState().units;
  let done = 0;
  for (const u of units) {
    if (u.nation !== me || !u.order) continue;
    const o = u.order as { arrive?: number; until?: number };
    if ((o.arrive ?? o.until ?? Infinity) <= end) done++;
  }
  done += Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === me && s.doneAt > h && s.doneAt <= end).length;
  const b = ourBattles(me).length;
  const fights = b ? count(b, 'battle on', 'battles on') : '';
  return done ? `${done} done${fights ? `, ${fights}` : ' next turn'}` : fights || 'Nothing finishes yet';
}
