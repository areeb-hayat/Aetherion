/** Settings: volume, graphics, key rebinding, tutorial. Persisted in settingsStore. */
import { useEffect, useState } from 'react';
import { Modal, Button, Slider, Toggle, Tabs } from '@/ui/kit';
import { useNav } from '@/store/nav';
import { useSettingsStore } from '@/store/settingsStore';
import { KEYS, KEY_LABELS, DEFAULT_KEYS, keyFace, keyOwner, type KeyAction } from '@/config/keybindings';
import type { Graphics } from '@/config/ui';
import { LIGHTS, type LightName } from '@/config/tokens';
import { SIZES } from '@/lib/interfaceSize';
import { SpeedTest } from '@/features/menu/SpeedTest';
import { Credits } from '@/features/menu/Credits';
import { SoundControls } from '@/features/audio/SoundControls';

type Tab = 'display' | 'sound' | 'keys' | 'credits';

export function SettingsModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Settings" onClose={onClose} width="34rem">
      <SettingsBody />
    </Modal>
  );
}

/** The settings tabs on their own, so the main menu can host them inline. */
export function SettingsBody() {
  const st = useSettingsStore(), edge = useNav((s) => s.edge);
  const [tab, setTab] = useState<Tab>('display');
  const [capturing, setCapturing] = useState<KeyAction | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!capturing) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === 'Escape') return setCapturing(null);
      const clash = keyOwner(e.code, capturing);
      if (clash) setNote(`${keyFace(e.code)} is already "${KEY_LABELS[clash]}".`);
      else {
        st.bind(capturing, e.code);
        setNote('');
      }
      setCapturing(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capturing, st]);

  const choice = <T extends string>(opts: readonly T[], cur: T, pick: (v: T) => void) => (
    <div className="flex gap-2">
      {opts.map((o) => <Button key={o} kind={o === cur ? 'primary' : 'secondary'} onClick={() => pick(o)}>{o[0].toUpperCase() + o.slice(1)}</Button>)}
    </div>
  );

  return (
    <div>
      <Tabs<Tab> tabs={[{ id: 'display', label: 'Display' }, { id: 'sound', label: 'Sound' }, { id: 'keys', label: 'Keys' }, { id: 'credits', label: 'Credits' }]} value={tab} onChange={setTab} />
      <div className="mt-3 space-y-3">
        {tab === 'display' && (
          <>
            <div className="space-y-1">
              <div className="text-th-label text-th-muted">Paper</div>
              {choice<LightName>(LIGHTS, st.light, (light) => st.set({ light }))}
            </div>
            <div className="space-y-1">
              <div className="text-th-label text-th-muted">Size of the interface</div>
              <div className="flex flex-wrap gap-2" data-testid="interface-size">{SIZES.map((n) => <Button key={n} kind={n === st.size ? 'primary' : 'secondary'} onClick={() => st.set({ size: n })}>{n ? `${n}%` : 'Automatic'}</Button>)}</div>
            </div>
            <Toggle on={st.colourBlind} onChange={(v) => st.set({ colourBlind: v })} label="Country colours for red-green colour blindness" />
            <div className="space-y-1">
              <div className="text-th-label text-th-muted">Map graphics (from the next start of the game)</div>
              {choice<Graphics>(['auto', 'high', 'low'], st.graphics, (graphics) => st.set({ graphics }))}
            </div>
            <Toggle on={edge} onChange={(v) => useNav.setState({ edge: v })} label="The cursor at the edge of the screen moves the map" />
            <Toggle on={st.turnPage} onChange={(v) => st.set({ turnPage: v })} label="The report of a turn opens by itself when something big happened" />
            <Toggle on={st.showTutorial} onChange={(v) => st.set({ showTutorial: v, taught: [] })} label="Show the first steps in a new campaign" />
            <SpeedTest />
          </>
        )}
        {tab === 'sound' && (
          <>
            <Slider label="All sound" value={st.masterVolume} onChange={(v) => st.set({ masterVolume: v })} />
            <Slider label="Music" value={st.musicVolume} onChange={(v) => st.set({ musicVolume: v })} />
            <Slider label="Effects" value={st.sfxVolume} onChange={(v) => st.set({ sfxVolume: v })} />
            <SoundControls />
          </>
        )}
        {tab === 'credits' && <Credits />}
        {tab === 'keys' && (
          <>
            <div className="flex justify-end"><Button onClick={() => st.resetBindings()}>Reset to defaults</Button></div>
            {(Object.keys(DEFAULT_KEYS) as KeyAction[]).map((a) => (
              <div key={a} className="flex items-center justify-between border-b border-th-hair pb-1 text-th-row">
                <span>{KEY_LABELS[a]}</span>
                <Button onClick={() => { setNote(''); setCapturing(a); }}>
                  {capturing === a ? 'press a key…' : keyFace(KEYS[a])}
                </Button>
              </div>
            ))}
            {note && <p className="text-th-label text-th-war">{note}</p>}
          </>
        )}
      </div>
    </div>
  );
}
