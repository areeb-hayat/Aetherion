import { useBuildingStore } from '@/store/buildings';
import { useAccount } from '@/store/accountState';
import { useDialogueStore } from '@/store/dialogueStore';
import { useDilemmas } from '@/store/dilemmas';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useGoals } from '@/store/goals';
import { usePoliticsStore } from '@/store/politicsStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useResearchStore } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { useStanding } from '@/store/standing';
import { useStockpiles } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';

/** Whatever shows figures of the country follows what they are read from, so an order given now changes them now. */
export function useNow(): void {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useSimStore((s) => s.treasury); useDiplomacyStore((s) => s.rev); usePoliticsStore((s) => s.rev); useBuildingStore((s) => s.sites); useResearchStore((s) => s.current);
  useDialogueStore((s) => s.pending); useDilemmas((s) => s.list); useGoals(); useStanding((s) => s.fronts); useUnitStore((s) => s.rev); useStockpiles((s) => s.rev); useRegimeStore((s) => s.rev); useEconomyStore((s) => s.ledger); useAccount((s) => s.week);
}
