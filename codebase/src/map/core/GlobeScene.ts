/**
 * GlobeScene: the map. The world's flat outlines are laid on a globe (map/data/sphere) that a camera flies round, so zooming in
 * flattens the view and the countries at the edges keep their shape.
 *
 * From the bottom up: the sea (a ball), the land and everything painted on it (map/land), lakes, rivers, lines, the names of the
 * countries. The land hides whatever lies on the far side of the globe. The words, units and buildings are drawn over it by React,
 * placed by `project` after every picture. Colours and widths: config/mapLook.
 */
import { usePeoples } from '@/store/peoples';
import { useLit } from '@/store/lit';
import * as THREE from 'three';
import { useLayers } from '@/features/map/layers';
import { NEAR, useShown } from '@/features/living/shown';
import type { FlatMapData } from '@/map/data/mapLoader';
import { wholeGlobe } from '@/map/core/whole';
import { GLOBE_R, spherifyPositions, spherifyPoint } from '@/map/data/sphere';
import { DATA, GLOBE, PICK } from '@/config/gameConfig';
import { OverlayController } from './OverlayController';
import { OrbitCamera } from '@/map/core/OrbitCamera';
import { detectQuality } from './quality';
import { mapViz } from '@/config/tokens';
import { useAsked } from '@/store/asked';
import { useTurns } from '@/store/turns';
import { foreseeBooks, likelyPlaces } from '@/map/core/likely';
import { MAP_LIGHT } from '@/config/mapLook';
import type { LightName } from '@/config/tokens';
import { colourWorld } from '@/config/countryColours';
import { LandLayer } from '@/map/land/LandLayer';
import { Names } from '@/map/land/Names';
import { useSettingsStore } from '@/store/settingsStore';
import { mapDragHook, useUIStore } from '@/store/uiStore';
import { useSessionStore, type Screen } from '@/store/sessionStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { floodedZones } from '@/sim/dams';
import { ringsOfZone, zoneById } from '@/sim/zones';
import { useDams } from '@/store/damState';
import { useNuclearStore } from '@/store/nuclearStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { getProvince, useWorldStore } from '@/store/worldStore';
import { mapFrameDrawn } from '@/map/mapControl';
import { useLabelStore, type CityLabel } from '@/store/labelStore';
import { useUnitStore } from '@/store/unitStore';
import { DRAWINGS } from '@/config/mapArt';
import { markBoxes, workBoxes } from '@/store/warMap';
import { registerMapControl } from '@/map/mapControl';
import { pinsMoving, placePins } from '@/map/pins';
import { outliner } from '@/map/outline';
import { picking, togglePick } from '@/store/pickLand';
import type { World } from '@/features/living/world/world';

/** How high each layer lies, in globe radii: a hair apart, so they never fight and never part at the edge of the view. */
const R = { ocean: GLOBE_R, sea: GLOBE_R * 1.0003, fill: GLOBE_R * 1.0006, lake: GLOBE_R * 1.00066, border: GLOBE_R * 1.00074, city: GLOBE_R * 1.002 };

/** Equal-Earth (x, y) lifted onto the globe at the city-label radius, reusing
 *  one vector: this runs a handful of times per war, a few times a second, and
 *  a fresh Vector3 per call is garbage for nothing. */
const theatreScratch = new THREE.Vector3();
function theatrePoint(x: number, y: number): THREE.Vector3 {
  const [sx, sy, sz] = spherifyPoint(x, y, R.city);
  return theatreScratch.set(sx, sy, sz);
}

/** The same point ON the ground the fill and borders are drawn on. Anything
 *  drawn over the map (zones, roads, developments, ranges) must use this: a few
 *  kilometres of height slides it off its province when the camera is close. */
function groundPoint(x: number, y: number, r: number = R.border): THREE.Vector3 {
  const [sx, sy, sz] = spherifyPoint(x, y, r);
  return theatreScratch.set(sx, sy, sz);
}

/** The province under the pointer, read back as a colour. */
const idMat = () => new THREE.ShaderMaterial({
  vertexShader: 'attribute float aId; flat varying float vId; void main() { vId = aId; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'flat varying float vId; void main() { float i = floor(vId + 0.5); gl_FragColor = vec4(mod(i, 256.0), mod(floor(i / 256.0), 256.0), floor(i / 65536.0), 255.0) / 255.0; }',
  side: THREE.DoubleSide,
});
/** Sea zones are not drawn; one lights up under the pointer, when picked, and when an order can go there. */
const seaFrag = `
  precision highp float;
  flat varying float vId;
  uniform sampler2D uPalette; uniform float uPaletteW, uHoverId, uSelId, uLit;
  void main() {
    vec4 pal = texelFetch(uPalette, ivec2(int(vId + 0.5) % int(uPaletteW), int(vId + 0.5) / int(uPaletteW)), 0);
    float a = uLit * pal.a * 0.55; vec3 c = pal.rgb;
    if (abs(vId - uHoverId) < 0.5) { c = mix(c, vec3(1.0), a > 0.0 ? 0.3 : 1.0); a = max(a, 0.12); }
    if (abs(vId - uSelId) < 0.5) { c = vec3(0.914, 0.725, 0.286); a = max(a, 0.34); }
    if (a < 0.01) discard;
    gl_FragColor = vec4(c, a);
  }`;

