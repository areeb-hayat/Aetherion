/**
 * Named save slots. The campaign lives in ~a dozen persisted stores, each in its
 * own localStorage key; a SAVE is simply all of those keys, copied verbatim into
 * one slot record. LOADING writes them back and reloads the page, so every store
 * rehydrates exactly as it does on a browser refresh (the path the reload check
 * already proves). Pure functions over a Storage-like object so `pnpm check` can
 * run them headlessly.
 */
import { SAVES } from '@/config/ui';

export interface StorageLike {
  readonly length: number;
  key(i: number): string | null;
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export interface SlotMeta {
  id: string; // 'manual-1' | 'auto-0' …
  kind: 'manual' | 'auto';
  label: string;
  savedISO: string;
  nation: string | null;
  gameHours: number;
  bytes: number;
  /** World-data version the save was made against (absent on pre-merge saves). */
  dataVersion?: number;
}

type Index = Record<string, SlotMeta>;

export const manualId = (n: number) => `manual-${n}`;
export const autoId = (n: number) => `auto-${n}`;
export const allSlotIds = (): string[] => [
  ...Array.from({ length: SAVES.manualSlots }, (_, i) => manualId(i + 1)),
  ...Array.from({ length: SAVES.autosaveSlots }, (_, i) => autoId(i)),
];

const isCampaignKey = (k: string) =>
  SAVES.campaignKeyPrefixes.some((p) => k.startsWith(p)) &&
  !SAVES.excludedKeyPrefixes.some((p) => k.startsWith(p));

/** Every campaign key currently in storage, verbatim. */
export function captureCampaign(st: StorageLike): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < st.length; i++) {
    const k = st.key(i);
    if (k && isCampaignKey(k)) out[k] = st.getItem(k) ?? '';
  }
  return out;
}

export function readIndex(st: StorageLike): Index {
  try {
    const raw = st.getItem(SAVES.indexKey);
    return raw ? (JSON.parse(raw) as Index) : {};
  } catch {
    return {};
  }
}

const writeIndex = (st: StorageLike, idx: Index) => st.setItem(SAVES.indexKey, JSON.stringify(idx));

export interface SaveInfo {
  nation: string | null;
  gameHours: number;
  label?: string;
}

/** Write the current campaign into `id`. Returns the meta, or null if storage refused (quota). */
export function saveToSlot(st: StorageLike, id: string, info: SaveInfo, now = new Date()): SlotMeta | null {
  // `__dataVersion` is not a campaign key: restore reads it but never writes it back.
  const blob = JSON.stringify({ ...captureCampaign(st), __dataVersion: String(SAVES.dataVersion) });
  try {
    st.setItem(SAVES.slotKeyPrefix + id, blob);
  } catch {
    return null;
  }
  const meta: SlotMeta = {
    id,
    kind: id.startsWith('auto') ? 'auto' : 'manual',
    label: info.label ?? (id.startsWith('auto') ? 'Autosave' : 'Save'),
    savedISO: now.toISOString(),
    nation: info.nation,
    gameHours: info.gameHours,
    bytes: blob.length,
    dataVersion: SAVES.dataVersion,
  };
  const idx = readIndex(st);
  idx[id] = meta;
  writeIndex(st, idx);
  return meta;
}

/** Rolling autosave: overwrite the oldest of the auto slots (empty ones first). */
export function nextAutoSlot(st: StorageLike): string {
  const idx = readIndex(st);
  const ids = Array.from({ length: SAVES.autosaveSlots }, (_, i) => autoId(i));
  const empty = ids.find((id) => !idx[id]);
  if (empty) return empty;
  return ids.reduce((a, b) => (idx[a].savedISO <= idx[b].savedISO ? a : b));
}

/** Replace the live campaign keys with the slot's. False if the slot is empty/corrupt. */
export function restoreSlot(st: StorageLike, id: string): boolean {
  const raw = st.getItem(SAVES.slotKeyPrefix + id);
  if (!raw) return false;
  let blob: Record<string, string>;
  try {
    blob = JSON.parse(raw);
  } catch {
    return false;
  }
  if (!blob || typeof blob !== 'object' || !blob['aetherion.session.v1']) return false;
  // A save from another map (province ids differ) fails here, before anything is touched.
  if (blob.__dataVersion !== String(SAVES.dataVersion)) return false;
  for (const k of Object.keys(captureCampaign(st))) st.removeItem(k);
  for (const [k, v] of Object.entries(blob)) if (isCampaignKey(k)) st.setItem(k, v);
  return true;
}

/** True if the slot was made against another world map and can no longer be loaded. */
export const isStaleSlot = (m: SlotMeta) => m.dataVersion !== SAVES.dataVersion;

/**
 * Boot guard: the live campaign (the stores' own localStorage keys) belongs to
 * one world map. If it was started under another — or before the marker
 * existed, i.e. against the 49k-district map — its province ids point at the
 * wrong ground, so it is dropped and the game starts clean. Named slots are
 * kept (and shown as stale). Returns true if a campaign was discarded.
 */
export function guardCampaignData(st: StorageLike): boolean {
  const mark = st.getItem(SAVES.liveDataKey);
  let cleared = false;
  if (mark !== String(SAVES.dataVersion)) {
    for (const k of Object.keys(captureCampaign(st))) {
      st.removeItem(k);
      cleared = true;
    }
    st.setItem(SAVES.liveDataKey, String(SAVES.dataVersion));
  }
  return cleared;
}

export function deleteSlot(st: StorageLike, id: string) {
  st.removeItem(SAVES.slotKeyPrefix + id);
  const idx = readIndex(st);
  delete idx[id];
  writeIndex(st, idx);
}

/** Slots, newest first. */
export const listSlots = (st: StorageLike): SlotMeta[] =>
  Object.values(readIndex(st)).sort((a, b) => b.savedISO.localeCompare(a.savedISO));
