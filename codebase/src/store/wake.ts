/**
 * What an opened campaign must work out again before anyone looks at it. The stores hand each other small lists (what spies stir up, which goods fail
 * to arrive, who governs) and some of those were made while the save was still being read: with no clock, no map, nobody's trade. Everything is
 * made once more here, when all of it is in, so an opened game says the same as the one that was saved.
 */
import { settleUnits } from '@/store/unitStore';
import { publishTradeView } from '@/sim/trade';
import { tradeView } from '@/sim/tradeView';
import { resetPops } from '@/sim/popsView';
import { publish as publishBuildings } from '@/store/buildings';
import { republishBlockade } from '@/store/blockades';
import { useArmsStore } from '@/store/armsStore';
import { useCovertStore } from '@/store/covertStore';
import { useEconomyStore } from '@/store/economyStore';
import { useEmblemStore } from '@/store/emblemStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { forgetMoods } from '@/store/politicsStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';
import { publishEvents } from '@/store/worldEvents';
import { tradeBooks } from '@/store/tradeTurn';

export function wakeCampaign(): void {
  useRegimeStore.getState().syncOverrides();
  useEmblemStore.getState().publish(useSimStore.getState().gameHours);
  useCovertStore.getState().publish();
  useArmsStore.getState().publish();
  useNuclearStore.getState().publish();
  settleUnits(); // a save from before the rule of three stands by it too
  publishEvents();
  publishBuildings(useSimStore.getState().gameHours);
  republishBlockade();
  publishTradeView(tradeView());
  tradeBooks();
  resetPops();
  forgetMoods();
  useEconomyStore.getState().recompute();
}
