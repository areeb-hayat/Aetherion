/** Root layout: the globe is always mounted as the living backdrop; overlays
 *  (main menu → new-game setup → in-game HUD) are swapped by the session screen.
 *  The tick engine runs only while playing and is seeded from the persisted
 *  autosave, so a browser refresh drops you back into your campaign (paused). */
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FlatMap } from '@/map/FlatMap';
import { TopBar } from '@/features/hud/TopBar';
import { StatecraftPanel } from '@/features/hud/StatecraftPanel';
import { OperationsTray } from '@/features/hud/OperationsTray';
import { EventLogPanel } from '@/features/hud/EventLogPanel';
import { BriefingPanel } from '@/features/hud/BriefingPanel';
import { DiplomaticPost } from '@/features/hud/DiplomaticPost';
import { DistrictDetailPanel } from '@/features/district/DistrictDetailPanel';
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
import { StateScreen, useStateUi } from '@/features/state/StateScreen';
import { dilemmas, useDilemmas } from '@/store/dilemmas';
import { CustomCursor } from '@/features/cursor/CustomCursor';
import { MapFrame } from '@/features/frame/MapFrame';
import { CityLabels } from '@/features/map/CityLabels';
import { UnitMarkers } from '@/features/map/UnitMarkers';
import { WarTheatres } from '@/features/map/WarTheatres';
import { MainMenu } from '@/features/menu/MainMenu';
import { ReignEnd } from '@/features/state/ReignEnd';
import { NewGameSetup } from '@/features/menu/NewGameSetup';
import { startEngine, stopEngine, setSimSpeed } from '@/engine/engineSingleton';
import { useUIStore } from '@/store/uiStore';
import { useBriefingStore } from '@/store/briefingStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { useSessionStore, consumeUserInitiatedPlay } from '@/store/sessionStore';
import { KEYS } from '@/config/keybindings';
import { z } from '@/config/tokens';
import { SAVES } from '@/config/ui';
import type { SimSpeed } from '@/types';
import { evaluateOutcome } from '@/lib/outcome';
import { autosaveNow, saveGame } from '@/lib/saveGame';
import { manualId } from '@/lib/saveSlots';
import { gameDate } from '@/lib/format';
import { provincesOf } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { GameMenu } from '@/features/menu/GameMenu';
import { SaveLoadModal } from '@/features/menu/SaveLoadModal';
import { SettingsModal } from '@/features/menu/SettingsModal';
import { StatsModal } from '@/features/stats/StatsModal';
import { FlagMaker } from '@/features/flags/FlagMaker';
import { Tutorial } from '@/features/menu/Tutorial';
import { FirstHour } from '@/features/menu/FirstHour';
import { OutcomeScreen } from '@/features/menu/OutcomeScreen';
import { useScreenStore } from '@/features/theatre/screenStore';
import { useChronicleUi } from '@/features/chronicle/ChronicleScreen';
import '@/store/settingsStore';
import { Button, Chip } from '@/ui/kit';

/** Bottom-left system cluster: quit to menu + the event-log toggle. Quitting
 *  flushes the autosave (via stopEngine), so the campaign is resumable. */
function SystemButtons() {
  const logOpen = useUIStore((s) => s.eventLogOpen);
  const toggleLog = useUIStore((s) => s.toggleEventLog);
  const briefingOpen = useUIStore((s) => s.briefingOpen);
  const toggleBriefing = useUIStore((s) => s.toggleBriefing);
  // Briefings filed but never opened: a count, not a dot.
  const unread = useBriefingStore((s) => (s.seenAt < 0 ? s.history.length : s.history.filter((b) => b.at > s.seenAt).length));
  const postOpen = useUIStore((s) => s.postOpen);
  const togglePost = useUIStore((s) => s.togglePost);
  // Outstanding offers, not unread ones: an unanswered ultimatum is still one.
  const waiting = useDialogueStore((s) => s.pending.length);
  return (
    <>
    {/* the big screens, on the main screen and not only in the pause menu */}
    <div data-hud className="pointer-events-auto absolute bottom-14 left-3 flex max-w-[17rem] flex-wrap gap-1.5">
      <Button onClick={() => useScreenStore.getState().show('command')} title="Generals and units">Command</Button>
      <Button onClick={() => useScreenStore.getState().show('people')} title="Governments and people">Governments</Button>
      <Button onClick={() => useStateUi.getState().show()} title="Decisions, research, security, abroad">Your state</Button>
      <Button onClick={() => useChronicleUi.getState().show()} title="History and wars">Chronicle</Button>
      <Button onClick={() => useUIStore.getState().setFrontOverlay({ statsOpen: true })}>Statistics</Button>
    </div>
    <div data-hud className="pointer-events-auto absolute bottom-3 left-3 flex gap-1.5">
      <Button onClick={openGameMenu} title="Game menu: save, load, settings, quit (Esc)">☰ Menu</Button>
      <Button kind={postOpen ? 'primary' : 'secondary'} onClick={togglePost} title="What the world is asking us (P)">
        Post {waiting > 0 && <Chip tone="war">{waiting}</Chip>}
      </Button>
      <Button kind={briefingOpen ? 'primary' : 'secondary'} onClick={toggleBriefing} title="The standing report (B)">
        Briefing {unread > 0 && !briefingOpen && <Chip tone="info">{unread}</Chip>}
      </Button>
      <Button kind={logOpen ? 'primary' : 'secondary'} onClick={toggleLog} title="Campaign event log (L)">Log</Button>
    </div>
    </>
  );
}

