/** Diplomacy by clicking nations (SPEC 3.7): click a foreign province, a ring: Talk, Trade, Ally, Threaten, War. The colour is the likely answer:
 *  green = open and warm, amber = open but thin, red = refused (the reason is the tooltip). War asks for a second click. */
import { create } from 'zustand';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { ACTIONS } from '@/config/diplomacy';
import { tell } from '@/features/units/orderMove';
import type { IconName } from '@/ui/icons';

export type Tone = 'good' | 'fair' | 'bad';
export interface DipOrder { id: string; label: string; icon: IconName; action: string; tone: Tone; why?: string; confirm?: boolean }
const SET: [string, string, IconName, boolean?][] = [['talk', 'Talk', 'people'], ['trade', 'Trade', 'money'], ['ally', 'Ally', 'nation'], ['threaten', 'Threaten', 'info'], ['war', 'War', 'war', true]];
const ACTION: Record<string, string> = { talk: 'improve', trade: 'trade_agreement', ally: 'alliance', threaten: 'denounce', war: 'declare_war' };

export const useArmed = create<{ armed: string | null }>(() => ({ armed: null }));

export function dipOrders(target: string): DipOrder[] {
  const me = playerActor();
  if (!me || target === me) return [];
  const d = useDiplomacyStore.getState();
  const op = d.opinionOf(target, me);
  return SET.map(([id, label, icon, confirm]) => {
    const a = d.availability(ACTION[id], target);
    const min = ACTIONS.find((x) => x.id === ACTION[id])?.requires?.minOpinion;
    const tone: Tone = !a.ok ? 'bad' : min !== undefined && op < min + 15 ? 'fair' : 'good';
    return { id, label, icon, action: ACTION[id], tone, why: a.ok ? a.note : a.reason, confirm };
  });
}

/** Run one. War asks twice. Returns what happened in a few words. */
export function dipClick(target: string, o: DipOrder): string {
  if (o.confirm && useArmed.getState().armed !== o.id) { useArmed.setState({ armed: o.id }); return 'Click again to confirm'; }
  useArmed.setState({ armed: null });
  const r = useDiplomacyStore.getState().act(o.action, target);
  const ok = (r as { ok: boolean }).ok;
  const why = (r as { reason?: string }).reason;
  tell(ok ? `${o.label}: done` : (why ?? 'Refused'), '', ok ? 'INFO' : 'HIGH');
  return ok ? 'Done' : why ?? 'Refused';
}
