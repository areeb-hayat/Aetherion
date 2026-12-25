/** The small apps: the same page, one part of it at a time, in files that open by a double click (scripts/art/living-apps.mjs builds them). */
import { open, type App } from './main';

open(document.getElementById('root')!, (globalThis as unknown as { __app: App }).__app);
