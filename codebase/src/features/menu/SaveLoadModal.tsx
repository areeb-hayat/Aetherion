/** Save / Load: manual slots + the rolling autosaves. Save only while playing. */
import { useState } from 'react';
import { Modal, btnCls, btnPrimaryCls } from '@/ui/Modal';
import { SAVES } from '@/config/ui';
import { allSlotIds, manualId, type SlotMeta } from '@/lib/saveSlots';
import { autosaveNow, deleteSlot, listSlots, loadGame, saveGame } from '@/lib/saveGame';
import { gameDate } from '@/lib/format';
import { useWorldStore } from '@/store/worldStore';

export function SaveLoadModal({ mode, onClose }: { mode: 'save' | 'load'; onClose: () => void }) {
  const [rev, setRev] = useState(0);
  const [msg, setMsg] = useState('');
  const nations = useWorldStore((s) => s.nations);
  const metas = new Map<string, SlotMeta>(listSlots(localStorage).map((m) => [m.id, m]));
  void rev;
  const refresh = () => setRev((r) => r + 1);

  const name = (id: string | null) => (id ? (nations.get(id)?.name ?? id) : '');
  const row = (id: string) => {
    const m = metas.get(id);
    const auto = id.startsWith('auto');
    return (
      <div key={id} className={`flex items-center justify-between gap-3 rounded-sm border px-3 py-2 ${m ? 'border-gold/30 bg-steel/15' : 'border-steel/30 bg-ink/20'}`}>
        <div className="min-w-0 leading-tight">
          <div className="font-serif text-sm text-off-white">
            {auto ? `Autosave ${Number(id.split('-')[1]) + 1}` : `Slot ${id.split('-')[1]}`}
            {m && <span className="ml-2 text-slate">— {name(m.nation)}, {gameDate(m.gameHours)}</span>}
          </div>
          <div className="font-mono text-[10px] text-slate">{m ? new Date(m.savedISO).toLocaleString() : 'empty'}</div>
        </div>
        <div className="flex shrink-0 gap-1.5">
          {mode === 'save' && !auto && (
            <button
              className={btnPrimaryCls}
              onClick={() => {
                const r = saveGame(id, 'Save');
                setMsg(r ? `Saved to slot ${id.split('-')[1]}.` : 'Could not save (storage full?).');
                refresh();
              }}
            >
              {m ? 'Overwrite' : 'Save'}
            </button>
          )}
          {mode === 'load' && (
            <button className={btnPrimaryCls} disabled={!m} onClick={() => loadGame(id)}>
              Load
            </button>
          )}
          {m && !auto && (
            <button className={btnCls} onClick={() => { deleteSlot(localStorage, id); refresh(); }}>
              ✕
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <Modal title={mode === 'save' ? 'Save Campaign' : 'Load Campaign'} onClose={onClose}>
      <div className="space-y-2">
        {Array.from({ length: SAVES.manualSlots }, (_, i) => row(manualId(i + 1)))}
        <div className="pt-2 font-display text-[10px] uppercase tracking-[0.24em] text-slate">Autosaves</div>
        {allSlotIds().filter((id) => id.startsWith('auto')).map(row)}
      </div>
      <div className="mt-3 flex items-center justify-between font-mono text-[10px] text-slate/80">
        <span>{msg || (mode === 'load' ? 'Loading replaces the current campaign.' : 'The campaign also autosaves as you play.')}</span>
        {mode === 'save' && (
          <button className={btnCls} onClick={() => { autosaveNow(); refresh(); setMsg('Autosaved.'); }}>
            Autosave now
          </button>
        )}
      </div>
    </Modal>
  );
}
