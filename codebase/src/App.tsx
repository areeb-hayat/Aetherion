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
import { CustomCursor } from '@/features/cursor/CustomCursor';
import { MapFrame } from '@/features/frame/MapFrame';
import { CityLabels } from '@/features/map/CityLabels';
import { UnitMarkers } from '@/features/map/UnitMarkers';
import { WarTheatres } from '@/features/map/WarTheatres';
import { MainMenu } from '@/features/menu/MainMenu';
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
import { Tutorial } from '@/features/menu/Tutorial';
import { OutcomeScreen } from '@/features/menu/OutcomeScreen';
import '@/store/settingsStore';

/** Bottom-left system cluster: quit to menu + the event-log toggle. Quitting
 *  flushes the autosave (via stopEngine), so the campaign is resumable. */
function SystemButtons() {
  const openMenu = () => openGameMenu();
  const logOpen = useUIStore((s) => s.eventLogOpen);
  const toggleLog = useUIStore((s) => s.toggleEventLog);
  const briefingOpen = useUIStore((s) => s.briefingOpen);
  const toggleBriefing = useUIStore((s) => s.toggleBriefing);
  // How many briefings have been filed but never opened. A count, not a dot:
  // "you have missed three months of this" is a different thing to know than
  // "something is new".
  const unread = useBriefingStore((s) => (s.seenAt < 0 ? s.history.length : s.history.filter((b) => b.at > s.seenAt).length));
  const postOpen = useUIStore((s) => s.postOpen);
  const togglePost = useUIStore((s) => s.togglePost);
  // Outstanding offers, not unread ones: an ultimatum you have already read
  // and not answered is still an ultimatum you have not answered.
  const waiting = useDialogueStore((s) => s.pending.length);
  const btn =
    'rounded-sm border px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider backdrop-blur-md transition-colors';
  return (
    <div data-hud className="pointer-events-auto absolute bottom-3 left-3 flex gap-1.5">
      <button
        onClick={openMenu}
        title="Game menu: save, load, settings, quit (Esc)"
        className={`${btn} border-steel/60 bg-navy/80 text-slate hover:border-gold/60 hover:text-gold-light`}
      >
        ☰ Menu
      </button>
      <button
        onClick={togglePost}
        title="What the world is asking us (P)"
        className={`${btn} ${
          postOpen
            ? 'border-gold/60 bg-gold/15 text-gold-light'
            : 'border-steel/60 bg-navy/80 text-slate hover:border-gold/60 hover:text-gold-light'
        }`}
      >
        ✉ Post
        {waiting > 0 && (
          <span className="ml-1.5 rounded-sm bg-critical/30 px-1 font-mono text-[9px] text-off-white">
            {waiting}
          </span>
        )}
      </button>
      <button
        onClick={toggleBriefing}
        title="The standing report — where things actually stand (B)"
        className={`${btn} ${
          briefingOpen
            ? 'border-gold/60 bg-gold/15 text-gold-light'
            : 'border-steel/60 bg-navy/80 text-slate hover:border-gold/60 hover:text-gold-light'
        }`}
      >
        ◨ Briefing
        {unread > 0 && !briefingOpen && (
          <span className="ml-1.5 rounded-sm bg-gold/25 px-1 font-mono text-[9px] text-gold-light">
            {unread}
          </span>
        )}
      </button>
      <button
        onClick={toggleLog}
        title="Campaign event log (L)"
        className={`${btn} ${
          logOpen
            ? 'border-gold/60 bg-gold/15 text-gold-light'
            : 'border-steel/60 bg-navy/80 text-slate hover:border-gold/60 hover:text-gold-light'
        }`}
      >
        ▤ Log
      </button>
    </div>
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
      // Front-of-house layers capture Escape: innermost closes first.
      if (e.code === 'Escape' && (ui.saveLoad || ui.settingsOpen || ui.tutorialOpen)) {
        ui.setFrontOverlay(ui.saveLoad ? { saveLoad: null } : ui.settingsOpen ? { settingsOpen: false } : { tutorialOpen: false });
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
        e.preventDefault();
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
    <div className="relative h-screen w-screen overflow-hidden bg-app text-off-white">
      <FlatMap />
      {/* Under the labels, over the map: the world's wars, where they are. */}
      <WarTheatres />
      <CityLabels />
      {playing && <UnitMarkers />}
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
          >
            <SystemButtons />
            {/* top center */}
            <div className="absolute left-1/2 top-3 -translate-x-1/2">
              <TopBar />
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
            {/* bottom left: the standing report (B) and the rolling wire (L) */}
            <div className="absolute bottom-12 left-3 flex flex-col gap-2">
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

      {playing && (
        <>
          <MapTooltip />
          <NotificationLayer />
        </>
      )}
      <CustomCursor />
    </div>
  );
}
