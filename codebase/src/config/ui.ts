/** Front-of-house tunables: save slots, difficulty, campaign horizon, settings defaults. */

export const SAVES = {
  /** Manual slots the player names/overwrites. */
  manualSlots: 6,
  /** Rolling autosaves kept (oldest is overwritten). */
  autosaveSlots: 3,
  /** Real-time seconds between rolling autosave snapshots while playing. */
  autosaveEverySec: 180,
  /** Every localStorage key with this prefix belongs to the campaign and is captured in a save. */
  campaignKeyPrefixes: ['aetherion.', 'aetherion-'] as const,
  /** …except these, which are the saves/settings themselves. */
  excludedKeyPrefixes: ['aetherion.slot', 'aetherion.settings'] as const,
  indexKey: 'aetherion.slots.v1',
  /** The WORLD DATA a save was made against. Province ids are positions in the
   *  map the ETL built, so a save from another map is meaningless: bump this
   *  whenever the ETL changes the province set (2 = districts merged into
   *  ~17k land provinces, scripts/etl/merge-provinces.md). The ETL writes the
   *  same number into world.json's meta and `pnpm check` fails if they drift. */
  dataVersion: 2,
  /** Live marker (outside the campaign keys: never saved, never cleared) of the
   *  data version the running campaign was started under. */
  liveDataKey: 'aetherion.settings.dataVersion',
  slotKeyPrefix: 'aetherion.slot.',
} as const;

export type Difficulty = 'easy' | 'normal' | 'hard';

export const DIFFICULTY: Record<Difficulty, { label: string; blurb: string; treasuryMult: number }> = {
  easy: { label: 'Gentle', blurb: 'Deeper reserves: room to learn the systems.', treasuryMult: 1.5 },
  normal: { label: 'Standard', blurb: 'The nation as the world found it.', treasuryMult: 1 },
  hard: { label: 'Grim', blurb: 'Thin reserves: every deficit bites sooner.', treasuryMult: 0.6 },
};
export const DEFAULT_DIFFICULTY: Difficulty = 'normal';

/** The campaign's horizon: surviving this long is a win (play can continue). */
export const CAMPAIGN = {
  horizonYears: 10,
  hoursPerYear: 8766,
} as const;

export type Graphics = 'auto' | 'high' | 'low';
/** Map art (trees, rocks and ground texture on the close-up map). 'auto' follows the graphics tier. */
export type MapArt = 'auto' | 'full' | 'light' | 'off';

export const SETTINGS_DEFAULTS = {
  masterVolume: 0.8,
  musicVolume: 0.6,
  sfxVolume: 0.8,
  graphics: 'auto' as Graphics,
  mapArt: 'auto' as MapArt,
  showTutorial: true,
};