/** Under the top bar, only while a minister is waiting: a dilemma lapses. */
function DecisionsDue() {
  useDilemmas((s) => s.list);
  const n = dilemmas().length;
  if (n === 0) return null;
  return (
    <Button kind="primary" className="pointer-events-auto" onClick={() => useStateUi.getState().show()}>
      {n === 1 ? '1 decision waiting' : `${n} decisions waiting`}
    </Button>
  );
}

/** Speed to restore when the game menu closes (menu open = time stopped). */
let speedBeforeMenu: SimSpeed = 1;
function openGameMenu() {
  const ui = useUIStore.getState();
  if (ui.gameMenuOpen) return;
  speedBeforeMenu = useSimStore.getState().speed;
  setSimSpeed(0);
  ui.setFrontOverlay({ gameMenuOpen: true });
}
function closeGameMenu() {
  useUIStore.getState().setFrontOverlay({ gameMenuOpen: false, settingsOpen: false, saveLoad: null });
  if (speedBeforeMenu > 0) setSimSpeed(speedBeforeMenu);
}

/** Front-of-house overlays that work on any screen (menu or playing). */
function FrontOverlays({ playing }: { playing: boolean }) {
  const ui = useUIStore();
  const nation = useSessionStore((s) => s.playerNation);
  const worldLoaded = useWorldStore((s) => s.loaded);
  const outcome = useSimStore((s) =>
    playing && worldLoaded && nation && s.gameHours > 0 ? evaluateOutcome(s.gameHours, provincesOf(nation).length) : 'none',
  );
  // Rolling autosave while a campaign is running.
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
      {outcome === 'defeat' && !ui.saveLoad && <OutcomeScreen key="lose" outcome="defeat" />}
      {outcome === 'victory' && !ui.outcomeDismissed && !ui.saveLoad && <OutcomeScreen key="win" outcome="victory" />}
    </AnimatePresence>
  );
}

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
        if (e.code === KEYS.deselect || e.code === KEYS.gameMenu) closeGameMenu();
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
      if (e.code === KEYS.deselect && useUIStore.getState().selectedProvinceId === null) {
        openGameMenu();
        return;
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
        case KEYS.deselect:
          useUIStore.getState().select(null);
          break;
        case KEYS.pause: {
          e.preventDefault();
          const sp = useSimStore.getState().speed;
          setSimSpeed(sp === 0 ? 1 : 0);
          break;
        }
        case KEYS.speed1:
          setSimSpeed(1);
          break;
        case KEYS.speed2:
          setSimSpeed(2);
          break;
        case KEYS.speed3:
          setSimSpeed(3);
          break;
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
      {playing && <SelectedPiece />}
      {playing && <WorksLayer />}
      {playing && <Travellers />}
      {playing && <RangeRings />}
      {import.meta.env.DEV && location.search.includes('units') && <UnitGallery />}
      {playing && <UnitMarkers />}
      {playing && import.meta.env.DEV && location.search.includes('fx') && <FxDevPanel />}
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
            <SystemButtons />
            <FirstHour />
            {/* top center */}
            <div className="absolute left-1/2 top-3 flex -translate-x-1/2 flex-col items-center gap-2">
              <TopBar />
              <DecisionsDue />
            </div>
            {/* left rail: statecraft dashboard + everything in flight */}
            <div className="absolute bottom-14 left-3 top-16 flex flex-col items-start gap-2">
              <StatecraftPanel />
              <OperationsTray />
            </div>
            {/* right: what we are being asked (P), then what we selected */}
            <div className="absolute right-3 top-16 flex flex-col items-end gap-2">
              <DiplomaticPost />
              <DistrictDetailPanel />
            </div>
            {/* beside the statecraft rail: the standing report (B) and the rolling wire (L) */}
            <div className="absolute bottom-24 left-[19.75rem] flex flex-col justify-end gap-2">
              <BriefingPanel />
              <EventLogPanel />
            </div>
            {/* bottom center */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
              <OverlaySelector />
            </div>
            {/* bottom right: zoom controls + keyboard hints */}
            <div className="absolute bottom-3 right-3">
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
      {playing && <StateScreen />}
      {playing && <ReignEnd />}

      {playing && (
        <>
          <MapTooltip />
          <NotificationLayer />
          <TheatreHost />
          <PeopleScreens />
        </>
      )}
      <CustomCursor />
    </div>
  );
}
