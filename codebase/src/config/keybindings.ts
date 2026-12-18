/** Central keyboard map (TDD Ch.08). Add/rebind shortcuts in ONE place.
 *  `KEYS` is the LIVE map the game reads on every keypress; the settings screen
 *  rewrites it through `applyBindings` (overrides persist in settingsStore). */
export const DEFAULT_KEYS = {
  togglePanels: 'KeyH',
  toggleEventLog: 'KeyL',
  toggleBriefing: 'KeyI',
  buildMode: 'KeyB',
  recruit: 'KeyR',
  connect: 'KeyC',
  minimap: 'KeyM',
  reveal: 'KeyF',
  nextAlert: 'Comma',
  togglePost: 'KeyP',
  deselect: 'Escape',
  pause: 'Space',
  endTurn: 'Enter',
  aim: 'KeyT',
  nextIdle: 'Tab',
  centreIdle: 'Period',
  speed1: 'Digit1',
  speed2: 'Digit2',
  speed3: 'Digit3',
  saveGame: 'F5',
  gameMenu: 'F10',
} as const;

export type KeyAction = keyof typeof DEFAULT_KEYS;
export type KeyMap = Record<KeyAction, string>;

/** What each action is called to a person (settings screen + HUD hints). */
export const KEY_LABELS: Record<KeyAction, string> = {
  togglePanels: 'Hide / show the interface',
  toggleEventLog: 'Event log',
  toggleBriefing: 'Briefing',
  buildMode: 'Build mode',
  recruit: 'Recruit bar',
  connect: 'Connect (road / rail / canal)',
  minimap: 'Minimap',
  reveal: 'Fog: reveal all',
  nextAlert: 'Centre on the next alert',
  togglePost: 'Diplomatic post',
  deselect: 'Deselect / close menu',
  pause: 'Pause / resume',
  endTurn: 'End turn',
  aim: 'Strike aim: all / artillery / armour',
  nextIdle: 'Next idle unit (Shift: previous)',
  centreIdle: 'Centre on next unit needing orders',
  speed1: 'Speed 1',
  speed2: 'Speed 2',
  speed3: 'Speed 3',
  saveGame: 'Quick save',
  gameMenu: 'Game menu',
};

export const KEYS: KeyMap = { ...DEFAULT_KEYS };

/** Replace the live map: defaults, then any overrides for known actions. */
export function applyBindings(overrides: Partial<KeyMap> = {}) {
  Object.assign(KEYS, DEFAULT_KEYS);
  for (const a of Object.keys(DEFAULT_KEYS) as KeyAction[]) {
    const v = overrides[a];
    if (typeof v === 'string' && v) KEYS[a] = v;
  }
}

/** Short face for a key code: KeyH → H, Digit1 → 1, Space → Space. */
export const keyFace = (code: string) => code.replace(/^Key|^Digit/, '');

/** The action already using `code`, if any (a rebind must not collide). */
export function keyOwner(code: string, except?: KeyAction): KeyAction | null {
  for (const a of Object.keys(KEYS) as KeyAction[]) if (a !== except && KEYS[a] === code) return a;
  return null;
}
