/** Side-effect import: see guardCampaignData. Must be the first import in main.tsx. */
import { guardCampaignData } from '@/lib/saveSlots';

if (typeof localStorage !== 'undefined') {
  if (guardCampaignData(localStorage)) console.info('[saves] the world map changed: the previous campaign was discarded');
}
