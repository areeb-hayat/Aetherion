/**
 * Bottom-right map controls — zoom in/out and "frame the world", in the same
 * engraved-plaque chrome as the rest of the HUD, with the keyboard hints
 * stacked beneath. Vertical so it never collides with the centered overlay
 * toolbar on narrow windows.
 */
import { mapControl } from '@/map/mapControl';
import { KEYS, keyFace } from '@/config/keybindings';
import { useUIStore } from '@/store/uiStore';

const hints = (): Array<[string, string]> => [
  [keyFace(KEYS.togglePanels), 'hide UI'],
  [keyFace(KEYS.toggleBriefing), 'briefing'],
  [keyFace(KEYS.togglePost), 'diplomatic post'],
  [keyFace(KEYS.toggleEventLog), 'event log'],
  ['ESC', 'game menu'],
  [keyFace(KEYS.saveGame), 'quick save'],
  [keyFace(KEYS.pause), 'pause'],
  [`${keyFace(KEYS.speed1)}·${keyFace(KEYS.speed2)}·${keyFace(KEYS.speed3)}`, 'speed'],
];

function ControlButton({
  label,
  title,
  onClick,
}: {
  label: string;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="flex h-8 w-8 items-center justify-center font-mono text-[15px] leading-none text-th-onAction transition-all duration-150 ease-expo-out hover:bg-th-header hover:text-th-onAction active:bg-th-action"
    >
      {label}
    </button>
  );
}

export function MapControls() {
  // the province panel fills the right edge: the key hints would sit on top of it
  const panelOpen = useUIStore((s) => !!s.selectedProvinceId);
  return (
    <div data-hud className="pointer-events-auto flex flex-col items-end gap-2">
      <div className="rounded-md p-px">
        <div className="flex flex-col divide-y divide-th-hair overflow-hidden rounded-[7px]">
          <ControlButton label="+" title="Zoom in" onClick={mapControl.zoomIn} />
          <ControlButton label="−" title="Zoom out" onClick={mapControl.zoomOut} />
          <ControlButton label="◍" title="Frame the world" onClick={mapControl.resetView} />
        </div>
      </div>
      {!panelOpen && <div className="hidden flex-col items-end gap-1 text-[10px] text-th-muted md:flex">
        {hints().map(([key, what]) => (
          <span key={key} className="flex items-center gap-1.5">
            <span className="font-sans">{what}</span>
            <kbd className="min-w-[22px] rounded-[3px] border border-th-hair bg-th-header px-1 py-px text-center font-mono text-[9px] text-th-ink">
              {key}
            </kbd>
          </span>
        ))}
      </div>}
    </div>
  );
}
