/** Build mode on the ground (SPEC 3.4): pick a building tool, every zone of the picked province lights green or red (with the reason),
 *  click a zone = it is queued. Shift keeps the tool; right-click or Esc puts it down. */
import { create } from 'zustand';
import { buildOptions, build, zoneChoices, revenueOf, type BuildOption } from '@/store/buildings';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { shiftHeld } from '@/store/queue';

export const BUILD_TABS = ['Economy', 'Military', 'Civic'] as const;
export type BuildTab = (typeof BUILD_TABS)[number];

export const useBuildTool = create<{ on: boolean; tab: BuildTab; code: string | null; msg: string }>(() => ({ on: false, tab: 'Economy', code: null, msg: '' }));

const tabOf = (group: string, earns: boolean): BuildTab => (group === 'Military' ? 'Military' : group === 'Society' || group === 'State' || group === 'Public life' || group === 'Settlement' ? 'Civic' : earns || group === 'Transport' || group === 'Power' ? 'Economy' : 'Civic');

/** The icon strip for a province: seven or fewer visible, the rest scroll. Earners first, best payback first. */
export function toolsFor(pid: number, tab: BuildTab): (BuildOption & { perYear: number })[] {
  const nation = playerActor() ?? '';
  const atSea = !!useWorldStore.getState().provinces.get(pid)?.isSea;
  return buildOptions(pid)
    .filter((o) => !!BUILDING_BY_CODE.get(o.code)!.atSea === atSea)
    .map((o) => ({ ...o, perYear: revenueOf(o.code, pid, nation).revenue }))
    .filter((o) => tabOf(o.group, o.perYear > 0) === tab)
    .sort((a, b) => Number(b.ok) - Number(a.ok) || b.perYear / Math.max(1, b.cost) - a.perYear / Math.max(1, a.cost));
}

export function toggleBuildMode(on?: boolean) {
  const next = on ?? !useBuildTool.getState().on;
  useBuildTool.setState({ on: next, code: null, msg: '' });
}
export const pickTool = (code: string | null) => useBuildTool.setState({ code, msg: '' });

/** Zone reasons for the lit map: null = legal (green), text = why not (red). */
export function zoneReasons(code: string, pid: number): Record<number, string | null> {
  return Object.fromEntries(zoneChoices(code, pid).map((c) => [c.zone.id, c.reason]));
}

/** A zone was clicked with the tool in hand. */
export function placeAt(pid: number, zone: number): { ok: boolean; reason?: string } {
  const { code } = useBuildTool.getState();
  if (!code) return { ok: false, reason: 'Pick a building first' };
  const r = build(code, pid, undefined, zone);
  useBuildTool.setState({ msg: r.ok ? '' : r.reason ?? 'Not possible' });
  if (r.ok && !shiftHeld) useBuildTool.setState({ code: null });
  return r;
}
void useUIStore;
