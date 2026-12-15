/** Settings: volume, graphics, key rebinding, tutorial. Persisted in settingsStore. */
import { useEffect, useState } from 'react';
import { Modal, btnCls } from '@/ui/Modal';
import { useSettingsStore } from '@/store/settingsStore';
import { KEYS, KEY_LABELS, DEFAULT_KEYS, keyFace, keyOwner, type KeyAction } from '@/config/keybindings';
import type { Graphics } from '@/config/ui';

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-3 font-mono text-[11px] text-slate">
      <span className="w-24">{label}</span>
      <input type="range" min={0} max={1} step={0.05} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-[#b8860b]" />
      <span className="w-9 text-right text-off-white">{Math.round(value * 100)}</span>
    </label>
  );
}

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const st = useSettingsStore();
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

  return (
    <Modal title="Settings" onClose={onClose} width="34rem">
      <div className="space-y-5">
        <section className="space-y-2">
          <h3 className="font-display text-[10px] uppercase tracking-[0.24em] text-gold-light/90">Sound</h3>
          <Slider label="Master" value={st.masterVolume} onChange={(v) => st.set({ masterVolume: v })} />
          <Slider label="Music" value={st.musicVolume} onChange={(v) => st.set({ musicVolume: v })} />
          <Slider label="Effects" value={st.sfxVolume} onChange={(v) => st.set({ sfxVolume: v })} />
          <p className="font-mono text-[10px] text-slate/70">Saved now; the soundtrack and effects arrive with the audio pass.</p>
        </section>

        <section className="space-y-2">
          <h3 className="font-display text-[10px] uppercase tracking-[0.24em] text-gold-light/90">Graphics</h3>
          <div className="flex gap-1.5">
            {(['auto', 'high', 'low'] as Graphics[]).map((g) => (
              <button key={g} onClick={() => st.set({ graphics: g })} className={`${btnCls} ${st.graphics === g ? '!border-gold/60 !text-gold-light' : ''}`}>
                {g}
              </button>
            ))}
          </div>
          <p className="font-mono text-[10px] text-slate/70">Map render quality. Takes effect the next time the app starts.</p>
        </section>

        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-[10px] uppercase tracking-[0.24em] text-gold-light/90">Keys</h3>
            <button className={btnCls} onClick={() => st.resetBindings()}>Reset</button>
          </div>
          {(Object.keys(DEFAULT_KEYS) as KeyAction[]).map((a) => (
            <div key={a} className="flex items-center justify-between font-mono text-[11px] text-slate">
              <span>{KEY_LABELS[a]}</span>
              <button className={`${btnCls} min-w-[7rem] text-center`} onClick={() => { setNote(''); setCapturing(a); }}>
                {capturing === a ? 'press a key…' : keyFace(KEYS[a])}
              </button>
            </div>
          ))}
          {note && <p className="font-mono text-[10px] text-warning">{note}</p>}
        </section>

        <section>
          <label className="flex items-center gap-2 font-mono text-[11px] text-slate">
            <input type="checkbox" checked={st.showTutorial} onChange={(e) => st.set({ showTutorial: e.target.checked })} />
            Show the how-to-play guide at the start of a new campaign
          </label>
        </section>
      </div>
    </Modal>
  );
}
