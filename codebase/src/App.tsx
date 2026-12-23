/** Root layout: the globe is always mounted as the living backdrop; overlays
 *  (main menu → new-game setup → in-game HUD) are swapped by the session screen.
 *  The tick engine runs only while playing and is seeded from the persisted
 *  autosave, so a browser refresh drops you back into your campaign (paused). */
import { UnitPaper } from '@/features/paper/paper';
import { startLit } from '@/store/lit';
import { BaseMarkers } from '@/features/map/BaseMarkers';
import { nextNeed, Pulses } from '@/features/map/Pulses';
import { Welcome } from '@/features/menu/Welcome';
import { Dock } from '@/features/hud/Dock';
import { AdvisorBar, KeyStrip, LensColumn, OrderBar, OrderNotes, TopStrip, doAdvice } from '@/features/hud/Shell';
import { askWhere, openTopic } from '@/store/askOrder';
import { stepBack } from '@/store/basePanel';
import { LENS_ORDER } from '@/config/hud';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FlatMap } from '@/map/FlatMap';
import { useShallow } from 'zustand/react/shallow';
import { WorkMenu } from '@/features/map/WorkMenu';
import { OccupationLayer } from '@/features/war/Territory';
import { ViewToggles } from '@/features/map/ViewToggles';
import { OverlaySelector } from '@/features/overlays/OverlaySelector';
import { MapControls } from '@/features/hud/MapControls';
import { MapTooltip } from '@/features/tooltip/MapTooltip';
import { TheatreHost } from '@/features/theatre/TheatreHost';
import { PeopleScreens } from '@/features/theatre/PeopleScreens';
import { FxLayer } from '@/features/fx/FxLayer';
import { FxDevPanel } from '@/features/fx/FxDevPanel';
import { RangeRings } from '@/features/map/RangeRings';
import { UnitGallery } from '@/features/units3d/Gallery';
import { Travellers } from '@/features/units3d/Travellers';
import { SelectedPiece } from '@/features/map/SelectedPiece';
import { WorksLayer } from '@/features/units3d/WorksLayer';
import { ChronicleScreen } from '@/features/chronicle/ChronicleScreen';
import { MapFrame } from '@/features/frame/MapFrame';
import { CityLabels } from '@/features/map/CityLabels';
import { ProvinceNames, useNames } from '@/features/map/ProvinceNames';
import { UnitMarkers } from '@/features/map/UnitMarkers';
import { WarTheatres } from '@/features/map/WarTheatres';
import { MainMenu } from '@/features/menu/MainMenu';
import '@/store/clickStrike';
import { ReignEnd } from '@/features/state/ReignEnd';
import { NewGovernment } from '@/features/state/NewGovernment';
import { BoxSelect } from '@/features/units/BoxSelect';
import { OrderHint } from '@/features/map/OrderHint';
import { DialogPause, dialogOpen } from '@/features/hud/DialogPause';
import { NewGameSetup } from '@/features/menu/NewGameSetup';
import { startEngine, stopEngine, setSimSpeed } from '@/engine/engineSingleton';
import { useUIStore } from '@/store/uiStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { useSessionStore, consumeUserInitiatedPlay } from '@/store/sessionStore';
import { KEYS } from '@/config/keybindings';
import { endTurn } from '@/store/turns';
import { FogLayer, MapMarks } from '@/features/map/FogLayer';
import { toggleReveal } from '@/store/fog';
import { PingLayer } from '@/features/map/PingLayer';
import { Minimap } from '@/features/map/Minimap';
import { NavKeys } from '@/features/map/NavKeys';
import { toggleMinimap, nextAlert, saveBookmark, jumpBookmark } from '@/store/nav';
import { AltMenu } from '@/features/ring/AltMenu';
import { DragOrder } from '@/features/ring/DragOrder';
import { cycleIdle } from '@/store/idle';
import { cycleAim } from '@/store/clickStrike';
import { z } from '@/config/tokens';
import { SAVES } from '@/config/ui';
import type { SimSpeed } from '@/types';
import { autosaveNow, saveGame } from '@/lib/saveGame';
import { manualId } from '@/lib/saveSlots';
import { gameDate } from '@/lib/format';
import { useNotificationStore } from '@/store/notificationStore';
import { GameMenu } from '@/features/menu/GameMenu';
import { SaveLoadModal } from '@/features/menu/SaveLoadModal';
import { SettingsModal } from '@/features/menu/SettingsModal';
import { StatsModal } from '@/features/stats/StatsModal';
import { FlagMaker } from '@/features/flags/FlagMaker';
import '@/store/settingsStore';

/** Speed to restore when the game menu closes (menu open = time stopped). */
let speedBeforeMenu: SimSpeed = 1;
function openGameMenu() {
  const ui = useUIStore.getState();
  if (ui.gameMenuOpen) return;
  speedBeforeMenu = useSimStore.getState().speed;
  setSimSpeed(0);
  ui.setFrontOverlay({ gameMenuOpen: true });
}
/** After Esc closes the menu the pointer is still where the menu items were: the click that follows
 *  (made for the menu, or by a hand that had not caught up) must not reach the map. */
