/** A save that failed says so at once, on every screen, and stays until one succeeds or it is put away. */
import { useSaves, saveNamed } from '@/lib/saveGame';
import { useSessionStore } from '@/store/sessionStore';
import { Button } from '@/ui/kit';
import { z } from '@/config/tokens';

export function SaveTrouble() {
  const failed = useSaves((s) => s.failed), playing = useSessionStore((s) => s.screen === 'playing');
  if (!failed) return null;
  return (
    <div role="alert" data-testid="save-trouble" className="pointer-events-auto fixed inset-x-0 top-0 flex items-center justify-center gap-3 bg-th-war px-4 py-2 text-th-row font-semibold text-white" style={{ zIndex: z.modal + 1 }}>
      <span>{playing ? `Not saved. ${failed}` : failed}</span>
      {playing && <Button data-noorder onClick={() => void saveNamed('Saved after trouble')}>Save now</Button>}
      <button data-noorder className="underline" onClick={() => useSaves.setState({ failed: null })}>Close</button>
    </div>
  );
}
