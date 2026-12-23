/** The tokens as CSS variables, so Tailwind's th-* classes and raw CSS read one source (config/tokens). Called once at boot. */
import { color, font, motion, radius, shape, size, theme, type GroundName } from './tokens';

const kebab = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
const block = (ground: GroundName): string => Object.entries(theme[ground]).map(([k, v]) => `--th-${kebab(k)}:${v};`).join('') + `--th-outline:${shape.outline} solid ${theme[ground].line};`;

/** The whole stylesheet as text (also what the check reads): paper everywhere, dark on what is `.on-bar`, and paper again on an `.on-paper` inside a bar. */
export const themeCss = (): string =>
  `:root{--th-meter-h:${shape.meterHeight};--th-dur:${shape.durationMs}ms;--th-radius:${radius.button};--th-chip-radius:4px;--th-card-radius:${radius.card};--th-shadow-panel:${shape.shadow.panel};--th-shadow-card:${shape.shadow.card};--th-shadow-btn:${shape.shadow.button};--edge:${size.edge}px;--font-title:${font.title};--ease-out:cubic-bezier(${motion.ease.out.join(',')});}` +
  `:root,.on-paper{${block('paper')}}.on-bar{${block('bar')}}`;

export function injectCssVariables() {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(color)) root.style.setProperty(`--c-${kebab(k)}`, v);
  if (document.getElementById('th-vars')) return;
  const el = document.createElement('style'); el.id = 'th-vars'; el.textContent = themeCss(); document.head.appendChild(el);
}
