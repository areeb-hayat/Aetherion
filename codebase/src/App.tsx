/** Root layout: the globe is always mounted as the living backdrop; overlays
 *  (main menu → new-game setup → in-game HUD) are swapped by the session screen.
 *  The tick engine runs only while playing and is seeded from the persisted
 *  autosave, so a browser refresh drops you back into your campaign (paused). */
import { UnitPaper } from '@/features/paper/paper';
import { BaseMarkers, BasePanel } from '@/features/map/BaseMarkers';
import { TradePanel } from '@/features/state/TradePanel';
import { startLit } from '@/store/lit';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FlatMap } from '@/map/FlatMap';
import { TopBar } from '@/features/hud/TopBar';
import { Rail, DrawerHost } from '@/features/hud/Rail';
import { InboxButton, InboxDrawer } from '@/features/hud/Inbox';
import { IconButton } from '@/ui/kit';
import { useShallow } from 'zustand/react/shallow';
import { EventLogPanel } from '@/features/hud/EventLogPanel';
import { BriefingPanel } from '@/features/hud/BriefingPanel';
import { DiplomaticPost } from '@/features/hud/DiplomaticPost';
import { RightCard } from '@/features/units/RightCard';
import { WorkMenu } from '@/features/map/WorkMenu';
import { OccupationLayer } from '@/features/war/Territory';
import { ViewToggles } from '@/features/map/ViewToggles';
import { OverlaySelector } from '@/features/overlays/OverlaySelector';
import { MapControls } from '@/features/hud/MapControls';
import { MapTooltip } from '@/features/tooltip/MapTooltip';
import { NotificationLayer } from '@/features/notifications/NotificationLayer';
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
import { UnitMarkers } from '@/features/map/UnitMarkers';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { PickBanner } from '@/features/map/PickBanner';
import { WarTheatres } from '@/features/map/WarTheatres';
import { MainMenu } from '@/features/menu/MainMenu';
import '@/store/clickStrike';
import { ReignEnd } from '@/features/state/ReignEnd';
import { NewGovernment } from '@/features/state/NewGovernment';
import { BoxSelect } from '@/features/units/BoxSelect';
import { OrderHint } from '@/features/map/OrderHint';
import { DialogPause } from '@/features/hud/DialogPause';
import { NewGameSetup } from '@/features/menu/NewGameSetup';
import { startEngine, stopEngine, setSimSpeed } from '@/engine/engineSingleton';
import { useUIStore } from '@/store/uiStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { useSessionStore, consumeUserInitiatedPlay } from '@/store/sessionStore';
import { KEYS } from '@/config/keybindings';
import { endTurn } from '@/store/turns';
import { ProvincePopover, ChipPanel } from '@/features/popover/Popovers';
import { FogLayer } from '@/features/map/FogLayer';
import { toggleReveal } from '@/store/fog';
import { BattlePanel } from '@/features/map/BattlePanel';
import { PingLayer } from '@/features/map/PingLayer';
import { Minimap } from '@/features/map/Minimap';
import { NavKeys } from '@/features/map/NavKeys';
import { toggleMinimap, nextAlert, saveBookmark, jumpBookmark } from '@/store/nav';
import { Bars } from '@/features/ring/Bars';
import { toggleRecruit, startConnect } from '@/store/bars';
import { BuildBar } from '@/features/build/BuildBar';
import { toggleBuildMode } from '@/store/buildTool';
import { AltMenu } from '@/features/ring/AltMenu';
import { DragOrder } from '@/features/ring/DragOrder';
import { dipOrders, dipClick } from '@/store/dipRing';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { DipRing } from '@/features/ring/DipRing';
import { CommandRing, useRingFan } from '@/features/ring/CommandRing';
import { pressRing } from '@/store/ring';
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
import { Tutorial } from '@/features/menu/Tutorial';
import { FirstHour } from '@/features/menu/FirstHour';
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
  const ui = useUIStore(useShallow((s) => ({ tutorialOpen: s.tutorialOpen, gameMenuOpen: s.gameMenuOpen, saveLoad: s.saveLoad, flagMakerOpen: s.flagMakerOpen, statsOpen: s.statsOpen, settingsOpen: s.settingsOpen, setFrontOverlay: s.setFrontOverlay })));
  // Rolling autosave while a campaign is running.
  useEffect(() => startLit(), []);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => autosaveNow(), SAVES.autosaveEverySec * 1000);
    return () => clearInterval(t);
  }, [playing]);
  return (
    <AnimatePresence>
      {playing && ui.tutorialOpen && <Tutorial key="tut" onClose={() => ui.setFrontOverlay({ tutorialOpen: false })} />}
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
      if (e.code === 'Escape' && (ui.saveLoad || ui.settingsOpen || ui.statsOpen || ui.flagMakerOpen || ui.tutorialOpen)) {
        ui.setFrontOverlay(ui.saveLoad ? { saveLoad: null } : ui.settingsOpen ? { settingsOpen: false } : ui.statsOpen ? { statsOpen: false } : ui.flagMakerOpen ? { flagMakerOpen: false } : { tutorialOpen: false });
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
      if (ui.tutorialOpen) return;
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
          category: 'GLOBAL',
          severity: 'INFO',
          headline: 'Game saved',
          detail: 'Quick save written to slot 1.',
        });
        return;
      }
      // Escape with nothing selected is the game menu; with a selection it deselects.
      if (e.code === KEYS.deselect && useUnitMarkerStore.getState().selectedUnit) {
        useUnitMarkerStore.getState().selectUnit(null);
        return;
      }
      if (e.code === KEYS.deselect && useUIStore.getState().selectedProvinceId === null) {
        openGameMenu();
        return;
      }
      const bm = /^Digit([1-9])$/.exec(e.code);
      if (bm && e.ctrlKey) { e.preventDefault(); saveBookmark(Number(bm[1])); return; }
      if (bm && !e.altKey && !e.metaKey && !useUnitMarkerStore.getState().selectedUnit && jumpBookmark(Number(bm[1]))) return;
      const digit = /^Digit([1-6])$/.exec(e.code);
      const picked = useUnitMarkerStore.getState().selectedUnit;
      if (digit && picked && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const u = useUnitStore.getState().units.find((x) => x.id === picked);
        const r = u && pressRing(u, Number(digit[1]));
        if (r) { useRingFan.setState({ fan: r.fan ? { of: r.id, items: r.fan } : null }); return; }
      }
      if (digit && !picked && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const sel = useUIStore.getState().selectedProvinceId, me = useSessionStore.getState().playerNation;
        const pv = sel !== null ? useWorldStore.getState().provinces.get(sel) : undefined;
        if (pv && !pv.isSea && pv.nationId && me && effectiveForeignPolicyNation(pv.nationId) !== effectiveForeignPolicyNation(me)) {
          const o = dipOrders(pv.nationId)[Number(digit[1]) - 1];
          if (o) { dipClick(pv.nationId, o); return; }
        }
      }
      switch (e.code) {
        case KEYS.togglePanels:
          setHudVisible((v) => !v);
          break;
        case KEYS.toggleEventLog:
          useUIStore.getState().toggleEventLog();
          break;
        case KEYS.toggleBriefing:
          useUIStore.getState().toggleBriefing();
          break;
        case KEYS.togglePost:
          useUIStore.getState().togglePost();
          break;
        case KEYS.aim:
          cycleAim();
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
          toggleRecruit();
          break;
        case KEYS.connect:
          startConnect(1);
          break;
        case KEYS.buildMode:
          toggleBuildMode();
          break;
        case KEYS.nextIdle:
          e.preventDefault();
          cycleIdle(e.shiftKey ? -1 : 1);
          break;
        case KEYS.centreIdle:
          cycleIdle(1);
          break;
        case KEYS.endTurn:
          e.preventDefault(); endTurn();
          break;
        case KEYS.deselect:
          useUIStore.getState().select(null);
          break;
        case KEYS.pause: {
          e.preventDefault();
          endTurn();
          break;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const playing = screen === 'playing';

  return (
    <div className="relative h-screen w-screen overflow-clip bg-app text-off-white">
      <FlatMap />
      {/* Under the labels, over the map: the world's wars, where they are. */}
      <WarTheatres />
      <CityLabels />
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
      {playing && <PickBanner />}
      {playing && <CommandRing />}
      {playing && hudVisible && <DipRing />}
      {playing && <AltMenu />}
      {playing && hudVisible && <BuildBar />}
      {playing && hudVisible && <Bars />}
      {playing && hudVisible && <Minimap />}
      {playing && <NavKeys />}
      {playing && <PingLayer />}
      {playing && <BattlePanel />}
      {playing && hudVisible && <FogLayer />}
      {playing && hudVisible && <ProvincePopover />}
      {playing && hudVisible && <ChipPanel />}
      {playing && hudVisible && <TradePanel />}
      {playing && hudVisible && <BasePanel />}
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
            <FirstHour />
            {/* top: the bar in the middle, the menu in the corner */}
            <div className="absolute inset-x-0 top-3 flex justify-center">
              <TopBar />
            </div>
            <div data-hud data-hud-name="menu" className="pointer-events-auto absolute right-3 top-3">
              <IconButton icon="menu" label="Menu" tip="Save, load, settings, quit (Esc)" side="left" onClick={openGameMenu} className="h-11 w-11" />
            </div>
            {/* left: six icons, and the one drawer that is out */}
            <div className="absolute left-3 top-20">
              <Rail />
            </div>
            <div className="pointer-events-none absolute bottom-[4.5rem] left-[5.25rem] top-20 flex flex-col items-start gap-2">
              <DrawerHost />
              <InboxDrawer />
              <DiplomaticPost />
              <BriefingPanel />
              <EventLogPanel />
            </div>
            <div className="absolute bottom-3 left-3">
              <InboxButton />
            </div>
            {/* right: whatever is selected */}
            <div className="absolute right-3 top-20 flex flex-col items-end gap-2">
              <RightCard />
            </div>
            {/* bottom right: map mode, then zoom */}
            <div className="absolute bottom-3 right-3 flex items-end gap-2">
              <ViewToggles />
              <OverlaySelector />
              <MapControls />
            </div>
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
          <NotificationLayer />
          <TheatreHost />
          <PeopleScreens />
        </>
      )}
      <AudioHost />
    </div>
  );
}
