/**
 * Bridges the design tokens into CSS custom properties at runtime, so raw CSS
 * (the body backdrop, scrollbars, keyframes) reads from the SAME source as
 * Tailwind and the shaders. Call once at boot. Keeps tokens.ts the only place
 * a color/timing value is ever written.
 */
import { color, motion, radius, shape, theme, THEMES, type ThemeName } from './tokens';

const kebab = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();

export function injectCssVariables() {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(color)) root.style.setProperty(`--c-${kebab(k)}`, v);
  for (const [k, v] of Object.entries(radius)) root.style.setProperty(`--r-${k}`, v);
  root.style.setProperty('--ease-out', `cubic-bezier(${motion.ease.out.join(',')})`);
  root.style.setProperty('--ease-back', `cubic-bezier(${motion.ease.backOut.join(',')})`);
  root.style.setProperty('--dur-fast', `${motion.duration.fast}s`);
  root.style.setProperty('--dur-base', `${motion.duration.base}s`);
}

/** Variables derived from a theme: colours + the shape tokens that depend on it. */
function themeBlock(name: ThemeName): string {
  const t = theme[name];
  const d: string[] = [];
  for (const [k, v] of Object.entries(t)) d.push(`--th-${kebab(k)}:${v};`);
  d.push(`--th-outline:${shape.outline} solid ${t.ink};`);
  d.push(`--th-shadow-panel:${shape.panelOffset} ${shape.panelOffset} 0 ${t.shadow};`);
  d.push(`--th-shadow-card:${shape.cardOffset} ${shape.cardOffset} 0 ${t.shadow};`);
  d.push(`--th-shadow-btn:${shape.buttonOffset} ${shape.buttonOffset} 0 ${t.buttonShadowColor};`);
  return `[data-theme=${name}]{${d.join('')}}`;
}

/** The whole theme stylesheet as text (also what the check inspects). */
export const themeCss = (): string =>
  `:root{--th-hair-w:${shape.hairline};--th-meter-h:${shape.meterHeight};--th-dur:${shape.durationMs}ms;}` +
  THEMES.map(themeBlock).join('');

/** Install the theme stylesheet once, then select a theme. Call at boot and on change. */
export function applyTheme(name: ThemeName) {
  let el = document.getElementById('th-vars') as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = 'th-vars';
    el.textContent = themeCss();
    document.head.appendChild(el);
  }
  document.documentElement.dataset.theme = name;
}
