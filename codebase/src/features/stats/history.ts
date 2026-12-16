/** Monthly history for the stats page: a read of the campaign's statistics store (P-006).
 *  The store records it; this only adds a year axis for the charts. */
import { useMemo } from 'react';
import { useStatsStore, type Sample as StoreSample } from '@/store/statsStore';

export type Sample = StoreSample & { year: number };

export function useHistory(): Sample[] {
  const samples = useStatsStore((s) => s.samples);
  return useMemo(() => samples.map((s) => ({ ...s, year: s.t / (24 * 365) })), [samples]);
}
