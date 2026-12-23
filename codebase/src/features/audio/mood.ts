/** Which music belongs to this moment: read off the state of the world, and nothing else. */
import { SOUND, type Mood } from '@/config/sound';
import { bandRank } from '@/sim/wwpi';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { ourBattles } from '@/store/hudFacts';
import { useReign } from '@/store/reign';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useStatecraft } from '@/store/statecraft';
import { useVictories } from '@/store/victories';
import { useWwpiStore } from '@/store/wwpiStore';

/** By the clock of the player's own computer. */
export const isNight = (hour: number): boolean => hour >= SOUND.night[0] || hour < SOUND.night[1];
export const ourWars = (me: string): string[] => Object.entries(useDiplomacyStore.getState().wars).filter(([, w]) => [w.attacker, w.defender, ...w.attackerAllies, ...w.defenderAllies].includes(me)).map(([k]) => k);

/** The hour of our last fight, so that a war of long pauses falls quiet between them. */
let fought = -Infinity;
export const forgetFights = (): void => { fought = -Infinity; };
export function moodNow(clockHour: number = new Date().getHours()): Mood {
  if (useSessionStore.getState().screen !== 'playing') return 'title';
  const me = playerActor() ?? '', h = useSimStore.getState().gameHours, V = useVictories.getState(), end = useReign.getState().end;
  if (end) return end.cause === 'world' ? 'victory' : 'defeat';
  if (V.won && !V.on) return V.won.nation === me ? 'victory' : 'defeat';
  if (fought > h) fought = -Infinity;
  if (ourWars(me).length) { if (ourBattles(me).length) fought = h; return h - fought <= SOUND.hot * 168 ? 'war' : 'tense'; }
  const threatened = useStatecraft.getState().ultimatums.some((u) => (u.from === me || u.to === me) && (u.state === 'sent' || u.state === 'countered'));
  if (threatened || bandRank(useWwpiStore.getState().band) >= 2) return 'tense';
  return isNight(clockHour) ? 'night' : 'day';
}
