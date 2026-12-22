/** Merchant ships hunted on the open sea (slice S8; war spec 24.3): pure arithmetic over config/tradeRules RAIDS. */
import { RAIDS as R } from '@/config/tradeRules';
export interface Hunter { type: string; strength: number }
const sum = (l: readonly Hunter[], by: Record<string, number>) => l.reduce((n, u) => n + (by[u.type] ?? 0) * u.strength, 0);
/** Share of a country's sea trade lost to raiders its own ships at sea do not keep off. */
export function raidLoss(raiders: readonly Hunter[], escorts: readonly Hunter[]): number {
  const free = Math.max(0, sum(raiders, R.worth) - sum(escorts, R.escort));
  return R.most * (free / (free + R.half));
}
