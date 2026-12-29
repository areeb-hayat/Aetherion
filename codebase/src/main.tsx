// The campaign is put in memory before any store is loaded (zustand persist wakes a store while its module is read), so the game itself is imported after that.
import { openingGone } from './features/menu/opening';
import { boot } from './lib/boot';
import { vault } from './lib/vault';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Self-hosted fonts (no external CDN — works offline in the desktop build).
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/inter/latin-900.css'; // the name of the game

import './index.css';
import { injectCssVariables } from '@/config/cssVars';

injectCssVariables();
if (new URLSearchParams(location.search).has('landmarks')) { openingGone(); (await import('./features/living/landmarks/gallery')).openGallery(document.getElementById('root')!); await new Promise(() => {}); }
if (new URLSearchParams(location.search).has('living')) { openingGone(); (await import('./features/living/main')).open(document.getElementById('root')!); await new Promise(() => {}); } // the sample of the living map, without the game
if (import.meta.env.DEV && new URLSearchParams(location.search).has('hud')) { openingGone(); (await import('./features/huddesigns/main')).open(document.getElementById('root')!); await new Promise(() => {}); } // ?hud: the interface designs to choose from, never in the shipped game
const booted = await boot(vault);
const [{ default: App }, { useSaves }, { SafetyNet }] = await Promise.all([import('./App'), import('./lib/saveGame'), import('./features/menu/SafetyNet')]);
(await import('./lib/interfaceSize')).followInterfaceSize();
useSaves.setState({ list: booted.list, failed: booted.failed, closed: booted.closed && !!booted.opened });

