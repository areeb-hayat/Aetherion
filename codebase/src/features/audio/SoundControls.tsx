/** Mute switch and test sounds, mounted in the Sound tab of Settings. */
import { Button, Toggle } from '@/ui/kit';
import { useAudioStore } from './audioStore';
import { playSfx, unlockAudio, type SfxName } from './engine';

const TESTS: { id: SfxName; label: string }[] = [
  { id: 'click', label: 'Click' },
  { id: 'build', label: 'Build done' },
  { id: 'alert', label: 'Alert' },
  { id: 'war', label: 'War declared' },
  { id: 'battle', label: 'Battle' },
  { id: 'victory', label: 'Victory' },
];

export function SoundControls() {
  const muted = useAudioStore((s) => s.muted);
  const setMuted = useAudioStore((s) => s.setMuted);
  return (
    <div className="space-y-2 border-t border-th-hair pt-2">
      <Toggle on={!muted} onChange={(on) => { setMuted(!on); if (on) unlockAudio(); }} label={muted ? 'Sound is muted' : 'Sound is on'} />
      <div className="text-th-label text-th-muted">
        All sounds are made in code and start quiet. Day and night each have a soft background bed while you play.
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-th-label text-th-muted">Hear one:</span>
        {TESTS.map((t) => (
          <Button key={t.id} data-sound-test="" onClick={() => { unlockAudio(); playSfx(t.id); }} disabled={muted}>{t.label}</Button>
        ))}
      </div>
    </div>
  );
}
