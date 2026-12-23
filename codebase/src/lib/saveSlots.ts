/**
 * What a save is, without saying where it is kept (lib/saveFiles does that). The campaign lives in some sixty stores, each a text under its own key;
 * a SAVE is all of them, word for word, with a few lines about itself in front. Loading puts them back and starts the page again, so every store
 * wakes exactly as it does on a fresh start. Pure functions, so the checks can run them.
 */
import { SAVES } from '@/config/ui';

export interface StorageLike {
  readonly length: number;
  key(i: number): string | null;
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

/** 'week': written after every turn, the last few kept. 'named': made by the player. 'now': the running campaign with the orders given since the last turn. */
export type SaveKind = 'week' | 'named' | 'now';
export interface SaveMeta {
  id: string; // also the name of the file
  kind: SaveKind;
  label: string;
  savedISO: string;
  nation: string | null;
  gameHours: number;
  turn: number;
  /** The campaign it belongs to (when it was begun). */
  campaign: string | null;
  dataVersion: number;
  rulesVersion: number;
  /** A small picture of the map, as a data address. */
  picture?: string;
}
export type SaveBlob = Record<string, string>;

const isCampaignKey = (k: string) => SAVES.campaignKeyPrefixes.some((p) => k.startsWith(p)) && !SAVES.excludedKeyPrefixes.some((p) => k.startsWith(p));

/** Every campaign key currently in storage, verbatim. */
export function captureCampaign(st: StorageLike): SaveBlob {
  const out: SaveBlob = {};
  for (let i = 0; i < st.length; i++) {
    const k = st.key(i);
    if (k && isCampaignKey(k)) out[k] = st.getItem(k) ?? '';
  }
  return out;
}

export interface SaveInfo { nation: string | null; gameHours: number; turn: number; campaign: string | null; label?: string; picture?: string }

const safe = (s: string) => s.replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
export const nowId = (campaign: string | null) => `now-${safe(campaign ?? 'none')}`;
export const QUICK_ID = 'named-quick';
export const weekId = (campaign: string | null, turn: number) => `week-${safe(campaign ?? 'none')}-${String(turn).padStart(5, '0')}`;
export const namedId = (now = new Date()) => `named-${safe(now.toISOString())}`;

export function metaFor(id: string, info: SaveInfo, now = new Date()): SaveMeta {
  const kind: SaveKind = id.startsWith('now') ? 'now' : id.startsWith('week') ? 'week' : 'named';
  return {
    id, kind, label: info.label ?? '', savedISO: now.toISOString(), nation: info.nation, gameHours: info.gameHours, turn: info.turn, campaign: info.campaign,
    dataVersion: SAVES.dataVersion, rulesVersion: SAVES.rulesVersion, ...(info.picture ? { picture: info.picture } : {}),
  };
}

/** Which saves to throw away: each campaign keeps its last few weeks, and what was written between turns only until the next week is. */
export function spare(list: readonly SaveMeta[]): string[] {
  const by = new Map<string | null, SaveMeta[]>();
  for (const m of list) if (m.kind === 'week') by.set(m.campaign, [...(by.get(m.campaign) ?? []), m]);
  const old = list.filter((m) => m.kind === 'now' && (by.get(m.campaign) ?? []).some((w) => w.savedISO > m.savedISO)).map((m) => m.id);
  return [...[...by.values()].flatMap((l) => newest(l).slice(SAVES.weeksKept).map((m) => m.id)), ...old];
}

export const newest = (list: readonly SaveMeta[]): SaveMeta[] => [...list].sort((a, b) => b.savedISO.localeCompare(a.savedISO));

/** Was it made on another map or under other rules? */
export const isStale = (m: Pick<SaveMeta, 'dataVersion' | 'rulesVersion'>) => m.dataVersion !== SAVES.dataVersion || m.rulesVersion !== SAVES.rulesVersion;
/** Why it cannot be loaded, in the player's words. */
export const staleReason = (m: Pick<SaveMeta, 'dataVersion' | 'rulesVersion'>): string =>
  m.dataVersion !== SAVES.dataVersion ? 'This save is from another map. Start a new campaign.' : 'This save is from an older version of the rules. Start a new campaign.';

/** What "Continue" opens: the newest save made on this map under these rules, whatever its kind. */
export const toContinue = (list: readonly SaveMeta[]): SaveMeta | null => newest(list).find((m) => !isStale(m)) ?? null;

/** Put a save's texts in place of the campaign in storage. Refused, with nothing touched, if it is not a whole save of this map and these rules. */
export function restoreCampaign(st: StorageLike, meta: Pick<SaveMeta, 'dataVersion' | 'rulesVersion'>, blob: SaveBlob | null): boolean {
  if (!blob || typeof blob !== 'object' || !blob['aetherion.session.v1'] || isStale(meta)) return false;
  for (const k of Object.keys(captureCampaign(st))) st.removeItem(k);
  for (const [k, v] of Object.entries(blob)) if (isCampaignKey(k)) st.setItem(k, v);
  return true;
}
