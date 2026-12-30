/** Root layout: the globe is always mounted as the living backdrop; overlays
 *  (main menu → new-game setup → in-game HUD) are swapped by the session screen. */
import { UnitPaper } from '@/features/paper/paper';
import { startLit } from '@/store/lit';
import { nextNeed } from '@/features/map/Pulses';
import { HowToPlay } from '@/features/menu/Welcome';
import { Dock } from '@/features/hud/Dock';
import { OrderNotes, doAdvice } from '@/features/hud/Shell';
import { Reply } from '@/features/hud/Reply';
import { Table } from '@/features/hud/Table';
import { TurnCorner } from '@/features/hud/TurnCorner';
import { SubjectMap } from '@/features/hud/SubjectMap';
import { TopBar } from '@/features/hud/TopBar';
import { askWhere, openTopic } from '@/store/askOrder';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { stepBack } from '@/store/basePanel';
import { LENS_ORDER } from '@/config/hud';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FlatMap } from '@/map/FlatMap';
import { useShallow } from 'zustand/react/shallow';
import { MapTooltip } from '@/features/tooltip/MapTooltip';
import { TheatreHost } from '@/features/theatre/TheatreHost';
import { FactoryHost } from '@/features/factory/FactoryBoard';
import { ArmsMarketHost } from '@/features/market/ArmsMarket';
import { OrderAsk } from '@/features/market/OrderAsk';
import { MeetingHost } from '@/features/meeting/MeetingHost';
import { PageHost } from '@/features/pages/PageHost';
import { PanelPage } from '@/features/pages/PanelPage';
import { PlacePage } from '@/features/pages/PlacePage';
import { PeopleScreens } from '@/features/theatre/PeopleScreens';
import { FxLayer } from '@/features/fx/FxLayer';
import { FxDevPanel } from '@/features/fx/FxDevPanel';
import { HeldZones } from '@/features/map/HeldZones';
import { StrikeZones } from '@/features/map/StrikeZones';
import { DisasterLayer } from '@/features/map/DisasterLayer';
import { PickBar } from '@/features/map/PickBar';
import { usePickLand } from '@/store/pickLand';
import { ViewKey, ViewLayer } from '@/features/map/ViewLayer';
import { CoverLayer } from '@/features/map/CoverLayer';
import { RangeRings } from '@/features/map/RangeRings';
import { UnitGallery } from '@/features/units3d/Gallery';
import { Travellers } from '@/features/units3d/Travellers';
import { SelectedPiece } from '@/features/map/SelectedPiece';
import { WorksLayer } from '@/features/units3d/WorksLayer';
import { ChronicleScreen } from '@/features/chronicle/ChronicleScreen';
import { MapFrame } from '@/features/frame/MapFrame';
import { CityLabels } from '@/features/map/CityLabels';
import { ProvinceNames, useNames } from '@/features/map/ProvinceNames';
import { WarMap } from '@/features/war/WarMap';
import { Forces } from '@/features/living/page/Forces';
import { MainMenu } from '@/features/menu/MainMenu';
import '@/store/clickStrike';
import { Ending } from '@/features/winning/Ending';
import { FilmScreen } from '@/features/winning/Film';
import { EventCard } from '@/features/winning/EventCard';
import { FrontPage } from '@/features/winning/FrontPage';
import { ReignEnd } from '@/features/state/ReignEnd';
import { NukeWindow } from '@/features/war/NukeWindow';
import { NewGovernment } from '@/features/state/NewGovernment';
import { BoxSelect } from '@/features/units/BoxSelect';
import { DialogPause, dialogOpen } from '@/features/hud/DialogPause';
import { NewGameSetup } from '@/features/menu/NewGameSetup';
import { startEngine, stopEngine, setSimSpeed } from '@/engine/engineSingleton';
import { useUIStore } from '@/store/uiStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { openCampaign } from '@/store/wake';
import { useSessionStore } from '@/store/sessionStore';
import { KEYS } from '@/config/keybindings';
import { endTurn, onTurnOver } from '@/store/turns';
import { PingLayer } from '@/features/map/PingLayer';
import { NavKeys } from '@/features/map/NavKeys';
import { toggleMinimap, nextAlert, saveBookmark, jumpBookmark } from '@/store/nav';
import { AltMenu } from '@/features/ring/AltMenu';
import { DragOrder } from '@/features/ring/DragOrder';
import { cycleIdle } from '@/store/idle';
import { z } from '@/config/tokens';
import type { SimSpeed } from '@/types';
import { saveNamed, saveWeek, startSaving } from '@/lib/saveGame';
import { QUICK_ID } from '@/lib/saveSlots';
import { SaveTrouble } from '@/features/menu/SaveTrouble';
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
  // a save after every turn, and one a moment after an order
  useEffect(() => startLit(), []);
  useEffect(() => { startSaving(); onTurnOver(() => void saveWeek()); return () => onTurnOver(null); }, []);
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
  const picking = usePickLand((s) => !!s.now);
  const asked = useUIStore((s) => s.subject !== null);

  // The clock belongs to a campaign: it is set when one opens and stands still until a turn is ended.
  useEffect(() => {
    if (screen === 'playing' && playerNation) {
      startEngine();
    } else {
      stopEngine();
    }
  }, [screen, playerNation]);
  useEffect(() => () => stopEngine(), []);


  // Compute the player's live ledger once the world data is in — it seeds the
  // treasury drift rate (net balance/hour) and every economic HUD readout.
  useEffect(() => {
    if (screen === 'playing' && playerNation && worldLoaded) {
      openCampaign();
    }
  }, [screen, playerNation, worldLoaded]);

  // A button pressed with the mouse lets go of the keyboard: the Enter that follows ends the turn, it does not press the same button again. (A click made by a key has no count.)
  useEffect(() => {
    const letGo = (e: MouseEvent) => { const b = document.activeElement; if (e.detail > 0 && b instanceof HTMLButtonElement) b.blur(); };
    window.addEventListener('click', letGo);
    return () => window.removeEventListener('click', letGo);
  }, []);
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
        void saveNamed('Quick save', QUICK_ID).then((m) => m && useNotificationStore.getState().push({
          id: crypto.randomUUID(),
          gameDate: gameDate(useSimStore.getState().gameHours),
          category: 'GLOBAL', kind: 'said',
          severity: 'INFO',
          headline: 'Game saved',
          detail: `Saved at turn ${m.turn}.`,
        }));
        return;
      }
      // a dialog on top (the chronicle, the stage) keeps the keys to itself
      if (dialogOpen()) return;
      const on = e.target as HTMLElement;
      if (on.closest?.('input,select,textarea')) return;
      // back one step at a time; with nothing left to put away it is the game menu
      if (e.code === KEYS.deselect) { if (!stepBack()) openGameMenu(); const u = useUIStore.getState(); if (!u.subject && !u.thing && u.selectedProvinceId === null) useZoneSelect.setState({ pid: null, zone: null }); return; }
      const bm = /^Digit([1-9])$/.exec(e.code);
      if (bm && e.ctrlKey) { e.preventDefault(); saveBookmark(Number(bm[1])); return; }
      if (bm && e.shiftKey) { jumpBookmark(Number(bm[1])); return; }
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const lens = LENS_ORDER.find((l) => KEYS[l] === e.code);
      if (lens) { ui.openView(lens); return; }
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
        case KEYS.names:
          useNames.setState({ held: true });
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
      <CityLabels />
      {playing && <ProvinceNames />}
      {playing && <FxLayer />}
      {playing && <SelectedPiece />}
      {playing && <WorksLayer />}
      {playing && <Travellers />}
      {playing && <RangeRings />}
      {playing && <HeldZones />}
      {playing && <ViewLayer />}
      {playing && <PickBar />}
      {playing && <DisasterLayer />}
      {playing && <CoverLayer />}
      {playing && <StrikeZones />}
      {import.meta.env.DEV && location.search.includes('units') && <UnitGallery />}
      {playing && !asked && <WarMap signs={hudVisible} />}
      {playing && !asked && <Forces />}
      {playing && hudVisible && <SubjectMap />}
      {playing && <AltMenu />}
      {playing && <NavKeys />}
      {playing && <PingLayer />}
      {playing && <DragOrder />}
      {playing && import.meta.env.DEV && location.search.includes('fx') && <FxDevPanel />}
      <UnitPaper />
      <MapFrame />

      {/* In-game HUD */}
      <AnimatePresence>
        {playing && hudVisible && !picking && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-none absolute inset-0"
            style={{ zIndex: z.hud }}
          >
            {/* the figures top left, the end of the turn top right, the table bottom left, what a figure or a view opens at the right: the rest is map (docs/DESIGN.md) */}
            <TopBar />
            <TurnCorner onMenu={openGameMenu} />
            <div className="pointer-events-none under-head absolute left-3 z-10"><ViewKey /></div>
            <div className="dock-room pointer-events-none absolute z-10 flex items-start justify-end"><Dock /></div>
            <Table />
            <OrderNotes />
            <Reply />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Front-of-house screens */}
      {screen === 'menu' && <MainMenu />}
      <AnimatePresence>{screen === 'setup' && <NewGameSetup key="setup" />}</AnimatePresence>
      <FrontOverlays playing={playing} />
      {playing && <HowToPlay />}
      {playing && <ChronicleScreen />}
      {playing && <ReignEnd />}
      {playing && <EventCard />}
      {playing && <FrontPage />}
      {playing && <Ending />}
      {playing && <FilmScreen />}
      {playing && <NewGovernment />}
      {playing && <NukeWindow />}
      {playing && <BoxSelect />}
      {playing && <DialogPause />}

      {playing && (
        <>
          <MapTooltip />
          <FactoryHost />
          <ArmsMarketHost />
          <OrderAsk />
          <MeetingHost />
          <PanelPage />
          <PlacePage />
          <PageHost />
          <TheatreHost />
          <PeopleScreens />
        </>
      )}
      <SaveTrouble />
      <AudioHost />
    </div>
  );
}
