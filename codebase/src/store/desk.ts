/** What lies on the table at the bottom: the job being done at a place, and whether the full sheet of the picked thing is raised at the right. */
import { create } from 'zustand';
import { useBasePanel } from '@/store/basePanel';
import { useBuildAsk } from '@/store/buildAsk';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';

export type Job = 'build' | 'recruit' | 'defend' | 'connect';
/** The tabs of a province's page (features/pages/PlacePage). */
export const PLACE_TABS = [['overview', 'Overview'], ['people', 'People'], ['economy', 'Economy'], ['buildings', 'Buildings'], ['units', 'Units']] as const;
export type PlaceTab = (typeof PLACE_TABS)[number][0];
export const useDesk = create<{ /** The page of the picked province, and the tab it is open at. */ place: PlaceTab | null; /** The full sheet is up; it stays up from one thing to the next until it is put away. */ full: boolean; job: Job | null }>(() => ({ place: null, full: false, job: null }));
export const openPlace = (place: PlaceTab | null) => useDesk.setState({ place });
export const setJob = (job: Job | null) => useDesk.setState({ job, place: null });
/** Put away the thing that is picked. */
export function clearDesk() { useBasePanel.setState({ pid: null }); const m = useUnitMarkerStore.getState(); if (m.group.length) m.setGroup([]); if (m.selectedUnit) m.selectUnit(null); useUIStore.setState({ selectedProvinceId: null }); }
// a job belongs to the place it was begun at; one asked for before the place was picked begins there
useUIStore.subscribe((s, p) => { if (s.selectedProvinceId !== p.selectedProvinceId) useDesk.setState({ place: null, job: useBuildAsk.getState().pid === s.selectedProvinceId && s.selectedProvinceId !== null && useBuildAsk.getState().code !== null ? 'build' : null }); });
useBuildAsk.subscribe((s) => { if (s.pid !== null && s.code !== null && s.pid === useUIStore.getState().selectedProvinceId) useDesk.setState({ job: 'build' }); });
// a unit picked, on the page of a province too, is picked on the map
useUnitMarkerStore.subscribe((s, p) => { if (s.selectedUnit && s.selectedUnit !== p.selectedUnit) useDesk.setState({ place: null }); });
