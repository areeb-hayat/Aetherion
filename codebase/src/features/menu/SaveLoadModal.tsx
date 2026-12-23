/** Save and load. Saves are files: the ones the player names, and one after every turn (the last five of each campaign). Any of them can be deleted. */
import { useEffect, useState } from 'react';
import { useSessionStore } from '@/store/sessionStore';
import { Modal, Button, Chip } from '@/ui/kit';
import { Flag } from '@/ui/Flag';
import { isStale, newest, staleReason, type SaveMeta } from '@/lib/saveSlots';
import { deleteSave, loadSave, refreshSaves, saveNamed, useSaves } from '@/lib/saveGame';
import { gameDate } from '@/lib/format';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { turnAt } from '@/store/turns';

export function SaveLoadModal({ mode, onClose }: { mode: 'save' | 'load'; onClose: () => void }) {
  const list = useSaves((s) => s.list), nations = useWorldStore((s) => s.nations), ours = useSessionStore((s) => s.startedISO), me = useSessionStore((s) => s.playerNation), playing = useSessionStore((s) => s.screen === 'playing');
  const hours = useSimStore((s) => s.gameHours), name = (id: string | null) => (id ? (nations.get(id)?.name ?? '') : '');
  const [label, setLabel] = useState(() => `${name(me)}, turn ${turnAt(hours)}`), [msg, setMsg] = useState(''), [sure, setSure] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { void refreshSaves(); }, []);
  const save = async (over?: SaveMeta) => {
    setBusy(true);
    const m = await saveNamed(over ? over.label : label, over?.id);
    setBusy(false); setSure(null); setMsg(m ? `Saved as "${m.label}".` : (useSaves.getState().failed ?? 'Not saved.'));
  };
  const row = (m: SaveMeta) => {
    const stale = isStale(m), asked = sure === m.id;
    return (
      <div key={m.id} data-save={m.id} className="flex items-center gap-3 border-b border-th-hair px-3 py-2 last:border-b-0">
        {m.picture ? <img src={m.picture} alt="" className="h-14 w-24 shrink-0 object-cover" /> : <span className="grid h-14 w-24 shrink-0 place-items-center bg-th-header"><Flag iso2={nations.get(m.nation ?? '')?.flag ?? ''} className="h-6" /></span>}
        <span className="min-w-0 flex-1 leading-tight">
          <b className="block truncate text-th-row">{m.kind === 'named' ? m.label : name(m.nation)}</b>
          <span className="block text-th-label">{m.kind === 'named' ? `${name(m.nation)}, turn` : m.kind === 'now' ? 'Where we left off, turn' : 'Turn'} {m.turn}, {gameDate(m.gameHours)}</span>
          <span className="block text-th-label text-th-muted">Saved {new Date(m.savedISO).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
          {stale && <span className="block text-th-label text-th-war">{staleReason(m)}</span>}
        </span>
        <span className="flex shrink-0 gap-2">
          {asked ? (<>
            <Button kind="danger" onClick={() => void deleteSave(m.id).then(() => { setSure(null); setMsg('Deleted.'); })}>Delete it</Button><Button onClick={() => setSure(null)}>Keep it</Button>
          </>) : (<>
            {mode === 'save' && m.kind === 'named' && !stale && m.campaign === ours && <Button disabled={busy} onClick={() => void save(m)}>Save over</Button>}
            {mode === 'load' && !stale && <Button kind="primary" onClick={() => void loadSave(m)}>Load</Button>}
            <Button onClick={() => setSure(m.id)} aria-label={`Delete the save ${m.label || `of turn ${m.turn}`}`}>Delete</Button>
          </>)}
        </span>
      </div>
    );
  };
  const all = newest(list), named = all.filter((m) => m.kind === 'named'), weeks = all.filter((m) => m.kind !== 'named');
  const mine = weeks.filter((m) => m.campaign === ours && ours), others = weeks.filter((m) => !(m.campaign === ours && ours));
  const group = (title: string, l: SaveMeta[]) => l.length > 0 && <section><h3 className="bg-th-header px-3 py-1 text-th-label font-semibold">{title}</h3>{l.map(row)}</section>;
  return (
    <Modal title={mode === 'save' ? 'Save the campaign' : 'Load a campaign'} onClose={onClose} width="42rem"
      footer={<span>{msg || (mode === 'load' ? (playing ? 'Loading leaves the campaign that is open now. It is saved.' : 'The game saves itself after every turn, and keeps the last five.') : 'The game also saves itself after every turn.')}</span>}>
      <div className="max-h-[60vh] overflow-y-auto">
        {mode === 'save' && (
          <form className="flex items-center gap-2 border-b border-th-hair p-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <input aria-label="Name of the save" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} className="h-10 min-w-0 flex-1 rounded-th border border-th-hair bg-th-panel px-2 text-th-row" />
            <Button kind="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          </form>
        )}
        {group('Named saves', named)}
        {group('After each turn: this campaign', mine)}
        {group(ours ? 'After each turn: other campaigns' : 'After each turn', others)}
        {!all.length && <p className="p-3 text-th-row"><Chip tone="neutral">No saves yet</Chip></p>}
      </div>
    </Modal>
  );
}
