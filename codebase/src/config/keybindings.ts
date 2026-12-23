/** Central keyboard map (TDD Ch.08). Add/rebind shortcuts in ONE place.
 *  `KEYS` is the LIVE map the game reads on every keypress; the settings screen
 *  rewrites it through `applyBindings` (overrides persist in settingsStore). */
export const DEFAULT_KEYS = {
  overview: 'Digit1',
  economy: 'Digit2',
  military: 'Digit3',
  diplomacy: 'Digit4',
  endTurn: 'Enter',
  advisor: 'Space',
  nextNeed: 'Tab',
  search: 'Slash',
  deselect: 'Escape',
  buildMode: 'KeyB',
  recruit: 'KeyR',
  waiting: 'KeyP',
  toggleBriefing: 'KeyI',
  toggleEventLog: 'KeyL',
  aim: 'KeyT',
  centreIdle: 'Period',
  nextAlert: 'Comma',
  minimap: 'KeyM',
  togglePanels: 'KeyH',
  reveal: 'KeyF',
  names: 'KeyN',
  saveGame: 'F5',
  gameMenu: 'F10',
} as const;

export type KeyAction = keyof typeof DEFAULT_KEYS;
export type KeyMap = Record<KeyAction, string>;

/** What each action is called to a person (settings screen + HUD hints). */
export const KEY_LABELS: Record<KeyAction, string> = {
  overview: 'Overview',
  economy: 'Economy and build',
  military: 'Military',
  diplomacy: 'Diplomacy and trade',
  endTurn: 'End turn, or confirm an order',
  advisor: 'Do what the advisor says',
  nextNeed: 'Next thing that needs us (Shift: the one before)',
  search: 'Search',
  deselect: 'Back, then the game menu',
  buildMode: 'Build: pick a province',
  recruit: 'Recruit and buy',
  waiting: 'What waits for an answer',
  toggleBriefing: 'Briefing',
  toggleEventLog: 'History and reports',
  aim: 'What a strike goes for: all, guns or armour',
  centreIdle: 'Next unit without orders',
  nextAlert: 'Next place in the news',
  minimap: 'Small map',
  togglePanels: 'Hide or show the interface',
  reveal: 'Lift the fog of war',
  names: 'Hold: every place says its name',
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

/** Short face for a key code: KeyH → H, Digit1 → 1, Slash → /. */
const FACE: Record<string, string> = { Slash: '/', Period: '.', Comma: ',', Escape: 'Esc' };
export const keyFace = (code: string) => FACE[code] ?? code.replace(/^Key|^Digit/, '');

/** The action already using `code`, if any (a rebind must not collide). */
export function keyOwner(code: string, except?: KeyAction): KeyAction | null {
  for (const a of Object.keys(KEYS) as KeyAction[]) if (a !== except && KEYS[a] === code) return a;
  return null;
}