function swallowNextClicks(ms: number) {
  const stop = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
  const types = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'];
  for (const t of types) window.addEventListener(t, stop, true);
  setTimeout(() => { for (const t of types) window.removeEventListener(t, stop, true); }, ms);
}
function closeGameMenu() {
  useUIStore.getState().setFrontOverlay({ gameMenuOpen: false, settingsOpen: false, saveLoad: null });
  if (speedBeforeMenu > 0) setSimSpeed(speedBeforeMenu);
}

/** Front-of-house overlays that work on any screen (menu or playing). */
function FrontOverlays({ playing }: { playing: boolean }) {
  // Only the overlay flags: subscribing to the whole store re-rendered the app on every pointer move (and so every map drag).
  const ui = useUIStore(useShallow((s) => ({ gameMenuOpen: s.gameMenuOpen, saveLoad: s.saveLoad, flagMakerOpen: s.flagMakerOpen, statsOpen: s.statsOpen, settingsOpen: s.settingsOpen, setFrontOverlay: s.setFrontOverlay })));
  // Rolling autosave while a campaign is running.
  useEffect(() => startLit(), []);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => autosaveNow(), SAVES.autosaveEverySec * 1000);
    return () => clearInterval(t);
  }, [playing]);
  return (
    <AnimatePresence>
      {playing && ui.gameMenuOpen && <GameMenu key="gm" onResume={closeGameMenu} />}
      {ui.saveLoad && <SaveLoadModal key="sl" mode={ui.saveLoad} onClose={() => ui.setFrontOverlay({ saveLoad: null })} />}
      {ui.flagMakerOpen && <FlagMaker key="flags" onClose={() => ui.setFrontOverlay({ flagMakerOpen: false })} />}
      {ui.statsOpen && <StatsModal key="stats" onClose={() => ui.setFrontOverlay({ statsOpen: false })} />}
      {ui.settingsOpen && <SettingsModal key="set" onClose={() => ui.setFrontOverlay({ settingsOpen: false })} />}
    </AnimatePresence>
  );
}

import { AudioHost } from '@/features/audio/AudioHost';

