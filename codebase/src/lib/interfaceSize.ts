/** How big the interface is: the window itself is zoomed, so letters and lines stay sharp and the map keeps every dot of the screen. "Automatic" follows the height of the screen. */
import { useSettingsStore } from '@/store/settingsStore';
import { shell } from './saveFiles';

export const SIZES = [0, 90, 100, 110, 125, 150] as const;
/** What automatic means here: 100% up to a screen of 1200 dots, more above it, never more than 150%. */
export const autoSize = (height: number): number => Math.min(150, Math.max(100, Math.round(height / 12 / 5) * 5));
const apply = (size: number) => { void shell()?.('plugin:webview|set_webview_zoom', { value: (size || autoSize(window.screen.height)) / 100 }).catch((e) => console.warn('interface size', e)); };
export function followInterfaceSize(): void { apply(useSettingsStore.getState().size); useSettingsStore.subscribe((s, p) => { if (s.size !== p.size) apply(s.size); }); }
