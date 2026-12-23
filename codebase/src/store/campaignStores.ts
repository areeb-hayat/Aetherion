/** Every store a campaign is kept in: what a loaded game wakes, and what taking an order back restores (S13). */
import { useTradeState } from '@/store/tradeState';
import { usePolicyStore } from '@/store/policyStore';
import { useSecurity } from '@/store/security';
import { useOrgStore } from '@/store/orgStore';
import { usePeopleStore } from '@/store/peopleStore';
import { useReputation } from '@/store/reputation';
import { useRefugeeStore } from '@/store/refugees';
import { useOverseasStore } from '@/store/overseas';
import { useRoadStore } from '@/store/roadStore';
import { useEmblemStore } from '@/store/emblemStore';
import { useWwpiStore } from '@/store/wwpiStore';
import { useCovertStore } from '@/store/covertStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { useArmsStore } from '@/store/armsStore';
import { useMemoryStore } from '@/store/memoryStore';
import { useDilemmas } from '@/store/dilemmas';
import { useWarfare } from '@/store/warfare';
import { useStatsStore } from '@/store/statsStore';
import { useTimeline } from '@/store/timeline';
import { useReign } from '@/store/reign';
import { useLegacy } from '@/store/legacy';
import { useRiverPorts } from '@/store/riverPorts';
import { useTransition } from '@/store/transition';
import { useEconomyStore } from '@/store/economyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useBoosts } from '@/store/boosts';
import { useBuildingStore } from '@/store/buildings';
import { useResearchStore } from '@/store/research';
import { useUnitStore } from '@/store/unitStore';
import { usePretexts } from '@/store/pretexts';
import { useObjectives } from '@/store/objectives';
import { useGovCard } from '@/store/newGovernment';
import { useStockpiles } from '@/store/stockpiles';
import { useAccount } from '@/store/accountState';
import { useAiCampaign } from '@/store/aiCampaign';
import { useAiTreasury } from '@/store/aiTreasury';
import { useAssaults } from '@/store/assault';
import { useBlockades } from '@/store/blockades';
import { useBonds } from '@/store/bonds';
import { useDeals } from '@/store/dealState';
import { useGoals } from '@/store/goals';
import { useHome } from '@/store/home';
import { useProjects } from '@/store/projects';
import { useVictories } from '@/store/victories';
import { useStories } from '@/store/stories';
import { useWorldEvents } from '@/store/worldEvents';
import { useLandBattles } from '@/store/landBattles';
import { useManpower } from '@/store/manpower';
import { useOccupation } from '@/store/occupation';
import { usePlants } from '@/store/plants';
import { usePrestige } from '@/store/prestige';
import { useRegions } from '@/store/regions';
import { useRelief } from '@/store/relief';
import { useSieges } from '@/store/siegeWar';
import { useStanding } from '@/store/standing';
import { useStatecraft } from '@/store/statecraft';
import { useMarket } from '@/store/stockTrade';
import { useTraining } from '@/store/training';
import { useWarLedger } from '@/store/warLedger';
import { useDialogueStore } from '@/store/dialogueStore';

export interface Kept { getState: () => object; setState: (s: object) => void; persist: { getOptions: () => { name?: string; version?: number; storage?: { setItem: (k: string, v: unknown) => unknown }; partialize?: (s: never) => unknown }; rehydrate: () => unknown } }
/** Every store of a campaign, in the order a loaded game wakes them. */
export const CAMPAIGN = [
  useStories, useWorldEvents, useTradeState, usePolicyStore, useSecurity, useOrgStore, usePeopleStore, useReputation, useRefugeeStore, useOverseasStore, useRoadStore, useEmblemStore, useWwpiStore, useCovertStore, useNuclearStore, useArmsStore, useMemoryStore, useDilemmas, useWarfare, useStatsStore, useTimeline, useReign, useLegacy, useRiverPorts, useTransition, useEconomyStore, usePoliticsStore, useDiplomacyStore, useRegimeStore, useBoosts, useBuildingStore, useResearchStore, useUnitStore, usePretexts, useObjectives, useGovCard, useStockpiles, useAccount, useAiCampaign, useAiTreasury, useAssaults, useBlockades, useBonds, useDeals, useGoals, useHome, useProjects, useVictories, useLandBattles, useManpower, useOccupation, usePlants, usePrestige, useRegions, useRelief, useSieges, useStanding, useStatecraft, useMarket, useTraining, useWarLedger, useDialogueStore,
] as unknown as Kept[];
