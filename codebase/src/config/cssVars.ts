/** The tokens as CSS variables, so Tailwind's th-* classes and raw CSS read one source (config/tokens). Called once at boot. */
import { grainUrl } from '@/lib/paperGrain';
import { MAP_LIGHT } from './mapLook';
import { color, font, LIGHTS, motion, radius, shape, size, theme, type LightName } from './tokens';

const kebab = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
const block = (light: LightName): string => {
  const t = theme[light], shade = (s: string) => s.replace(/C/g, t.shadow).replace(/L/g, t.sheen);
  return Object.entries(t).map(([k, v]) => `--th-${kebab(k)}:${v};`).join('')
    + Object.entries(MAP_LIGHT[light].marks).map(([k, v]) => `--map-${kebab(k)}:${v};`).join('')
    + `--th-outline:${shape.outline} solid ${t.line};--th-shadow-panel:${shade(shape.shade.panel)};--th-shadow-card:${shade(shape.shade.card)};--th-shadow-btn:${shade(shape.shade.button)};`;
};

/** The whole stylesheet as text (also what the check reads): the shapes once, the colours for each light. */
export const themeCss = (): string =>
  `:root{--th-meter-h:${shape.meterHeight};--th-dur:${shape.durationMs}ms;--th-radius:${radius.button};--th-chip-radius:${radius.button};--th-card-radius:${radius.card};--edge:${size.edge}px;--font-title:${font.title};--ease-out:cubic-bezier(${motion.ease.out.join(',')});}` +
  LIGHTS.map((l) => `${l === 'day' ? ':root,' : ''}[data-theme=${l}]{${block(l)}}`).join('');

export function injectCssVariables() {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(color)) root.style.setProperty(`--c-${kebab(k)}`, v);
  if (document.getElementById('th-vars')) return;
  root.style.setProperty('--th-paper', grainUrl(0.075)); // one sheet of paper under every surface
  const el = document.createElement('style'); el.id = 'th-vars'; el.textContent = themeCss(); document.head.appendChild(el);
}
/** Day or night, for everything drawn with the variables (the map listens to the setting itself). */
export const applyLight = (light: LightName): void => { if (typeof document !== 'undefined') document.documentElement.dataset.theme = light; };
