/**
 * WHAT CERTAIN BUILDINGS DO BESIDES MONEY AND MOOD (owner, 2026-12-24: "add more such feature across all domains to make everything realistic").
 * Each of these promised something on its card that nothing in the game did. Our picks; the same for every country. Only what stands, works and is ours counts.
 */
export const WORK = {
  /** Brigades in the province of a working hospital, or the next one, get their losses back this many times as fast. */
  hospital: { code: 'CIV-01', heal: 1.5, /** How likely a fever breaks out where one stands, against anywhere else. */ fever: 0.5 },
  /** ...and a flood where a dam holds the river. */
  dam: { code: 'PWR-05', floods: 0.4 },
  /** Troops within `near` km of a supply depot are fed as if they stood `further` km closer to home. */
  depot: { code: 'TRN-06', near: 400, further: 150 },
  /** A radar station warns like a radar vehicle (config/warfare EW.radar): no surprise from the air within this, and air defence that fires better. */
  radar: { code: 'MIL-05', km: 300 },
  /** A central bank takes this share off what the state pays on its debt. A second one does nothing more. */
  bank: { code: 'GOV-05', interest: 0.1 },
  /** Police, prisons and cyber commands catch foreign agents: this much of the chance to a point of security, up to `most`. */
  guard: { perPoint: 0.04, most: 0.2 },
} as const;
