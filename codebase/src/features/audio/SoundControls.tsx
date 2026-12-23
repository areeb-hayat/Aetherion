/** The switch, what plays now, and a taste of the sounds: the lower half of the Sound tab. */
import { useEffect, useState } from 'react';
import { FX, type Fx } from '@/config/sound';
import { Button, Toggle } from '@/ui/kit';
import { useAudioStore } from './audioStore';
import { nowPlaying, openSound, playFx } from './engine';

const TASTE: Fx[] = ['order-move', 'order-build', 'coins', 'alert-high', 'battle-big', 'war', 'peace'];
export function SoundControls() {
  const muted = useAudioStore((s) => s.muted), setMuted = useAudioStore((s) => s.setMuted), [title, setTitle] = useState<string | null>(null);
  useEffect(() => { const look = () => setTitle(nowPlaying().title); look(); const t = window.setInterval(look, 1000); return () => window.clearInterval(t); }, []);
  return (
    <div className="space-y-3 border-t border-th-hair pt-3">
      <Toggle on={!muted} onChange={(on) => { setMuted(!on); if (on) openSound(); }} label={muted ? 'All sound is off' : 'Sound is on'} />
      {title && !muted && <p className="text-th-label text-th-muted">Now playing: {title}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-th-label text-th-muted">Listen:</span>
        {TASTE.map((id) => <Button key={id} data-sound data-noorder disabled={muted} onClick={() => { openSound(); playFx(id); }}>{FX[id].label}</Button>)}
      </div>
    </div>
  );
}