// DEV-only console handles (same convention as window.__globe): lets tooling
// and debugging sessions drive the stores headlessly.
if (import.meta.env.DEV) {
  // The self-checks read the world (coasts, distances, deposits), so they run
  // once world.json is in — run at boot they failed on an empty map, and a
  // check that always fails in dev is one nobody reads.
  const afterWorld = (fn: () => void) =>
    import('@/store/worldStore').then(({ useWorldStore }) => {
      if (useWorldStore.getState().loaded) return fn();
      const stop = useWorldStore.subscribe((s) => {
        if (!s.loaded) return;
        stop();
        fn();
      });
    });

  // They measure the world as it opens: a campaign that lies behind "Continue" is in memory already, and has rightly moved on from it.
  if (!booted.opened) afterWorld(() => {
    // The growth model is the one piece of the economy that compounds silently
    // over decades, so it proves its own invariants on every dev boot rather
    // than waiting for someone to notice a nation quietly became a superpower.
    import('@/sim/growth').then(({ growthSelfCheck }) => {
      (window as unknown as { __growthCheck: () => boolean }).__growthCheck = growthSelfCheck;
      growthSelfCheck();
      console.info('[growth] self-check OK');
    });
    import('@/sim/aiForeignPolicy').then(({ foreignPolicySelfCheck }) => {
      foreignPolicySelfCheck();
      console.info('[ai] foreign-policy self-check OK');
    });
    import('@/sim/market').then(({ marketSelfCheck }) => {
      marketSelfCheck();
      console.info('[market] self-check OK');
    });
    import('@/sim/military').then(({ militarySelfCheck }) => {
      militarySelfCheck();
      console.info('[military] self-check OK');
    });
    import('@/sim/geography').then(async ({ geographySelfCheck }) => {
      const { provinces, home } = (await import('@/store/worldStore')).useWorldStore.getState();
      // It names who has a coast in the world as it begins: a campaign that moved borders is not measured by it.
      for (const [id, owner] of home) if (provinces.get(id)?.nationId !== owner) return;
      geographySelfCheck();
      console.info('[geography] self-check OK');
    });
    import('@/sim/terrain').then(({ terrainSelfCheck }) => {
      terrainSelfCheck();
      console.info('[terrain] self-check OK');
    });
    import('@/sim/war').then(({ warSelfCheck }) => {
      warSelfCheck();
      console.info('[war] self-check OK');
    });
    import('@/sim/regime').then(({ regimeSelfCheck }) => {
      regimeSelfCheck();
    });
    Promise.all([import('@/sim/trade'), import('@/sim/tradeView')]).then(
      ([{ tradeSelfCheck }, { tradeView }]) => {
        tradeSelfCheck(tradeView());
      },
    );
    Promise.all([import('@/sim/peace'), import('@/store/diplomacyStore')]).then(
      ([{ peaceSelfCheck }, { useDiplomacyStore }]) => {
        peaceSelfCheck(useDiplomacyStore.getState().peaceView());
      },
    );
    import('@/sim/territory').then(({ territorySelfCheck }) => {
      territorySelfCheck();
      console.info('[territory] self-check OK');
    });
    import('@/sim/coalition').then(({ coalitionSelfCheck }) => {
      coalitionSelfCheck();
      console.info('[coalition] self-check OK');
    });
    Promise.all([import('@/sim/dialogue'), import('@/sim/dialogueEngine')]).then(
      ([{ dialogueSelfCheck }, { diplomacyView }]) => {
        dialogueSelfCheck(diplomacyView());
        console.info('[dialogue] self-check OK');
      },
    );
    import('@/sim/intelligence').then(({ intelligenceSelfCheck }) => {
      intelligenceSelfCheck();
      console.info('[intelligence] self-check OK');
    });
    import('@/sim/arms').then(({ armsSelfCheck }) => {
      armsSelfCheck();
      console.info('[arms] self-check OK');
    });
    import('@/sim/naval').then(({ navalSelfCheck }) => {
      navalSelfCheck();
      console.info('[naval] self-check OK');
    });
    import('@/sim/air').then(({ airSelfCheck }) => {
      airSelfCheck();
      console.info('[air] self-check OK');
    });
    import('@/sim/combat').then(({ combatSelfCheck }) => {
      combatSelfCheck();
      console.info('[combat] self-check OK');
    });
    import('@/sim/units').then(({ unitsSelfCheck }) => {
      unitsSelfCheck();
      console.info('[units] self-check OK');
    });
    import('@/sim/memory').then(({ memorySelfCheck }) => {
      memorySelfCheck();
      console.info('[memory] self-check OK');
    });
    import('@/sim/reverse').then(({ reverseSelfCheck }) => {
      reverseSelfCheck();
      console.info('[reverse] self-check OK');
    });
    import('@/sim/nuclear').then(({ nuclearSelfCheck }) => {
      nuclearSelfCheck();
      console.info('[nuclear] self-check OK');
    });
    import('@/sim/covert').then(({ covertSelfCheck }) => {
      covertSelfCheck();
      console.info('[covert] self-check OK');
    });
    import('@/sim/pops').then(({ popsSelfCheck }) => {
      popsSelfCheck();
      console.info('[pops] self-check OK');
    });
  });

  Promise.all([
    import('@/store/sessionStore'),
    import('@/store/diplomacyStore'),
    import('@/store/politicsStore'),
    import('@/store/economyStore'),
    import('@/store/simStore'),
    import('@/store/uiStore'),
    import('@/store/worldStore'),
    import('@/sim/diplomacy'),
    import('@/sim/sovereignty'),
  ]).then(([session, diplo, politics, economy, sim, ui, world, dsim, sov]) => {
    (window as unknown as { __stores: unknown }).__stores = {
      session: session.useSessionStore,
      diplomacy: diplo.useDiplomacyStore,
      politics: politics.usePoliticsStore,
      economy: economy.useEconomyStore,
      simClock: sim.useSimStore,
      ui: ui.useUIStore,
      world: world.useWorldStore,
      sim: { ...dsim, ...sov },
    };
  });
}

const root = createRoot(document.getElementById('root')!);
// DEV only: the Paper Theatre art playground, without loading the world.
if (import.meta.env.DEV && location.pathname.startsWith('/dev/theatre')) {
  openingGone();
  import('./features/theatre/Playground').then(({ Playground }) => root.render(<Playground />));
} else {
  root.render(
    <StrictMode>
      <SafetyNet><App /></SafetyNet>
    </StrictMode>,
  );
}
