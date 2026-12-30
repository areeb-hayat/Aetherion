/** OBJECTIVES, DILEMMAS, REPUTATION, LEGACY, NEWSPAPER (queue I1-I5). Every number. */
/** The name the player sees (owner, 2026-12-24: "for now"). index.html, tauri.conf.json, package.json, scripts/release.mjs and the guide say the same (a check reads them). The identifier, the save folder and the storage keys keep the first name, "aetherion": saves hang on them. */
export const NAME = 'Daisy Doctrine';
export const LINE = ['They love us.', 'They love us not.'] as const;
/** The number on the title and the installer; package.json, tauri.conf.json and Cargo.toml say the same (a check reads all four). */
export const VERSION = '0.13.0';
export const META = {
  objectives: { maxActive: 3, dropCost: { rep: -3, unrest: 1 }, offerCount: 5 },
  dilemmas: { monthlyChance: 0.7, deadlineDays: 30, keep: 60, maxOpen: 4, repeatDays: 120, balanceShare: 0.15, /** A growth measure taken again gives this part of the last one, and never less than that. */ worn: 0.6, wornLeast: 0.25 },
  reputation: {
    brokeTreaty: -12, brokePledge: -8, keptPledge: 4, keptTreaty: 3, keptYears: 2,
    /** Opinion others hold: global rep x this + trust(a>b) x trustWeight. */
    repWeight: 0.08, trustWeight: 0.1, decayPerMonth: 0.97, logKeep: 200,
  },
  legacy: { weights: { prosperity: 0.2, living: 0.15, security: 0.15, standing: 0.15, expansion: 0.05, stability: 0.15, solvency: 0.15 } },
  newspaper: {
    /** Whose news each paper carries: that of the countries nearest to these. */
    near: { europe: ['DEU', 'ITA', 'GBR', 'SWE'], northamerica: ['USA', 'CAN'], eurasia: ['RUS', 'KAZ', 'UKR'], eastasia: ['CHN', 'JPN', 'VNM', 'IDN'], southasia: ['IND'], middleeast: ['SAU', 'EGY', 'IRN', 'TUR'], africa: ['NGA', 'MAR', 'KEN', 'ZAF'], latinamerica: ['BRA', 'MEX', 'COL', 'ARG'], oceania: ['AUS', 'NZL'] },
    regions: [
      { id: 'europe', label: 'Europe', source: 'DEU' }, { id: 'northamerica', label: 'North America', source: 'USA' },
      { id: 'eurasia', label: 'Russia and Eurasia', source: 'RUS' }, { id: 'eastasia', label: 'East Asia', source: 'CHN' },
      { id: 'southasia', label: 'South Asia', source: 'IND' }, { id: 'middleeast', label: 'Middle East', source: 'SAU' },
      { id: 'africa', label: 'Africa', source: 'NGA' }, { id: 'latinamerica', label: 'Latin America', source: 'BRA' },
      { id: 'oceania', label: 'Oceania', source: 'AUS' },
    ],
    windowDays: 30, perIssue: 8, hostileBelow: -30, friendlyAbove: 30,
  },
} as const;
