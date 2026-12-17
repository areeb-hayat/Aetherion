/** Bottom right: zoom in, zoom out, frame the world. The key list lives in the menu. */
import { mapControl } from '@/map/mapControl';
import { IconButton } from '@/ui/kit';

export function MapControls() {
  return (
    <div data-hud data-hud-name="zoom" className="pointer-events-auto flex gap-1">
      <IconButton icon="minus" label="Zoom out" side="top" onClick={mapControl.zoomOut} className="h-12 w-11" />
      <IconButton icon="plus" label="Zoom in" side="top" onClick={mapControl.zoomIn} className="h-12 w-11" />
      <IconButton icon="frame" label="Whole world" side="top" onClick={mapControl.resetView} className="h-12 w-11" />
    </div>
  );
}
