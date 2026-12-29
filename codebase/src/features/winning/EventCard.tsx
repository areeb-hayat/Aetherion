/** The card that tells of a great event of the world. */
import { EVENTS } from '@/config/worldEvents';
import { gameDate } from '@/lib/format';
import { useTurns } from '@/store/turns';
import { useWorldEvents, wordsOf } from '@/store/worldEvents';
import { Painted } from '@/ui/icons/Painted';
import { Button, Modal } from '@/ui/kit';

/** Once, at the start of our turn. */
export function EventCard() {
  const card = useWorldEvents((s) => s.card), past = useWorldEvents((s) => s.past), busy = useTurns((s) => s.running);
  if (!card || busy) return null;
  const close = () => useWorldEvents.setState({ card: null });
  const D = EVENTS[card.event], e = [...past].reverse().find((x) => x.id === card.event);
  if (!e) return null;
  return (
    <Modal esc title={D.label} onClose={close} width="40rem">
      <div data-testid="event-card" className="space-y-4">
        <div className="flex items-center gap-4"><Painted name={D.icon} size={48} /><p className="font-title text-th-title">{wordsOf(e, D.says)}</p></div>
        <ul className="space-y-1 border-t border-th-hair pt-3">{D.does.map((x) => <li key={x} className="text-th-row font-semibold">{wordsOf(e, x)}</li>)}</ul>
        <p className="text-th-row">{D.advice}</p>
        <div className="flex items-center justify-between"><span className="text-th-label text-th-muted">Until {gameDate(e.until)}</span><Button data-noorder kind="primary" onClick={close}>Go on</Button></div>
      </div>
    </Modal>
  );
}
