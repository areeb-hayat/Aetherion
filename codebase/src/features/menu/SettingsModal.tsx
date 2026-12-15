/** Settings: theme, volume, graphics, key rebinding, tutorial. Persisted in settingsStore. */
import { useEffect, useState } from 'react';
import { Modal, Button, Slider, Toggle, Tabs } from '@/ui/kit';
import { useSettingsStore } from '@/store/settingsStore';
import { KEYS, KEY_LABELS, DEFAULT_KEYS, keyFace, keyOwner, type KeyAction } from '@/config/keybindings';
import type { Graphics, MapArt } from '@/config/ui';
import { THEMES, type ThemeName } from '@/config/tokens';

type Tab = 'display' | 'sound' | 'keys';

export function SettingsModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Settings" onClose={onClose} width="34rem">
      <SettingsBody />
    </Modal>
  );
}

/** The settings tabs on their own, so the main menu can host them inline. */
export function SettingsBody() {
  const st = useSettingsStore();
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
    <div className="flex gap-1.5">
      {opts.map((o) => <Button key={o} kind={o === cur ? 'primary' : 'secondary'} onClick={() => pick(o)}>{o}</Button>)}
    </div>
  );

  return (
    <div>
      <Tabs<Tab> tabs={[{ id: 'display', label: 'Display' }, { id: 'sound', label: 'Sound' }, { id: 'keys', label: 'Keys' }]} value={tab} onChange={setTab} />
      <div className="mt-3 space-y-3">
        {tab === 'display' && (
          <>
            <div className="space-y-1">
              <div className="text-th-label text-th-muted">Theme</div>
              {choice<ThemeName>(THEMES, st.theme, (theme) => st.set({ theme }))}
            </div>
            <div className="space-y-1">
              <div className="text-th-label text-th-muted">Map graphics (applies next launch)</div>
              {choice<Graphics>(['auto', 'high', 'low'], st.graphics, (graphics) => st.set({ graphics }))}
            </div>
            <div className="space-y-1">
              <div className="text-th-label text-th-muted">Map art: trees, rocks, ground texture (applies next launch)</div>
              {choice<MapArt>(['auto', 'full', 'light', 'off'], st.mapArt, (mapArt) => st.set({ mapArt }))}
            </div>
            <Toggle on={st.showTutorial} onChange={(v) => st.set({ showTutorial: v })} label="Show the how-to-play guide at the start of a new campaign" />
          </>
        )}
        {tab === 'sound' && (
          <>
            <Slider label="Master" value={st.masterVolume} onChange={(v) => st.set({ masterVolume: v })} />
            <Slider label="Music" value={st.musicVolume} onChange={(v) => st.set({ musicVolume: v })} />
            <Slider label="Effects" value={st.sfxVolume} onChange={(v) => st.set({ sfxVolume: v })} />
            <p className="text-th-label text-th-muted">Saved now; the soundtrack and effects arrive with the audio pass.</p>
          </>
        )}
        {tab === 'keys' && (
          <>
            <div className="flex justify-end"><Button onClick={() => st.resetBindings()}>Reset to defaults</Button></div>
            {(Object.keys(DEFAULT_KEYS) as KeyAction[]).map((a) => (
              <div key={a} className="flex items-center justify-between border-b border-th-hair pb-1 text-th-row">
                <span>{KEY_LABELS[a]}</span>
                <Button className="min-w-[7rem] font-mono" onClick={() => { setNote(''); setCapturing(a); }}>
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