export class GlobeScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private pickScene = new THREE.Scene();
  private cam: OrbitCamera;
  private clock = new THREE.Clock();
  private overlay: OverlayController;
  private land: LandLayer;
  private names: Names;
  private hoverId = { value: -1 };
  private selId = { value: -1 };
  private hiNation = { value: 0 };

  private cities: FlatMapData['cities'];
  private cityWorld: THREE.Vector3[] = [];
  private cityAt: [number, number][] = [];
  private labelAccum = 0;
  private sideOf = new Map<number, CityLabel['side']>();

  // -- interaction mode (menu backdrop / new-game country picker / play) -----
  private mode: 'menu' | 'setup' | 'play' = 'play';
  private flown = new Map([...useWorldStore.getState().nations].map(([id, n]) => [id, `${n.flag}${n.color}`])); // the flag and colour each country was last painted with
  private nationIndex = new Map<string, number>(); // nation id → 1-based index (0 = none)
  private nationCentroid = new Map<string, { lng: number; lat: number; dist: number }>();
  private hoverNationIdx = 0; // nation under the cursor on the setup screen
  private committedNationIdx = 0; // the reviewed (clicked) setup nation

  private pickTarget = new THREE.WebGLRenderTarget(1, 1, { samples: 0 }); // no smoothing: a blended edge would read back as some other place
  private pickBuffer = new Uint8Array(4);

  private raf = 0;
  private disposed = false;
  private lastPick = 0;
  private dragging = false;
  private moved = 0;
  private last = { x: 0, y: 0 };
  /** The pointer while it is over the map, and whether the ground has moved under it since the hover was read. */
  private at: { x: number; y: number } | null = null; private slid = false;
  private unsub: Array<() => void> = [];

  // -- full rate while anything moves, a few pictures a second once all is still (GLOBE.idle)
  private lastActivity = performance.now();
  private lastRender = 0;
  private fading = false;
  /** Steps down by itself when the pictures come too slowly while the map is moved. */
  private sharp: number;
  /** Full sharpness of this screen; the sharpness that last proved too much, and how often it was tried again. */
  private full = 1; private floor = 9; private tries = 0; private calm = 0;
  private pace = { t: 0, n: 0 };

  constructor(
    private container: HTMLElement,
    private canvas: HTMLCanvasElement,
    data: FlatMapData,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // our colours are written as they are seen
    const q = detectQuality(this.renderer);
    this.most = q.tier.pixelRatio;
    this.sharp = this.full = Math.min(window.devicePixelRatio || 1, this.most);
    this.renderer.setPixelRatio(this.sharp);
    this.renderer.setClearColor(this.space, 1);
    if (import.meta.env.DEV) console.info(`[globe] GPU="${q.gpu}" → ${q.name} quality`);

    this.cam = new OrbitCamera();
    colourWorld(data.world, useSettingsStore.getState().colourBlind);
    this.overlay = new OverlayController(data.world);
    this.cities = data.cities;

    // -- the sea: a ball the land lies on
    const water = () => new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: '', uniforms: {} });
    const ocean = water(), lake = water(); lake.side = THREE.DoubleSide; lake.transparent = true; lake.depthWrite = false; // transparent, so it is drawn after the land it lies on
   
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R.ocean, 256, 192), ocean); ball.renderOrder = -10;
    this.scene.add(ball);
    // a ray through a hair's gap between two provinces must find nothing, not the far side of the world
    this.pickScene.add(new THREE.Mesh(new THREE.SphereGeometry(R.ocean, 96, 64), new THREE.MeshBasicMaterial({ color: 0x000000 })));

    const nationTex = this.buildNationTexture(data);
    this.buildNationCentroids(data);

    // -- the land
    const fillGeo = sphereGeo(spherifyPositions(data.fill, R.fill), { aId: data.fillId }, data.fillIdx);
    this.pickScene.add(new THREE.Mesh(fillGeo, idMat()));
    const shore = { value: null as THREE.Texture | null }, shoreOn = { value: 0 };
    new THREE.TextureLoader().load(DATA.map.shore, (tex) => {
      tex.colorSpace = THREE.NoColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.flipY = false;
      shore.value = tex; shoreOn.value = 1; this.wake();
    }, undefined, () => void 0);
    this.land = new LandLayer({
      fillGeo, provinces: data.world.provinces, nations: data.world.nations, ocean, lake, shore, shoreOn, strong: q.name === 'high', light: useSettingsStore.getState().light,
      palette: { value: this.overlay.texture }, paletteW: { value: this.overlay.width }, hoverId: this.hoverId, selId: this.selId, hiNation: this.hiNation, nationTex: { value: nationTex },
    }, () => this.wake());
    this.scene.add(this.land.group);
    this.pickScene.add(this.land.riverPick);

    // -- sea zones
    if (data.seaFill.length > 0) {
      const seaMat = new THREE.ShaderMaterial({ vertexShader: idMat().vertexShader, fragmentShader: seaFrag, uniforms: { uPalette: { value: this.overlay.texture }, uPaletteW: { value: this.overlay.width }, uHoverId: this.hoverId, uSelId: this.selId, uLit: this.lit }, side: THREE.DoubleSide, transparent: true, depthWrite: false });
      const seaGeo = sphereGeo(spherifyPositions(data.seaFill, R.sea), { aId: data.seaId }, data.seaIdx), sea = new THREE.Mesh(seaGeo, seaMat);
      sea.renderOrder = -5; // under the land: the zones run on beneath it and the land's own coast cuts them
      this.scene.add(sea);
      this.pickScene.add(new THREE.Mesh(seaGeo, idMat()));
    }
    const lakes = new THREE.Mesh(sphereGeo(spherifyPositions(data.lakes, R.lake), {}, data.lakesIdx), lake); lakes.renderOrder = 2;
    this.scene.add(lakes);
    // the lakes behind dams, as they stand today
    const dammed = new THREE.Mesh(new THREE.BufferGeometry(), lake); dammed.renderOrder = 2; dammed.frustumCulled = false; this.scene.add(dammed);
    const fill = () => {
      const at: number[] = [], idx: number[] = [];
      for (const id of floodedZones()) { const z = zoneById(id); if (!z) continue; const v = ringsOfZone(z).map((r) => Array.from({ length: r.length / 2 }, (_, i) => new THREE.Vector2(r[2 * i], r[2 * i + 1]))), o = at.length / 2; for (const p of v.flat()) at.push(p.x, p.y); for (const t of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) idx.push(...t.map((i) => o + i)); }
      const had = dammed.geometry; dammed.geometry = sphereGeo(spherifyPositions(new Float32Array(at), R.lake), {}, new Uint32Array(idx)); dammed.visible = idx.length > 0; had.dispose(); this.wake();
    };
    fill(); this.offDams = useDams.subscribe((s, p) => { if (s.dams !== p.dams) fill(); });

    this.names = new Names(data.world.provinces, data.world.nations, { positions: fillGeo.getAttribute('position').array as Float32Array, ids: data.fillId, index: data.fillIdx }, () => this.wake());
    this.scene.add(this.names.mesh);
    this.setLight(useSettingsStore.getState().light);

    this.cityAt = data.cities.map((c) => [c.x, c.y]);
    for (const c of data.cities) { const [x, y, z] = spherifyPoint(c.x, c.y, R.city); this.cityWorld.push(new THREE.Vector3(x, y, z)); }

    // -- store bindings ----------------------------------------------------
    this.selId.value = useUIStore.getState().selectedProvinceId ?? -1;
    const repaint = () => { this.overlay.setOverlay(useUIStore.getState().activeOverlay); this.wake(); };
    // every view but the countries' own shows its colours as they are, so that they are those of its key
    const plain = () => { const v = useUIStore.getState().activeOverlay; this.land.setAsked(!!useAsked.getState().asked || (v !== 'sovereignty' && v !== 'terrain')); }; plain();
    this.unsub.push(
      useSettingsStore.subscribe((s, prev) => {
        if (s.light !== prev.light) { this.setLight(s.light); repaint(); }
        if (s.colourBlind === prev.colourBlind) return;
        colourWorld(data.world, s.colourBlind); this.land.sides.repaint(); useWorldStore.setState((w) => ({ sovereigntyRev: w.sovereigntyRev + 1 }));
      }),
      useUIStore.subscribe((s, prev) => {
        if (s.activeOverlay !== prev.activeOverlay) { plain(); repaint(); }
        if (s.selectedProvinceId !== prev.selectedProvinceId) { this.selId.value = s.selectedProvinceId ?? -1; this.wake(); }
      }),
      // NB: wake only on REAL transitions: the session also changes with every save.
      useSessionStore.subscribe((s, prev) => {
        if (s.screen !== prev.screen) { this.applyScreen(s.screen); this.wake(); }
        if (s.setupNationId !== prev.setupNationId) { this.onSetupNationChanged(s.setupNationId); this.wake(); }
      }),
      // who stands with whom: the maps of friends and sides, and the fronts
      useDiplomacyStore.subscribe((s, prev) => {
        if (s.rev === prev.rev) return;
        if (s.wars !== prev.wars) this.syncLand('fronts');
        const active = useUIStore.getState().activeOverlay;
        if (active === 'diplomatic' || active === 'coalition' || active === 'sides') repaint();
      }),
      useUnitStore.subscribe((s, prev) => {
        if (s.control === prev.control) return;
        this.syncLand();
        if (s.control !== prev.control && useUIStore.getState().activeOverlay === 'sides') repaint();
      }),
      usePoliticsStore.subscribe((s, prev) => { if (s.breakaways !== prev.breakaways) this.syncLand(); }),
      useAsked.subscribe(() => { plain(); repaint(); }),
      useLit.subscribe((s, prev) => { if (s.rev !== prev.rev) { this.lit.value = s.ok ? 1 : 0; repaint(); } }),
      useNuclearStore.subscribe((s, prev) => { if (s.fallout !== prev.fallout && useUIStore.getState().activeOverlay === 'fallout') repaint(); }),
      usePeoples.subscribe((s, prev) => { if (s.week !== prev.week || s.rev !== prev.rev) { const a = useUIStore.getState().activeOverlay; if (a === 'religion' || a === 'culture' || a === 'wish' || a === 'content' || a === 'support') repaint(); } }),
      // a peace has moved a border: every map is painted by owner
      useWorldStore.subscribe((s, prev) => { if (s.sovereigntyRev !== prev.sovereigntyRev) { this.syncLand('owners'); repaint(); } }),
      // a country is founded, renamed or flies another flag
      useWorldStore.subscribe((s, prev) => { if (s.nations === prev.nations) return; this.land.sides.repaint(); this.names.rewrite(); for (const [id, n] of s.nations) if (this.flown.get(id) !== `${n.flag}${n.color}`) { this.flown.set(id, `${n.flag}${n.color}`); if (this.world) void import('@/features/living/flags').then((m) => m.newFlag(id, n.flag, n.color)); } this.wake(); }),
    );
    this.applyScreen(useSessionStore.getState().screen);

    // -- events ------------------------------------------------------------
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointerleave', () => { this.at = null; useUIStore.getState().setHovered(null); this.hoverId.value = -1; this.wake(); }); // the light under the pointer goes with it
    canvas.dataset.map = '';
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('resize', this.resize);

    this.resize();
    this.loop();

    registerMapControl({
      zoomBy: (f) => { this.cam.zoomBy(f); this.wake(); },
      resetView: () => { this.cam.resetTo(); this.wake(); },
      focus: (x, y, how) => {
        const d = theatrePoint(x, y).clone().normalize(), now = this.cam.view().dist;
        this.cam.flyTo(Math.atan2(d.x, d.z), Math.asin(d.y), how === 'keep' ? now : Math.min(now, GLOBE_R + (how === 'close' ? 0.06 : 0.2)));
        this.wake();
      },
      outline: outliner(data),
      altitude: () => this.cam.altitude,
      pan: (dx, dy) => { this.cam.rotateByPixels(dx, dy); this.wake(); },
      view: () => this.cam.view(),
      setView: (v) => { this.cam.flyTo(v.lng, v.lat, v.dist); this.wake(); },
      project: (x, y, out, zone) => this.cam.worldToScreen(groundPoint(x, y, this.level(zone)), out),
      picture: (w, h) => this.copy(w, h),
      photograph: async (places, w, h, done, stop) => {
        const was = this.cam.view(), frame = () => new Promise<void>((go) => requestAnimationFrame(() => go()));
        this.cam.lean(this.living && !!this.world); this.hoverId.value = -1; useUIStore.getState().setHovered(null);
        for (let i = 0; i < places.length && !stop() && !this.disposed; i++) {
          const { x, y, alt } = places[i], d = theatrePoint(x, y).clone().normalize(), from = performance.now();
          this.cam.flyTo(Math.atan2(d.x, d.z), Math.asin(d.y), GLOBE_R + alt); this.cam.arrive();
          // the ground there is made piece by piece: a few calm frames in a row mean it is all there (or it has taken long enough)
          for (let calm = 0, n = 0; !stop() && !this.disposed && performance.now() - from < 6000 && (n < 5 || calm < 4); n++) {
            this.wake(); await frame();
            calm = !this.living || alt > GLOBE.living.full || (this.world && this.cover > 0.98 && !this.world.busy) ? calm + 1 : 0;
          }
          if (stop() || this.disposed) break;
          const names = this.names.mesh.visible; this.names.mesh.visible = false; const url = this.copy(w, h); this.names.mesh.visible = names;
          if (url) done(i, url);
        }
        if (this.disposed) return;
        this.cam.flyTo(was.lng, was.lat, was.dist); this.cam.arrive(); this.wake();
      },
      circle: (x, y, km) => {
        const c = groundPoint(x, y, this.level()).clone();
        const axis = c.clone().normalize();
        const side = new THREE.Vector3(0, 1, 0).cross(axis).normalize();
        const rim = c.clone().applyAxisAngle(side, km / 6371);
        const p = { x: 0, y: 0 };
        let d = '', pen = false;
        for (let i = 0; i <= 96; i++) {
          const ok = this.cam.worldToScreen(rim.clone().applyAxisAngle(axis, (i / 96) * Math.PI * 2), p);
          if (ok) d += `${pen ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
          pen = ok;
        }
        return d;
      },
    });

    if (import.meta.env.DEV) (window as unknown as { __globe: GlobeScene }).__globe = this;
    this.owners = { nation: nationTex, wide: this.overlay.width }; if (useSettingsStore.getState().graphics !== 'low') this.openWorld();
  }

  // -- the living map (features/living/world): it takes over from the paper map when the camera comes near
  private world: World | null = null; private opening = false; private cover = 0; private owners: { nation: THREE.Texture; wide: number }; private plain = { value: 0 };
  private get living() { return this.mode === 'play' && useSettingsStore.getState().graphics !== 'low'; }
  /** Fetched once, as soon as the map stands: it learns to draw behind the home screen, long before the player comes near the ground. */
  private openWorld() {
    if (this.opening) return; this.opening = true; const v = (value: unknown) => ({ value });
    void import('@/features/living/nations').then(({ setNations }) => { setNations([...useWorldStore.getState().nations.values()].map((n) => ({ id: n.id, flag: n.flag ?? '', colour: n.color }))); return import('@/features/living/world/world'); }).then(({ World }) => World.open(this.renderer, { tSides: v(this.land.sides.texture), tColours: v(this.land.sides.colours), tPalette: v(this.overlay.texture), tWaste: v(this.land.wasteland), tNation: v(this.owners.nation), uWide: v(this.owners.wide), uPlain: this.plain, uHoverId: this.hoverId, uSelId: this.selId, uHiNation: this.hiNation, uBrass: v(new THREE.Color('#d9a23b')) }, () => this.wake())).then((w) => {
      if (this.disposed) { w.dispose(); return; } this.world = w; w.light(useSettingsStore.getState().light); this.resize();
    }).catch((e) => console.error('[living map]', e));
  }
  /** For tools (scripts/play/speed.mjs): how much of the close-up world covers the globe, how much of what we should see is there, and whether more is being made. */
  closeUp() { return this.world ? { cover: this.cover, ready: this.ready, busy: this.world.busy } : null; }
  private ready = 0;
  /** Draws the living map over the paper one. True when it hides it altogether. */
  private live(alt: number, dt: number, moving: boolean): boolean {
    const L = GLOBE.living; this.cam.lean(this.living && !!this.world); if (!this.living) { this.cover = 0; if (useShown.getState().on) useShown.setState({ on: false, near: false }); return false; }
    if (!this.world) { this.openWorld(); return false; } const at = this.cam.view(), goal = { lng: at.lng, lat: at.lat }; if (alt > L.ready) { if (at.dist - GLOBE_R < L.ready) this.world.ahead([goal]); /* on the way down: its ground is being made already */ this.cover = 0; if (useShown.getState().on) this.world.rest(); if (useShown.getState().on) useShown.setState({ on: false, near: false }); return false; }
    const v = this.cam.here, p = this.cam.pose, ready = this.world.look({ lng: v.lng, lat: v.lat, alt, tilt: p.tilt, lens: p.lens }, dt, moving, goal), want = (this.ready = ready) > 0.97 || (this.cover > 0.5 && ready > 0.6) ? Math.max(0, Math.min(1, (L.start - alt) / (L.start - L.full))) : 0;
    this.cover = Math.abs(want - this.cover) < 0.02 ? want : this.cover + (want - this.cover) * Math.min(1, dt * (want ? 9 : 24)); /* bare ground is never shown: the paper map is back at once, and the close-up world fades in over it again */ if (this.cover !== want || ready < 1 || this.world.busy) this.wake(); this.plain.value = this.land.plain(); const on = this.cover > 0.6, near = on && alt < NEAR && useLayers.getState().units, s = useShown.getState(); if (s.on !== on || s.near !== near) useShown.setState({ on, near }); return this.cover >= 0.999;
  }

  private space = MAP_LIGHT[useSettingsStore.getState().light].space;
  private setLight(light: LightName) {
    this.world?.light(light);
    const M = MAP_LIGHT[light], v = (h: string) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
    this.space = M.space; this.renderer.setClearColor(M.space, 1); this.land.setLight(light); this.names.setLight(v(M.name), v(M.nameEdge)); this.wake();
  }
  private lit = { value: 0 };
  private stale: 'fronts' | 'any' | 'owners' | null = null;
  /** The land is read again once, before the next picture, however many places changed in between. */
  private syncLand(what: 'fronts' | 'any' | 'owners' = 'any') { this.stale = this.stale && this.stale !== what ? 'owners' : what; this.wake(); } // two kinds in one frame: everything is sorted, or a war that ended keeps its line

  private most = 1;
  private resize = () => {
    // another screen, or another size of the interface: the map keeps every dot
    const full = Math.min(window.devicePixelRatio || 1, this.most); if (full !== this.full) this.sharp = this.full = full;
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setPixelRatio(this.sharp);
    this.renderer.setSize(w, h, false);
    this.cam.resize(w, h); this.world?.size(this.renderer.domElement.width, this.renderer.domElement.height);
    this.wake();
  };

  /** id-indexed texture: r = 1-based nation index of the province owner (0 =
   *  none / International Waters). Lets the fill shader glow a whole nation from
   *  a single uniform for the New Game country picker. */
  private buildNationTexture(data: FlatMapData) {
    const w = this.overlay.width;
    const h = this.overlay.height;
    data.world.nations.forEach((n, i) => this.nationIndex.set(n.id, i + 1));
    const buf = new Float32Array(w * h * 4);
    for (const p of data.world.provinces) {
      if (!p.nationId || p.id * 4 >= buf.length) continue;
      buf[p.id * 4] = this.nationIndex.get(p.nationId) ?? 0;
    }
    const tex = new THREE.DataTexture(buf, w, h, THREE.RGBAFormat, THREE.FloatType);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  /** Population-weighted framing centroid per nation (a spherical mean of its
   *  province centroids, so it's robust across the antimeridian and lands on the
   *  populous mainland rather than an overseas territory). The camera distance
   *  is derived from the weighted angular spread so the whole nation frames up. */
  private buildNationCentroids(data: FlatMapData) {
    interface A { x: number; y: number; z: number; w: number }
    const acc = new Map<string, A>();
    for (const p of data.world.provinces) {
      if (!p.nationId || p.isSea) continue;
      const [x, y, z] = spherifyPoint(p.centroid[0], p.centroid[1], 1);
      const w = Math.max(1, p.data.population || 1);
      const a = acc.get(p.nationId) ?? { x: 0, y: 0, z: 0, w: 0 };
      a.x += x * w; a.y += y * w; a.z += z * w; a.w += w;
      acc.set(p.nationId, a);
    }
    // Mean direction per nation.
    const mean = new Map<string, THREE.Vector3>();
    for (const [id, a] of acc) {
      const v = new THREE.Vector3(a.x, a.y, a.z);
      if (v.lengthSq() < 1e-9) continue;
      v.normalize();
      mean.set(id, v);
      const lng = Math.atan2(v.x, v.z);
      const lat = Math.asin(Math.max(-1, Math.min(1, v.y)));
      this.nationCentroid.set(id, { lng, lat, dist: GLOBE.maxDist });
    }
    // Weighted angular spread → framing distance.
    const spreadW = new Map<string, { s: number; w: number }>();
    for (const p of data.world.provinces) {
      if (!p.nationId || p.isSea) continue;
      const m = mean.get(p.nationId);
      if (!m) continue;
      const [x, y, z] = spherifyPoint(p.centroid[0], p.centroid[1], 1);
      const dot = Math.max(-1, Math.min(1, x * m.x + y * m.y + z * m.z));
      const ang = Math.acos(dot);
      const w = Math.max(1, p.data.population || 1);
      const s = spreadW.get(p.nationId) ?? { s: 0, w: 0 };
      s.s += ang * w; s.w += w;
      spreadW.set(p.nationId, s);
    }
    for (const [id, s] of spreadW) {
      const meanAng = s.w > 0 ? s.s / s.w : 0.05;
      const c = this.nationCentroid.get(id);
      if (c) c.dist = Math.max(1.2, Math.min(GLOBE.maxDist * 0.94, 1.14 + meanAng * 3.4));
    }
  }

  /** Apply the interaction mode for a screen: menu = slow-orbit backdrop (no
   *  picking), setup = country picker, playing = normal province interaction. */
  private applyScreen(screen: Screen) {
    this.mode = screen === 'menu' ? 'menu' : screen === 'setup' ? 'setup' : 'play';
    this.hoverId.value = -1;
    this.hoverNationIdx = 0;

    if (this.mode === 'menu') {
      useUIStore.getState().setHovered(null);
      this.committedNationIdx = 0;
      this.setHighlightNation(0);
      this.cam.title(true, GLOBE.title.up); this.warm = GLOBE.title.warm; // as the choice of a country will want it
    } else if (this.mode === 'setup') {
      this.cam.title(true, GLOBE.title.up); // the whole globe to pick from
      useUIStore.getState().setHovered(null);
      this.onSetupNationChanged(useSessionStore.getState().setupNationId);
    } else {
      this.cam.title(false);
      this.committedNationIdx = 0;
      this.setHighlightNation(0);
      const pn = useSessionStore.getState().playerNation;
      if (pn) this.flyToNation(pn); // cinematic entry to the player's nation
    }
  }

  private onSetupNationChanged(id: string | null) {
    this.committedNationIdx = id ? this.nationIndex.get(id) ?? 0 : 0;
    this.updateHighlight();
    if (id) this.flyToNation(id);
  }

  /** Effective spotlight = the nation under the cursor if any, else the reviewed
   *  nation. Applied to both the land fills and the faint EEZ tint. */
  private updateHighlight() {
    const idx = this.hoverNationIdx > 0 ? this.hoverNationIdx : this.committedNationIdx;
    this.setHighlightNation(idx);
  }

  private setHighlightNation(idx: number) {
    this.hiNation.value = idx;
  }

  private flyToNation(id: string) {
    const c = this.nationCentroid.get(id);
    if (c) this.cam.flyTo(c.lng, c.lat, c.dist);
  }

  /** How high the ground lies that is on screen now: the paper map's one height, or the living map's steps. What is drawn over the map, and a click, must land on the ground the player sees. */
  private level(zone?: number): number { return this.world && this.cover > 0.6 ? GLOBE_R * (1 + this.world.height(zone)) : R.border; }
  private pick(px: number, py: number): number {
    this.pickScene.scale.setScalar(this.world && this.cover > 0.6 ? GLOBE_R / R.fill : 1);
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.cam.camera.setViewOffset(w, h, px, py, 1, 1);
    this.renderer.setRenderTarget(this.pickTarget);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear();
    this.renderer.render(this.pickScene, this.cam.camera);
    this.renderer.readRenderTargetPixels(this.pickTarget, 0, 0, 1, 1, this.pickBuffer);
    this.renderer.setRenderTarget(null);
    this.renderer.setClearColor(this.space, 1);
    this.cam.camera.clearViewOffset();
    const [r, g, b] = this.pickBuffer;
    return r | (g << 8) | (b << 16);
  }

  /** Restore full frame rate (render-on-demand). Cheap — just a timestamp. */
  private wake() {
    this.lastActivity = performance.now();
  }

  private drawing = false;
  private onDown = (e: PointerEvent) => {
    if (this.mode === 'play' && e.button === 0 && mapDragHook.down()) { this.drawing = true; this.canvas.setPointerCapture(e.pointerId); return; }
    this.dragging = true;
    this.moved = 0;
    this.last = { x: e.clientX, y: e.clientY };
    this.canvas.setPointerCapture(e.pointerId);
    this.wake();
  };

  private onMove = (e: PointerEvent) => {
    this.wake(); this.at = { x: this.localX(e), y: this.localY(e) };
    // while dragging only the camera moves: the pointer store (read by the tooltip) is left alone, so a drag re-renders nothing
    if (!this.dragging) useUIStore.getState().setPointer(e.clientX, e.clientY);
    if (this.dragging) {
      const dx = e.clientX - this.last.x;
      const dy = e.clientY - this.last.y;
      this.moved += Math.abs(dx) + Math.abs(dy);
      this.cam.rotateByPixels(dx, dy);
      this.cam.snap();
      this.last = { x: e.clientX, y: e.clientY };
      return;
    }
    if (this.mode === 'menu') return; // backdrop: no picking, just the slow orbit
    const now = performance.now();
    if (now - this.lastPick < PICK.throttleMs) return;
    this.lastPick = now;
    const id = this.pick(this.localX(e), this.localY(e));

    if (this.mode === 'setup') {
      // Country picker: hover spotlights the whole nation under the cursor.
      const nid = id > 0 ? getProvince(id)?.nationId ?? '' : '';
      this.hoverNationIdx = nid ? this.nationIndex.get(nid) ?? 0 : 0;
      this.updateHighlight();
      const cur = useSessionStore.getState().setupHoverNationId;
      const next = nid || null;
      if (cur !== next) useSessionStore.getState().setSetupHover(next);
      return;
    }

    // play: province hover feeds the HUD tooltip + fill highlight.
    useUIStore.getState().setHovered(id > 0 ? id : null);
    this.hoverId.value = id > 0 ? id : -1;
    if (this.drawing) mapDragHook.move();
  };

  private onUp = (e: PointerEvent) => {
    if (this.drawing) { this.drawing = false; this.wake(); return mapDragHook.up(); }
    this.dragging = false;
    this.wake();
    if (this.moved >= 6) return; // a drag, not a click
    if (this.mode === 'menu') return;
    const id = this.pick(this.localX(e), this.localY(e));
    if (this.mode === 'setup') {
      // Commit the clicked nation as the reviewed candidate (ocean = no-op).
      const nid = id > 0 ? getProvince(id)?.nationId : undefined;
      if (nid) useSessionStore.getState().setSetupNation(nid);
      return;
    }
    if (picking()) { if (id > 0) togglePick(id); return; }
    useUIStore.getState().select(id > 0 ? id : null);
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1 / GLOBE.wheelZoomStep : GLOBE.wheelZoomStep;
    this.cam.zoomAt(factor, this.localX(e), this.localY(e)); // the ground under the pointer stays under it
    this.wake();
  };

  private localX = (e: { clientX: number }) => e.clientX - this.canvas.getBoundingClientRect().left;
  private localY = (e: { clientY: number }) => e.clientY - this.canvas.getBoundingClientRect().top;

  private draw() {
    const r = this.renderer; r.setRenderTarget(null); if (this.cover < 0.999) r.render(this.scene, this.cam.camera); if (!this.cover || !this.world) return;
    this.world.draw(this.cover); r.setRenderTarget(null); r.setClearColor(this.space, 1); if (!this.names.mesh.visible) return;
    r.autoClear = false; r.clearDepth(); r.render(this.names.mesh, this.cam.camera); r.autoClear = true;
  }

  /** What the camera sees now, cut from the middle: the drawing is gone from the canvas after each frame, so it is made again and copied in the same breath. */
  private copy(w: number, h: number): string | null {
    this.draw(); const c = document.createElement('canvas'), from = this.renderer.domElement; c.width = w; c.height = h;
    const k = Math.max(w / from.width, h / from.height), g = c.getContext('2d'); if (!g) return null;
    g.drawImage(from, (w - from.width * k) / 2, (h - from.height * k) / 2, from.width * k, from.height * k);
    return c.toDataURL('image/jpeg', 0.86);
  }

  private foreseen = 0;
  /** Between two pictures of a map that stands still: a little of the ground we are likely to look at next. Not while a week passes: then every day may change it. */
  private foresee(now: number) {
    if (!this.world || !this.living || now < this.foreseen || useTurns.getState().running) return;
    this.foreseen = now + (this.world.ahead(likelyPlaces()) ? 45 : (foreseeBooks(), 1500));
  }

  /** Pictures still to draw behind the home screen: a few, so that what the graphics card has to prepare is ready before the globe is seen. Then it rests. */
  private warm = 0;
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const nowMs = performance.now(), title = this.mode === 'menu';
    // the home screen covers the globe: nothing is drawn behind it
    if (title && this.warm-- <= 0) { this.warm = 0; return; }
    const moving = this.dragging || !this.cam.settled;
    // zoomed or flown: another province lies under a pointer that has not moved
    if (moving) this.slid = true; else if (this.slid) { this.slid = false; if (this.at && this.mode === 'play') { const id = this.pick(this.at.x, this.at.y); useUIStore.getState().setHovered(id > 0 ? id : null); this.hoverId.value = id > 0 ? id : -1; } }
    const active = moving || pinsMoving() || this.overlay.animating || this.fading || !!this.stale || (this.cover > 0 && !!this.world?.quick) || nowMs - this.lastActivity < GLOBE.idle.graceMs;
    if (!title && !active && nowMs - this.lastRender < 1000 / (this.cover > 0 && this.world?.alive ? GLOBE.idle.living : GLOBE.idle.fps) - 4) { this.pace.n = 0; this.foresee(nowMs); return; }
    if (moving) this.keepPace(nowMs - this.lastRender); else this.pace.n = 0;
    this.lastRender = nowMs;

    const dt = this.clock.getDelta();
    this.cam.update(dt);
    this.overlay.update(dt);
    if (this.stale) { const s = this.stale; this.stale = null; if (s === 'fronts') this.land.fronts(); else this.land.sync(s === 'owners'); if (s === 'owners') this.names.changed(); }

    const alt = this.cam.altitude, w = this.container.clientWidth, h = this.container.clientHeight;
    // the closer, the more is named
    const band = (b: { start: number; end: number }) => Math.max(0, Math.min(1, (b.start - alt) / (b.start - b.end)));
    const bCap = band(GLOBE.capitalReveal), bMaj = band(GLOBE.cityReveal), bTown = band(GLOBE.townReveal);
    const alone = this.live(alt, Math.min(dt, 0.1), moving); if (alone) this.land.tick(); else this.fading = this.land.render(this.renderer, this.cam.camera, alt, w, h);
    this.names.render((2 * Math.tan((GLOBE.fov * Math.PI) / 360) * alt) / h, this.mode !== 'menu' && useLayers.getState().names && !useAsked.getState().asked);
    this.draw();
    placePins(this.cam.camera, w, h, dt);
    mapFrameDrawn();

    // Which names and units to show is settled a few times a second; where they stand, in every picture (map/pins).
    this.labelAccum += dt;
    if (this.labelAccum > (moving ? 0.16 : 0.1)) {
      this.labelAccum = 0;
      if (this.mode === 'play' && bCap > 0.02) this.projectLabels(bCap, bMaj, bTown);
      else if (useLabelStore.getState().labels.length) useLabelStore.getState().setLabels([]);
    }
  };

  /** Under 50 pictures a second while the map is moved, for a while: draw it a little less sharp. */
  private keepPace(gap: number) {
    if (gap > 250) return; // the first picture after a rest
    this.pace.t += gap; this.pace.n++;
    if (this.pace.n < 90) return;
    const gone = this.pace.t / this.pace.n, slow = gone > 20; this.pace = { t: 0, n: 0 };
    if (slow && useSettingsStore.getState().graphics === 'auto' && this.sharp > 0.7) { this.floor = this.sharp; this.sharp = Math.max(0.7, this.sharp * 0.85); this.resize(); }
    // a slow moment is over: back up again, but not to where it was slow twice
    else if (gone < 11 && this.sharp < this.full && ++this.calm > 1) { this.calm = 0; const up = Math.min(this.full, this.sharp / 0.85); if (up < this.floor || this.tries++ < 3) { this.sharp = up; this.resize(); } }
  }

  /** Project visible city labels to screen px (backside culled, decluttered).
   *  Capitals first, then metropolises, then towns — each fading in with its
   *  own reveal band (the same ladder that colours their provinces). */
  private projectLabels(bCap: number, bMaj: number, bTown: number) {
    const w = this.container.clientWidth, h = this.container.clientHeight, alt = this.cam.altitude;
    const out: CityLabel[] = [], scratch = { x: 0, y: 0 }, MAX = 150;
    interface Box { l: number; r: number; t: number; b: number }
    const about = (x: number, y: number, bw: number, bh: number): Box => ({ l: x - bw / 2, r: x + bw / 2, t: y - bh / 2, b: y + bh / 2 });
    // a country's name is the larger, so the cities stand clear of it, and of the units
    const placed: Box[] = this.names.covers((2 * Math.tan((GLOBE.fov * Math.PI) / 360) * alt) / h, (p, o) => this.cam.worldToScreen(p, o), w, h).map((n) => about(n.x, n.y, n.w, n.h));
    placed.push(...markBoxes, ...(alt < DRAWINGS.far ? workBoxes : []));
    const free = (q: Box) => !placed.some((p) => q.l < p.r && q.r > p.l && q.t < p.b && q.b > p.t);
    const tryPlace = (i: number, cls: 1 | 2 | 3, alpha: number) => {
      if (out.length >= MAX || !this.cam.worldToScreen(this.cityWorld[i], scratch)) return;
      const { x, y } = scratch; if (x < -40 || x > w + 40 || y < -20 || y > h + 20) return;
      const long = this.cities[i].name.length * (cls === 1 ? 8 : 6.8) + 6, tall = 18, had = this.sideOf.get(i);
      const at = (s: CityLabel['side']) => s === 'right' ? about(x + 8 + long / 2, y, long, tall) : s === 'left' ? about(x - 8 - long / 2, y, long, tall) : about(x, y + (s === 'over' ? -16 : 16), long, tall);
      if (cls !== 1 && !free(about(x, y, 8, 8))) return; // its place is under a marker: it would name the marker
      // it stays on the side it had while that is free, so names do not jump about under a moving map
      const side = [had, 'right', 'left', 'over', 'under'].find((s): s is CityLabel['side'] => !!s && free(at(s as CityLabel['side'])));
      if (!side) return;
      this.sideOf.set(i, side); placed.push(at(side), about(x, y, 12, 12));
      out.push({ id: i, name: this.cities[i].name, x, y, cls, side, alpha, at: this.cityAt[i] });
    };
    for (let i = 0; i < this.cities.length && out.length < MAX; i++)
      if (this.cities[i].cap) tryPlace(i, 1, bCap);
    if (bMaj > 0.02)
      for (let i = 0; i < this.cities.length && out.length < MAX; i++) {
        const c = this.cities[i];
        if (!c.cap && c.pop >= mapViz.city.majorMinPop) tryPlace(i, 2, bMaj);
      }
    if (bTown > 0.02)
      for (let i = 0; i < this.cities.length && out.length < MAX; i++) {
        const c = this.cities[i];
        if (!c.cap && c.pop < mapViz.city.majorMinPop) tryPlace(i, 3, bTown);
      }
    useLabelStore.getState().setLabels(out);
  }

  private offDams = () => {};
  dispose() {
    this.offDams();
    this.disposed = true;
    registerMapControl(null);
    cancelAnimationFrame(this.raf);
    this.unsub.forEach((u) => u());
    this.land.dispose();
    this.names.dispose(); this.world?.dispose();
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('resize', this.resize);
    useLabelStore.getState().setLabels([]);
    this.pickTarget.dispose();
    this.renderer.dispose();
  }
}

function sphereGeo(positions3: Float32Array, attrs: Record<string, Float32Array> = {}, index?: Uint32Array) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions3, 3));
  for (const [name, arr] of Object.entries(attrs)) g.setAttribute(name, new THREE.BufferAttribute(arr, 1));
  if (index) g.setIndex(new THREE.BufferAttribute(index, 1));
  g.boundingSphere = wholeGlobe();
  return g;
}
