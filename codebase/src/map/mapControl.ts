/**
 * Camera command bridge — lets HUD widgets (zoom buttons, "frame the world")
 * drive the globe camera without holding a reference to the WebGL scene. The
 * GlobeScene registers itself on construction and unregisters on dispose; the
 * commands are safe no-ops while the map is still loading.
 */

export interface MapCommands {
  /** Dolly by a distance multiplier (<1 zooms in, >1 zooms out). */
  zoomBy(factor: number): void;
  /** Fly over an Equal-Earth point. The player's zoom is kept; from farther out than a region it comes in to one.
   *  'close' comes in until the zones show (building); 'keep' only moves (the minimap). */
  focus(x: number, y: number, how?: 'close' | 'keep'): void;
  /** Return to the framed-world home view. */
  resetView(): void;
  /** A province's outline loops, Equal-Earth units. */
  outline(pid: number): [number, number][][];
  /** Drag the ground by pixels (what dragging with the mouse does). */
  pan(dx: number, dy: number): void;
  /** Where the camera is heading, and fly back to a saved view. */
  view(): { lng: number; lat: number; dist: number };
  setView(v: { lng: number; lat: number; dist: number }): void;
  /** Camera altitude above the ground, in globe radii (0.8 whole view, 0.02 street). */
  altitude(): number;
  /** Equal-Earth point to canvas px; false when it is beyond the horizon. With a zone: at the height that zone lies on the living map. */
  project(x: number, y: number, out: { x: number; y: number }, zone?: number): boolean;
  /** A small picture of the map as it is now (a data address), or null. */
  picture(w: number, h: number): string | null;
  /** Photographs of places, taken by the camera itself while something hides the map: it goes to each in turn, waits until the ground there is made, takes the picture (no names on it) and comes
   *  back to where it stood. `done` is told of each; true from `stop` ends it at once. */
  photograph(places: { x: number; y: number; alt: number }[], w: number, h: number, done: (i: number, url: string) => void, stop: () => boolean): Promise<void>;
  /** A circle `km` around an Equal-Earth point, as canvas path data (hidden parts left out). */
  circle(x: number, y: number, km: number): string;
}

let commands: MapCommands | null = null;

export function registerMapControl(c: MapCommands | null) {
  commands = c;
}

/** Told right after each map frame is drawn, so overlays move in the same frame. */
const onFrames = new Set<() => void>();
export const onMapFrame = (cb: () => void) => { onFrames.add(cb); return () => { onFrames.delete(cb); }; };
export const mapFrameDrawn = () => { for (const cb of onFrames) cb(); };

export const mapControl = {
  zoomIn: () => commands?.zoomBy(1 / 1.4),
  zoomOut: () => commands?.zoomBy(1.4),
  resetView: () => commands?.resetView(),
  focus: (x: number, y: number, how?: 'close' | 'keep') => commands?.focus(x, y, how),
  outline: (pid: number): [number, number][][] => commands?.outline(pid) ?? [],
  altitude: () => commands?.altitude() ?? 1,
  pan: (dx: number, dy: number) => commands?.pan(dx, dy),
  view: () => commands?.view() ?? null,
  setView: (v: { lng: number; lat: number; dist: number }) => commands?.setView(v),
  project: (x: number, y: number, out: { x: number; y: number }, zone?: number) => commands?.project(x, y, out, zone) ?? false,
  picture: (w: number, h: number): string | null => commands?.picture(w, h) ?? null,
  photograph: (places: { x: number; y: number; alt: number }[], w: number, h: number, done: (i: number, url: string) => void, stop: () => boolean): Promise<void> => commands?.photograph(places, w, h, done, stop) ?? Promise.resolve(),
  circle: (x: number, y: number, km: number): string => commands?.circle(x, y, km) ?? '',
};
