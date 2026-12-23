/** Theme-aware stand-ins for the legacy `color.*` tokens, for inline styles
 *  (`style={{ color: color.ally }}`). Each resolves to a --th-* CSS variable, so
 *  the value follows the ground it stands on. Panels import `themed as color` from here. */
const v = (name: string) => `var(--th-${name})`;
export const themed = {
  ally: v('good'), teal: v('good'),
  high: v('war'), crimson: v('war'), critical: v('war'), enemy: v('war'), warning: v('war'),
  gold: v('muted'), goldLight: v('ink'), offWhite: v('ink'), white: v('ink'),
  slate: v('muted'), neutralGrey: v('muted'),
  codeBlue: v('info'), info: v('info'),
  steel: v('hair'), navy: v('panel'), ink: v('ink'), codeDark: v('header'),
} as const;
