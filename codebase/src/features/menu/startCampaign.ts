/** A new campaign: every system starts from a clean slate, in this order. */
import { resetPrestige } from '@/store/prestige';
import { forgetLandmarks } from '@/store/landmarks';
import { useOrgStore } from '@/store/orgStore';
import { useMoods } from '@/store/moods';
import { useWwpiStore } from '@/store/wwpiStore';
import { useSessionStore } from '@/store/sessionStore';
import { useEconomyStore } from '@/store/economyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useBriefingStore } from '@/store/briefingStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useCovertStore } from '@/store/covertStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { useArmsStore } from '@/store/armsStore';
import { useMemoryStore } from '@/store/memoryStore';
import { useUnitStore } from '@/store/unitStore';
import { resetLandWar } from '@/store/landWar';
import { resetAirWar } from '@/store/airWar';
import { resetNavalWar } from '@/store/navalWar';
import { resetMarketWatch } from '@/store/marketWatch';
import { useSettingsStore } from '@/store/settingsStore';
import { resetInfluence } from '@/store/influence';
import { resetAgents } from '@/store/agentState';
import { seedAgents } from '@/store/agents';
import { resetQuarrels } from '@/store/quarrelState';
import { useUIStore } from '@/store/uiStore';
import { useNotificationStore } from '@/store/notificationStore';
import { openMarket as openStockMarket } from '@/store/stockTrade';
import { victoriesWeek } from '@/store/victories';
import { useSimStore } from '@/store/simStore';
import { closePage } from '@/store/pages';
import { useFirstSteps } from '@/store/firstSteps';

export function startCampaign(nation: string): void {
  useNotificationStore.setState({ toasts: [], log: [] });
  for (const s of [useEconomyStore, usePoliticsStore, useDiplomacyStore, useBriefingStore, useDialogueStore, useRegimeStore, useCovertStore, useNuclearStore, useArmsStore, useMemoryStore, useWwpiStore]) s.getState().reset();
  resetPrestige(); resetInfluence(); resetQuarrels(); resetAgents(); forgetLandmarks(); useMoods.getState().reset();
  useOrgStore.getState().reset();
  useSessionStore.getState().beginCampaign(nation, useSessionStore.getState().options);
  // The order of battle needs the player's nation: raised after it is set.
  useUnitStore.getState().reset();
  resetLandWar(); resetAirWar(); resetNavalWar(); resetMarketWatch();
  closePage(); seedAgents(); openStockMarket(); victoriesWeek(useSimStore.getState().gameHours); // (what we live on from abroad is bought from the first hour)
  useFirstSteps.setState({ at: useSettingsStore.getState().showTutorial ? 0 : null });
  useUIStore.getState().setFrontOverlay({ welcomeOpen: false, gameMenuOpen: false });
  useUIStore.setState({ selectedProvinceId: null, hoveredProvinceId: null, topic: null, subject: null, thing: null, pick: null, confirm: null, lens: 'overview', activeOverlay: 'sovereignty' });
}
