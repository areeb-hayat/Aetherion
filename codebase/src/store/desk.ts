/** What lies on the table at the bottom: the job being done at a place, and whether the full sheet of the picked thing is raised at the right. */
import { create } from 'zustand';
import { useBasePanel } from '@/store/basePanel';
import { useBuildAsk } from '@/store/buildAsk';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';

export type Job = 'build' | 'recruit' | 'defend' | 'connect';
export const useDesk = create<{ /** The full sheet is up; it stays up from one thing to the next until it is put away. */ full: boolean; job: Job | null }>(() => ({ full: false, job: null }));
export const setJob = (job: Job | null) => useDesk.setState((s) => ({ job, full: job === 'defend' || job === 'connect' ? true : s.full }));
/** Put away the thing that is picked. */
export function clearDesk() { useBasePanel.setState({ pid: null }); const m = useUnitMarkerStore.getState(); if (m.group.length) m.setGroup([]); if (m.selectedUnit) m.selectUnit(null); useUIStore.setState({ selectedProvinceId: null }); }
// a job belongs to the place it was begun at; one asked for before the place was picked begins there
useUIStore.subscribe((s, p) => { if (s.selectedProvinceId !== p.selectedProvinceId) useDesk.setState({ job: useBuildAsk.getState().pid === s.selectedProvinceId && s.selectedProvinceId !== null && useBuildAsk.getState().code !== null ? 'build' : null }); });
useBuildAsk.subscribe((s) => { if (s.pid !== null && s.code !== null && s.pid === useUIStore.getState().selectedProvinceId) useDesk.setState({ job: 'build' }); });
