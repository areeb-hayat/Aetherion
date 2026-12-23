/** Save / Load: manual slots + the rolling autosaves. Save only while playing. */
import { Fragment, useState } from 'react';
import { useSessionStore } from '@/store/sessionStore';
import { Modal, Button, Row, Chip } from '@/ui/kit';
import { SAVES } from '@/config/ui';
import { allSlotIds, isStaleSlot, manualId, staleReason, type SlotMeta } from '@/lib/saveSlots';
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

  const ours = useSessionStore.getState().startedISO, starts = [...new Set([...metas.values()].filter((m) => m.kind === 'auto').sort((a, b) => (a.savedISO < b.savedISO ? 1 : -1)).map((m) => m.campaign))];
  const rank = (id: string) => { const m = metas.get(id); return !m ? Infinity : (m.campaign === ours ? -1 : starts.indexOf(m.campaign)) * 1e15 - Date.parse(m.savedISO); };

  const row = (id: string) => {
    const m = metas.get(id);
    const auto = id.startsWith('auto');
    return (
      <Row
        key={id}
        name={
          <span>
            {auto ? `Autosave ${Number(id.split('-')[1]) + 1}` : `Slot ${id.split('-')[1]}`}
            {m ? <span className="ml-2 text-th-muted">{name(m.nation)}, {gameDate(m.gameHours)} · {new Date(m.savedISO).toLocaleString()}</span> : <span className="ml-2 text-th-muted">empty</span>}
          </span>
        }
        chip={m ? (isStaleSlot(m) ? <Chip tone="war">old rules</Chip> : <Chip tone="info">{m.kind}</Chip>) : undefined}
      >
        <span className="flex shrink-0 gap-1.5">
          {mode === 'save' && !auto && (
            <Button kind="primary" onClick={() => { const r = saveGame(id, 'Save'); setMsg(r ? `Saved to slot ${id.split('-')[1]}.` : 'Could not save (storage full?).'); refresh(); }}>
              {m ? 'Overwrite' : 'Save'}
            </Button>
          )}
          {mode === 'load' && <Button kind="primary" disabled={!m || isStaleSlot(m)} title={m && isStaleSlot(m) ? staleReason(m) : undefined} onClick={() => loadGame(id)}>Load</Button>}
          {m && !auto && <Button onClick={() => { deleteSlot(localStorage, id); refresh(); }} aria-label="Delete save">✕</Button>}
        </span>
      </Row>
    );
  };

  return (
    <Modal
      title={mode === 'save' ? 'Save campaign' : 'Load campaign'}
      onClose={onClose}
      width="38rem"
      footer={
        <div className="flex items-center justify-between">
          <span>{msg || (mode === 'load' ? 'Loading replaces the current campaign.' : 'The campaign also autosaves as you play.')}</span>
          {mode === 'save' && <Button onClick={() => { autosaveNow(); refresh(); setMsg('Autosaved.'); }}>Autosave now</Button>}
        </div>
      }
    >
      <div>
        {Array.from({ length: SAVES.manualSlots }, (_, i) => row(manualId(i + 1)))}
        <div className="border-b border-th-hair bg-th-header px-2.5 py-1 text-th-micro uppercase tracking-wider text-th-muted">Autosaves</div>
        {/* this campaign's first, the newest on top; then each other campaign's */}
        {allSlotIds().filter((id) => id.startsWith('auto')).sort((a, b) => rank(a) - rank(b)).map((id, i, all) => <Fragment key={id}>{metas.get(id) && metas.get(id)!.campaign !== metas.get(all[i - 1])?.campaign && <p className="px-2.5 pt-1 text-th-label font-semibold">{metas.get(id)!.campaign === ours && ours ? 'This campaign' : `Another campaign: ${name(metas.get(id)!.nation)}`}</p>}{row(id)}</Fragment>)}
      </div>
    </Modal>
  );
}
