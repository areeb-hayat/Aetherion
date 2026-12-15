/** Short how-to-play overlay shown on a new campaign (and from the game menu). */
import { useEffect, useState } from 'react';
import { setSimSpeed } from '@/engine/engineSingleton';
import { useSimStore } from '@/store/simStore';
import { Modal, btnCls, btnPrimaryCls } from '@/ui/Modal';
import { KEYS, keyFace } from '@/config/keybindings';

const steps = () => [
  { t: 'Your nation', b: 'You command the nation you picked. The left panel is your statecraft dashboard: economy, politics, military, diplomacy. Click any province on the map to inspect it.' },
  { t: 'Time', b: `Time runs in real time. ${keyFace(KEYS.pause)} pauses; ${keyFace(KEYS.speed1)} / ${keyFace(KEYS.speed2)} / ${keyFace(KEYS.speed3)} set the speed. Pause freely to think: nothing happens while paused.` },
  { t: 'The world answers', b: `The Post (${keyFace(KEYS.togglePost)}) holds what other nations ask of you. The Briefing (${keyFace(KEYS.toggleBriefing)}) says where things stand; the Log (${keyFace(KEYS.toggleEventLog)}) is the rolling wire.` },
  { t: 'Wars and pressure', b: 'Wars, alliances, the UN, clubs and the world-war pressure gauge all live in the dashboard and the map overlays at the bottom. Armies and operations in flight sit under the dashboard.' },
  { t: 'Saving', b: `${keyFace(KEYS.gameMenu)} opens the game menu; ${keyFace(KEYS.saveGame)} quick-saves. The game also autosaves as you play. Survive ten years to win; a nation can be broken, but you can always play on.` },
];

export function Tutorial({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  // Time stands still while the guide is read (after the engine has started).
  useEffect(() => {
    const prior = useSimStore.getState().speed;
    const t = setTimeout(() => setSimSpeed(0), 300);
    return () => {
      clearTimeout(t);
      if (useSimStore.getState().speed === 0) setSimSpeed(prior > 0 ? prior : 1);
    };
  }, []);
  const all = steps();
  const s = all[i];
  return (
    <Modal title={`How to play (${i + 1}/${all.length})`} onClose={onClose} width="28rem">
      <h3 className="font-serif text-lg text-off-white">{s.t}</h3>
      <p className="mt-2 font-serif text-sm leading-relaxed text-slate">{s.b}</p>
      <div className="mt-4 flex justify-between">
        <button className={btnCls} onClick={onClose}>Skip</button>
        <div className="flex gap-2">
          <button className={btnCls} disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
          {i < all.length - 1 ? (
            <button className={btnPrimaryCls} onClick={() => setI(i + 1)}>Next</button>
          ) : (
            <button className={btnPrimaryCls} onClick={onClose}>Start playing</button>
          )}
        </div>
      </div>
    </Modal>
  );
}