export default function App() {
  const screen = useSessionStore((s) => s.screen);
  const playerNation = useSessionStore((s) => s.playerNation);
  const worldLoaded = useWorldStore((s) => s.loaded);
  const [hudVisible, setHudVisible] = useState(true);

  // Engine lifecycle: start only while playing. A user-initiated start (Begin /
  // Continue) runs at speed 1; a reload restore (no user action) resumes paused.
  useEffect(() => {
    if (screen === 'playing' && playerNation) {
      startEngine({ paused: !consumeUserInitiatedPlay() });
    } else {
      stopEngine();
    }
  }, [screen, playerNation]);
  useEffect(() => () => stopEngine(), []);


  // Compute the player's live ledger once the world data is in — it seeds the
  // treasury drift rate (net balance/hour) and every economic HUD readout.
  useEffect(() => {
    if (screen === 'playing' && playerNation && worldLoaded) {
      useEconomyStore.getState().recompute();
    }
  }, [screen, playerNation, worldLoaded]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useSessionStore.getState();
      const ui = useUIStore.getState();
      // F5 is ours on every screen: the browser's reload would drop the campaign.
      if (e.code === KEYS.saveGame) e.preventDefault();
      // Front-of-house layers capture Escape: innermost closes first.
      if (e.code === 'Escape' && (ui.saveLoad || ui.settingsOpen || ui.statsOpen || ui.flagMakerOpen)) {
        ui.setFrontOverlay(ui.saveLoad ? { saveLoad: null } : ui.settingsOpen ? { settingsOpen: false } : ui.statsOpen ? { statsOpen: false } : { flagMakerOpen: false });
        return;
      }
      if (s.screen === 'setup' && e.code === 'Escape') {
        s.goMenu();
        return;
      }
      if (s.screen !== 'playing') return;
      if (ui.gameMenuOpen) {
        if (e.code === KEYS.deselect || e.code === KEYS.gameMenu) { swallowNextClicks(400); closeGameMenu(); }
        return;
      }
      if (e.code === KEYS.gameMenu) {
        e.preventDefault();
        openGameMenu();
        return;
      }
      if (e.code === KEYS.saveGame) {
        saveGame(manualId(1), 'Quick save');
        useNotificationStore.getState().push({
          id: crypto.randomUUID(),
          gameDate: gameDate(useSimStore.getState().gameHours),
          category: 'GLOBAL', kind: 'said',
          severity: 'INFO',
          headline: 'Game saved',
          detail: 'Quick save written to slot 1.',
        });
        return;
      }
      // a dialog on top (the chronicle, the stage) keeps the keys to itself
      if (dialogOpen()) return;
      const on = e.target as HTMLElement;
      if (on.closest?.('input,select,textarea')) return;
      // back one step at a time; with nothing left to put away it is the game menu
      if (e.code === KEYS.deselect) { if (!stepBack()) openGameMenu(); return; }
      const bm = /^Digit([1-9])$/.exec(e.code);
      if (bm && e.ctrlKey) { e.preventDefault(); saveBookmark(Number(bm[1])); return; }
      if (bm && e.shiftKey) { jumpBookmark(Number(bm[1])); return; }
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const lens = LENS_ORDER.find((l) => KEYS[l] === e.code);
      if (lens) { ui.setLens(lens); return; }
      // Enter and Space press the button the keyboard stands on, if it stands on one
      if ((e.code === 'Enter' || e.code === 'Space') && on.closest?.('button,a,tr[tabindex],[role="button"],[role="tab"]')) return;
      switch (e.code) {
        case KEYS.togglePanels:
          setHudVisible((v) => !v);
          break;
        case KEYS.toggleEventLog:
          openTopic('history');
          break;
        case KEYS.toggleBriefing:
          openTopic('briefing');
          break;
        case KEYS.waiting:
          openTopic('waiting');
          break;
        case KEYS.search:
          e.preventDefault(); document.getElementById('hud-search')?.focus();
          break;
        case KEYS.advisor:
          e.preventDefault(); doAdvice();
          break;
        case KEYS.aim:
          cycleAim();
          break;
        case KEYS.names:
          useNames.setState({ held: true });
          break;
        case KEYS.reveal:
          toggleReveal();
          break;
        case KEYS.minimap:
          toggleMinimap();
          break;
        case KEYS.nextAlert:
          nextAlert();
          break;
        case KEYS.recruit:
          openTopic('army.recruit');
          break;
        case KEYS.buildMode:
          askWhere();
          break;
        case KEYS.nextNeed:
          // from the map Tab goes to what needs us; from inside the interface it goes on to the next control, as everywhere
          if ((!document.activeElement || document.activeElement === document.body) && nextNeed(e.shiftKey ? -1 : 1)) e.preventDefault();
          break;
        case KEYS.centreIdle:
          cycleIdle(1);
          break;
        case KEYS.endTurn:
          e.preventDefault(); endTurn();
          break;
      }
    };
    const letGo = () => useNames.setState({ held: false }), up = (e: KeyboardEvent) => { if (e.code === KEYS.names) letGo(); };
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', up); window.addEventListener('blur', letGo);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', up); window.removeEventListener('blur', letGo); };
  }, []);

  const playing = screen === 'playing';

  return (
    <div className="relative h-screen w-screen overflow-clip bg-app text-off-white">
      <FlatMap />
      {/* Under the labels, over the map: the world's wars, where they are. */}
      <WarTheatres />
      <CityLabels />
      {playing && <ProvinceNames />}
      {playing && <FxLayer />}
      {playing && <OccupationLayer />}
      {playing && <SelectedPiece />}
      {playing && <WorkMenu />}
      {playing && <WorksLayer />}
      {playing && hudVisible && <BaseMarkers />}
      {playing && <Travellers />}
      {playing && <RangeRings />}
      {import.meta.env.DEV && location.search.includes('units') && <UnitGallery />}
      {playing && <UnitMarkers />}
      {playing && <AltMenu />}
      {playing && hudVisible && <Pulses />}
      {playing && <NavKeys />}
      {playing && <PingLayer />}
      {playing && hudVisible && <FogLayer />}
      {playing && <DragOrder />}
      {playing && import.meta.env.DEV && location.search.includes('fx') && <FxDevPanel />}
      <UnitPaper />
      <MapFrame />

      {/* In-game HUD */}
      <AnimatePresence>
        {playing && hudVisible && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-none absolute inset-0"
            style={{ zIndex: z.hud }}
          >
            {/* the frame round the map (docs/SPEC_HUD.md): top strip, advisor, lenses, and the card with the notices */}
            <div className="absolute inset-0 flex flex-col">
              <TopStrip onMenu={openGameMenu} />
              <AdvisorBar />
              <div className="flex min-h-0 flex-1">
                <LensColumn />
                <div data-testid="stage" className="relative min-w-0 flex-1">
                  <div className="absolute inset-x-2 top-2 flex flex-col items-center gap-2"><KeyStrip /><Welcome /></div>
                  <Minimap />
                  <div className="absolute bottom-28 left-[17rem] right-2 z-10 flex justify-center max-xl:bottom-60 max-xl:left-2"><OrderBar /></div>
                  <div className="absolute bottom-2 right-2 flex flex-col items-end gap-2">
                    <MapMarks />
                    <div className="flex items-end gap-2"><ViewToggles /><OverlaySelector /><MapControls /></div>
                  </div>
                </div>
                <Dock />
              </div>
            </div>
            <OrderNotes />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Front-of-house screens */}
      <AnimatePresence>{screen === 'menu' && <MainMenu key="menu" />}</AnimatePresence>
      <AnimatePresence>{screen === 'setup' && <NewGameSetup key="setup" />}</AnimatePresence>
      <FrontOverlays playing={playing} />
      {playing && <ChronicleScreen />}
      {playing && <ReignEnd />}
      {playing && <NewGovernment />}
      {playing && <BoxSelect />}
      {playing && <OrderHint />}
      {playing && <DialogPause />}

      {playing && (
        <>
          <MapTooltip />
          <TheatreHost />
          <PeopleScreens />
        </>
      )}
      <AudioHost />
    </div>
  );
}
