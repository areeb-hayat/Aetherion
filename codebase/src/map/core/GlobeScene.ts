/**
 * GlobeScene — the 3D-globe renderer. Replaces the old flat Equal-Earth scene.
 * The ETL still ships flat Equal-Earth geometry; at load we spherify every layer
 * (see sphere.ts) onto a globe of radius GLOBE_R and orbit it with a perspective
 * camera (OrbitCamera) so zooming in flattens the view like Google Earth and
 * edge countries (NZ, the poles) render correctly.
 *
 * Occlusion is depth-based: an opaque ocean sphere is the base globe; opaque land
 * fills sit just above it and write depth, so the far hemisphere of every
 * translucent/overlay layer is correctly hidden. An atmosphere shell adds the rim.
 *
 * Layer order (radii ascending, render via depth + renderOrder):
 *   ocean → fills → relief → sea tint → lakes → rivers → borders → cities → atmosphere
 */
import { useLit } from '@/store/lit';
import * as THREE from 'three';
import type { FlatMapData } from '@/map/data/mapLoader';
import { GLOBE_R, spherifyPositions, spherifyPoint } from '@/map/data/sphere';
import {
  fillVertex,
  fillFragment,
  oceanVertex,
  oceanFragment,
  lakeVertex,
  lakeFragment,
  riverVertex,
  riverFragment,
  overlayVertex,
  reliefFragment,
  satelliteFragment,
  atmosphereVertex,
  atmosphereFragment,
  quadVertex,
  compositeFragment,
} from '@/map/shaders/globe.glsl';
import { DATA, GLOBE, PICK } from '@/config/gameConfig';
import { OverlayController } from './OverlayController';
import { OrbitCamera } from '@/map/core/OrbitCamera';
import { detectQuality } from './quality';
import { hexToRgb } from '@/lib/color';
import { color, mapViz, mapTheme, type ThemeName } from '@/config/tokens';
import { MAP_ART, MAP_THEMES, type MapArtTier } from '@/config/mapTheme';
import { TileArtLayer } from '@/map/art/TileArtLayer';
import { MAP_STYLE, RIVER_WATER } from '@/config/mapArt';
import { ContourLayer } from '@/map/art/ContourLayer';
import { useSettingsStore } from '@/store/settingsStore';
import { useUIStore } from '@/store/uiStore';
import { useSessionStore, type Screen } from '@/store/sessionStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { getProvince, useWorldStore } from '@/store/worldStore';
import { mapFrameDrawn } from '@/map/mapControl';
import { useLabelStore, type CityLabel } from '@/store/labelStore';
import { useTheatreStore, type Theatre } from '@/store/theatreStore';
import { useUnitMarkerStore, type UnitMarker } from '@/store/unitMarkerStore';
import { useUnitStore, mapEnemies } from '@/store/unitStore';
import { unitName } from '@/sim/units';
import { UNIT_TYPES } from '@/config/units';
import { seenBy } from '@/store/landWar';
import { useSimStore } from '@/store/simStore';
import { getNationStat } from '@/features/menu/nationStats';
import { frontRate, sideOf } from '@/sim/war';
import { yearsElapsed } from '@/sim/growth';
import { useFog } from '@/store/fog';
import { registerMapControl } from '@/map/mapControl';
import { outliner } from '@/map/outline';

const v3 = (hex: string) => {
  const c = hexToRgb(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
};
// Per-layer radius offsets (in globe radii). Two competing constraints:
//   • spread layers apart so coplanar surfaces don't z-fight;
//   • keep them TIGHT so borders/rivers don't visibly part company from the fill
//     edges at grazing angles / extreme zoom (parallax between shells).
// The whole map stack is squeezed into a thin ~0.0002R band just above the fill,
// with paint order resolved by renderOrder (not radius), so borders trace the
// fill colour exactly. Depth-occlusion of the far hemisphere still works because
// every layer depth-tests against the opaque fill + ocean below it.
const R = {
  ocean: GLOBE_R,
  backstop: GLOBE_R * 1.00050, // solid nation fill BELOW districts; shows only in gaps
  fill: GLOBE_R * 1.00060,
  sea: GLOBE_R * 1.00030, // UNDER the land: sea cells run on beneath it and the land's own coast cuts them
  lake: GLOBE_R * 1.00066,
  river: GLOBE_R * 1.00068,
  maritime: GLOBE_R * 1.00069,
  borderInt: GLOBE_R * 1.00070,
  relief: GLOBE_R * 1.00072,
  border: GLOBE_R * 1.00074,
  satellite: GLOBE_R * 1.00090,
  city: GLOBE_R * 1.0020,
  atmosphere: GLOBE_R * 1.006, // thin shell: drawn as a flat ink rim line
};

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
function groundPoint(x: number, y: number): THREE.Vector3 {
  const [sx, sy, sz] = spherifyPoint(x, y, R.border);
  return theatreScratch.set(sx, sy, sz);
}

export class GlobeScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private pickScene = new THREE.Scene();
  private cam: OrbitCamera;
  private clock = new THREE.Clock();

  private overlay: OverlayController;
  private fillMat: THREE.ShaderMaterial;
  private fillGeo?: THREE.BufferGeometry;
  private seaMat?: THREE.ShaderMaterial;
  private oceanMat: THREE.ShaderMaterial;
  private lakeMat!: THREE.ShaderMaterial;
  private reliefMat: THREE.ShaderMaterial;
  private satelliteMat: THREE.ShaderMaterial;
  private internalBorderMat!: THREE.LineBasicMaterial;
  private intlBorderMat!: THREE.LineBasicMaterial;
  private maritimeBorderMat?: THREE.LineBasicMaterial;
  private mapT: (typeof mapTheme)[ThemeName] = mapTheme.night;
  private spaceColor = new THREE.Color(mapTheme.night.space);
  private riverMat?: THREE.ShaderMaterial;
  private riverMesh?: THREE.Mesh;
  private tileArt?: TileArtLayer;
  private contour?: ContourLayer;
  private artTheme: ThemeName = 'night';
  private groundOn = false;

  private reliefMesh: THREE.Mesh;
  private satelliteMesh: THREE.Mesh;
  private internalObjs: THREE.Object3D[] = [];
  private reliefReveal = 0;
  private reliefTarget = 0;
  private satelliteActive = false;
  private atmosMat?: THREE.ShaderMaterial;
  private cityHighlightsOn = 1; // city-province tints only on the sovereignty view
  private terrainColorsOn = 0; // terrain colours belong to the Terrain view only

  private cities: FlatMapData['cities'];
  private cityWorld: THREE.Vector3[] = [];
  private labelAccum = 0;

  // -- interaction mode (menu backdrop / new-game country picker / play) -----
  private mode: 'menu' | 'setup' | 'play' = 'play';
  private nationIndex = new Map<string, number>(); // nation id → 1-based index (0 = none)
  private nationCentroid = new Map<string, { lng: number; lat: number; dist: number }>();
  private hoverNationIdx = 0; // nation under the cursor on the setup screen
  private committedNationIdx = 0; // the reviewed (clicked) setup nation

  private compositeMat: THREE.ShaderMaterial;
  private sceneRT: THREE.WebGLRenderTarget;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  private pickTarget: THREE.WebGLRenderTarget;
  private pickBuffer = new Uint8Array(4);

  private raf = 0;
  private disposed = false;
  private lastPick = 0;
  private dragging = false;
  private moved = 0;
  private last = { x: 0, y: 0 };
  private unsub: Array<() => void> = [];

  // -- render-on-demand (GLOBE.idle): full fps while anything moves, ambient
  //    cadence once everything settles. wake() restores full rate instantly.
  private lastActivity = performance.now();
  private lastRender = 0;
  private reliefSettled = true;

  constructor(
    private container: HTMLElement,
    private canvas: HTMLCanvasElement,
    data: FlatMapData,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    const q = detectQuality(this.renderer);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.tier.pixelRatio));
    this.renderer.setClearColor(this.spaceColor, 1);
    if (import.meta.env.DEV) console.info(`[globe] GPU="${q.gpu}" → ${q.name} quality`);

    this.cam = new OrbitCamera();
    this.overlay = new OverlayController(data.world);
    this.cities = data.cities;

    const opts = { depthBuffer: true, stencilBuffer: false, samples: q.tier.pixelRatio >= 2 ? 4 : 2 }; // MSAA on the scene target: crisp edges
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, opts);
    // no MSAA here: a blended edge pixel reads back as some other id altogether
    this.pickTarget = new THREE.WebGLRenderTarget(1, 1, { ...opts, samples: 0 });

    // -- ocean: the opaque base globe -------------------------------------
    this.oceanMat = new THREE.ShaderMaterial({
      vertexShader: oceanVertex,
      fragmentShader: oceanFragment,
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: v3(mapViz.ocean.deep) },
        uShallow: { value: v3(mapViz.ocean.shallow) },
        uGlow: { value: v3(mapViz.ocean.glow) },
        uShimmer: { value: mapViz.ocean.shimmer },
        uFlow: { value: mapViz.ocean.flowSpeed },
        uGlint: { value: mapViz.ocean.glint },
        uShore: { value: null },
        uShoreOn: { value: 0 },
        uShoreShimmer: { value: mapViz.ocean.shore.shimmerBoost },
        uShoreGlint: { value: mapViz.ocean.shore.glintBoost },
        uShoreLift: { value: mapViz.ocean.shore.colorLift },
        uShorePulse: { value: mapViz.ocean.shore.pulse },
      },
    });
    const oceanMesh = new THREE.Mesh(new THREE.SphereGeometry(R.ocean, 128, 96), this.oceanMat);
    oceanMesh.renderOrder = -10;
    this.scene.add(oceanMesh);

    // Pick backstop: an opaque, id-0 (black) globe in the PICK scene. Without
    // it a pick ray through a sliver gap between province polygons sails on and
    // hits the far hemisphere — hovering a Kashmir seam reported the antipodal
    // Pacific EEZ ("French Polynesia Waters" at Siachen, "Chile Waters" off
    // Dhaka). Black decodes as id 0 = no province.
    const pickOcean = new THREE.Mesh(
      new THREE.SphereGeometry(R.ocean, 96, 64),
      new THREE.MeshBasicMaterial({ color: 0x000000 }),
    );
    this.pickScene.add(pickOcean);

    // -- province fills ----------------------------------------------------
    // City-class texture: each city province carries its settlement class so
    // the WHOLE province can glow (1 = capital, 2 = major city, 3 = town).
    const cityCls = this.buildCityClassTexture(data.cities);
    // Nation-index texture (province id → 1-based nation index) + per-nation
    // framing centroids, so the country picker can spotlight and fly to a whole
    // nation from a single uniform.
    const nationTex = this.buildNationTexture(data);
    this.buildNationCentroids(data);
    // Shared uniform factory — the sea material reuses the fill shader with the
    // terrain/city features switched off.
    const T2 = mapViz.terrain;
    const C = mapViz.city;
    const fillUniforms = (): Record<string, THREE.IUniform> => ({
      uPalette: { value: this.overlay.texture },
      uPaletteW: { value: this.overlay.width },
      uPaletteH: { value: this.overlay.height },
      uHoveredId: { value: -1 },
      uSelectedId: { value: -1 },
      uPickMode: { value: 0 },
      uTime: { value: 0 },
      uFillAlpha: { value: 1 },
      uHoverTint: { value: v3(color.white) },
      uSelectTint: { value: v3(color.gold) },
      uOutline: { value: v3(color.white) },
      uSat: { value: mapViz.fill.saturation },
      uTone: { value: v3(mapViz.fill.tone) },
      uToneAmt: { value: mapViz.fill.toneAmount },
      uShadeAmt: { value: 1 },
      uHoverAmt: { value: mapViz.fill.hoverTintAmount },
      uHoverBright: { value: mapViz.fill.hoverBrighten },
      uSelectWash: { value: new THREE.Vector2(mapViz.fill.selectWash, mapViz.fill.selectPulse) },
      uSelectBright: { value: mapViz.fill.selectBrighten },
      uDimOthers: { value: mapViz.fill.dimOthers },
      // whole-nation spotlight (New Game country picker)
      uNationTex: { value: nationTex },
      uHiNation: { value: 0 },
      // terrain character (driven per-frame by the relief reveal)
      uTerrainPal: { value: this.overlay.terrainTexture },
      uElev: { value: null },
      uTerrainMix: { value: 0 },
      uTintFloor: { value: mapViz.fill.tintFloor },
      uGrain: { value: T2.grain },
      uGrainAtt: { value: 0 },
      uSnow: { value: v3(T2.snow) },
      uSnowStart: { value: T2.snowStart },
      uGround: { value: null },
      uGroundAmt: { value: 0 },
      uGroundRepeat: { value: MAP_ART.groundRepeat },
      // city provinces (reveals driven per-frame by altitude bands)
      uCityCls: { value: cityCls },
      uCapTint: { value: v3(C.capital) },
      uCapStrength: { value: C.capitalStrength },
      uCapReveal: { value: 0 },
      uMajTint: { value: v3(C.major) },
      uMajStrength: { value: C.majorStrength },
      uMajReveal: { value: 0 },
      uTownTint: { value: v3(C.town) },
      uTownStrength: { value: C.townStrength },
      uTownReveal: { value: 0 },
    });
    this.fillMat = new THREE.ShaderMaterial({
      vertexShader: fillVertex,
      fragmentShader: fillFragment,
      uniforms: fillUniforms(),
      side: THREE.DoubleSide, // earcut winding varies post-spherify; far side is depth-occluded
      depthTest: true,
      depthWrite: true,
    });
    const fillGeo = sphereGeo(spherifyPositions(data.fill, R.fill), { aId: data.fillId }, data.fillIdx);
    this.fillGeo = fillGeo;
    const fillMesh = new THREE.Mesh(fillGeo, this.fillMat);
    fillMesh.renderOrder = 0;
    this.scene.add(fillMesh);
    const pickMesh = new THREE.Mesh(fillGeo, this.fillMat);
    this.pickScene.add(pickMesh);

    // -- backstop: solid dissolved-nation fill beneath the districts, so the gaps
    //    between simplified district polygons show the nation colour instead of
    //    the dark ocean sphere ("dark blue patches"). Same palette material, so
    //    it limb-darkens + recolours with overlays identically. Not pickable.
    if (data.fillBk.length > 0) {
      const bkGeo = sphereGeo(spherifyPositions(data.fillBk, R.backstop), { aId: data.fillBkId }, data.fillBkIdx);
      const bkMesh = new THREE.Mesh(bkGeo, this.fillMat);
      bkMesh.renderOrder = -5; // after the ocean (-10), before the district fills (0)
      this.scene.add(bkMesh);
    }

    // -- relief (hillshade, multiplied over fills) ------------------------
    const T = mapViz.terrain;
    const az = (T.lightAz * Math.PI) / 180, alt = (T.lightAlt * Math.PI) / 180;
    const lightDir = new THREE.Vector3(
      Math.cos(alt) * Math.sin(az),
      Math.cos(alt) * Math.cos(az),
      Math.sin(alt),
    );
    this.reliefMat = new THREE.ShaderMaterial({
      vertexShader: overlayVertex,
      fragmentShader: reliefFragment,
      uniforms: {
        uElev: { value: null },
        uElevTexel: { value: new THREE.Vector2(1 / 4096, 1 / 2048) },
        uLightDir: { value: lightDir },
        uExagg: { value: T.exaggeration },
        uAmbient: { value: T.ambient },
        uReveal: { value: 0 },
        uShadowTint: { value: v3(T.shadowTint) },
        uLightTint: { value: v3(T.lightTint) },
      },
      transparent: true,
      blending: THREE.MultiplyBlending,
      depthTest: true,
      depthWrite: false,
    });
    // 512×256 segments: at 192 the sphere's chord sag (R·(1−cos(π/192)) ≈
    // 1.3e-4·R) exceeds the 1.2e-4·R shell gap above the (subdivided, tight)
    // fill, so the whole relief pass loses the depth test and vanishes.
    this.reliefMesh = new THREE.Mesh(new THREE.SphereGeometry(R.relief, 512, 256), this.reliefMat);
    this.reliefMesh.renderOrder = 0.5;
    this.reliefMesh.visible = false;
    this.scene.add(this.reliefMesh);

    // -- satellite (Blue Marble; SAT overlay only) ------------------------
    this.satelliteMat = new THREE.ShaderMaterial({
      vertexShader: overlayVertex,
      fragmentShader: satelliteFragment,
      uniforms: { uTex: { value: null }, uOpacity: { value: 1 } },
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    this.satelliteMesh = new THREE.Mesh(new THREE.SphereGeometry(R.satellite, 192, 128), this.satelliteMat);
    this.satelliteMesh.renderOrder = 6;
    this.satelliteMesh.visible = false;
    this.scene.add(this.satelliteMesh);

    // posToUV puts the north pole at v = 0 (first image row), so equirect
    // textures must NOT be flipped — with the default flipY the DEM samples
    // mirrored latitude: the Alps read as South-Atlantic sea and the whole
    // relief pass discards itself.
    const texLoad = new THREE.TextureLoader();
    texLoad.load(DATA.map.terrain, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.flipY = false;
      this.satelliteMat.uniforms.uTex.value = tex;
    });
    texLoad.load(DATA.map.elevation, (tex) => {
      tex.colorSpace = THREE.NoColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.flipY = false;
      const img = tex.image as { width?: number; height?: number };
      if (img?.width && img?.height)
        this.reliefMat.uniforms.uElevTexel.value.set(1 / img.width, 1 / img.height);
      this.reliefMat.uniforms.uElev.value = tex;
      this.fillMat.uniforms.uElev.value = tex; // snowline in the fill shader
    });
    // Distance-to-coast field (built by `pnpm etl:sea`) → coastal water pulse.
    // Optional: the ocean simply stays calm if the texture isn't built yet.
    texLoad.load(DATA.map.shore, (tex) => {
      tex.colorSpace = THREE.NoColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.flipY = false;
      this.oceanMat.uniforms.uShore.value = tex;
      this.oceanMat.uniforms.uShoreOn.value = 1;
    }, undefined, () => void 0);

    // -- sea provinces (faint owner tint, selectable) ---------------------
    if (data.seaFill.length > 0) {
      const seaUniforms = fillUniforms();
      seaUniforms.uFillAlpha.value = mapViz.sea.tintOpacity;
      seaUniforms.uSat.value = 1;
      seaUniforms.uToneAmt.value = 0;
      seaUniforms.uShadeAmt.value = 0.5;
      seaUniforms.uDimOthers.value = 1; // the faint EEZ tints don't join the focus dim
      this.seaMat = new THREE.ShaderMaterial({
        vertexShader: fillVertex,
        fragmentShader: fillFragment,
        uniforms: seaUniforms,
        side: THREE.DoubleSide,
        transparent: true,
        depthTest: true,
        depthWrite: false,
      });
      const seaGeo = sphereGeo(spherifyPositions(data.seaFill, R.sea), { aId: data.seaId }, data.seaIdx);
      const seaMesh = new THREE.Mesh(seaGeo, this.seaMat);
      seaMesh.renderOrder = 1;
      this.scene.add(seaMesh);
      const seaPick = new THREE.Mesh(seaGeo, this.fillMat);
      this.pickScene.add(seaPick);
      // no sea lines: the only line at sea is the coast itself
    }

    // -- lakes (shaded flowing water, not flat dark holes) ----------------
    this.lakeMat = new THREE.ShaderMaterial({
      vertexShader: lakeVertex,
      fragmentShader: lakeFragment,
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: v3(mapViz.lake.deep) },
        uShallow: { value: v3(mapViz.lake.shallow) },
        uGlow: { value: v3(mapViz.lake.glow) },
        uShimmer: { value: mapViz.lake.shimmer },
        uFlow: { value: mapViz.lake.flowSpeed },
        uGlint: { value: mapViz.lake.glint },
      },
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
    });
    const lakeMesh = new THREE.Mesh(sphereGeo(spherifyPositions(data.lakes, R.lake), {}, data.lakesIdx), this.lakeMat);
    lakeMesh.renderOrder = 2;
    this.scene.add(lakeMesh);

    // -- rivers: tapered flowing-water ribbons -----------------------------
    const riverGeo = buildRiverRibbons(data.rivers, R.river);
    if (riverGeo) {
      const RV = mapViz.river;
      this.riverMat = new THREE.ShaderMaterial({
        vertexShader: riverVertex,
        fragmentShader: riverFragment,
        uniforms: {
          uTime: { value: 0 },
          uBoost: { value: 1 },
          uElev: this.fillMat.uniforms.uElev, // shared with the fill: the same elevation texture
          uCore: { value: v3(RV.core) },
          uMid: { value: v3(RV.mid) },
          uBank: { value: v3(RV.bank) },
          uGlint: { value: v3(RV.glint) },
          uFlow: { value: RV.flowSpeed },
          uOpacity: { value: RV.opacity },
          uZoom: { value: 0 },
          uFadeMajor: { value: new THREE.Vector2(...RV.fadeMajor) },
          uFadeMinor: { value: new THREE.Vector2(...RV.fadeMinor) },
        },
        side: THREE.DoubleSide,
        transparent: true,
        depthTest: true,
        depthWrite: false,
      });
      this.riverMesh = new THREE.Mesh(riverGeo, this.riverMat);
      this.riverMesh.frustumCulled = false;
      this.riverMesh.renderOrder = 3;
      this.riverMesh.visible = false;
      this.scene.add(this.riverMesh);
    }

    // -- borders -----------------------------------------------------------
    const internalSeg = internalBorderLayer(spherifyPositions(data.bordersInternal, R.borderInt), new Float32Array(0)); // one ink, not a tint of the fill
    this.internalBorderMat = internalSeg.material as THREE.LineBasicMaterial;
    this.internalObjs = [internalSeg];
    this.scene.add(internalSeg);
    const intl = lineLayer(spherifyPositions(data.bordersIntl, R.border), mapViz.border.intl, mapViz.border.intlOpacity, 4.1);
    this.intlBorderMat = intl.material as THREE.LineBasicMaterial;
    this.scene.add(intl);

    // -- city label anchors (cities render as coloured PROVINCES, not dots;
    //    only their name labels need world positions) ------------------------
    for (const c of data.cities) {
      const [x, y, z] = spherifyPoint(c.x, c.y, R.city);
      this.cityWorld.push(new THREE.Vector3(x, y, z));
    }

    // -- atmosphere rim ----------------------------------------------------
    const atmosMat = new THREE.ShaderMaterial({
      vertexShader: atmosphereVertex,
      fragmentShader: atmosphereFragment,
      uniforms: {
        uColor: { value: v3(mapViz.globe.atmosphere) },
        uStrength: { value: mapViz.globe.atmosphereStrength },
      },
      transparent: true,
      side: THREE.FrontSide,
      blending: THREE.NormalBlending,
      depthWrite: false,
      depthTest: true,
    });
    this.atmosMat = atmosMat;
    const atmos = new THREE.Mesh(new THREE.SphereGeometry(R.atmosphere, 64, 48), atmosMat);
    atmos.renderOrder = 20;
    this.scene.add(atmos);

    // -- final composite (vignette + grade) -------------------------------
    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: quadVertex,
      fragmentShader: compositeFragment,
      uniforms: {
        uScene: { value: this.sceneRT.texture },
        uVignette: { value: mapViz.post.vignette },
        uGrain: { value: 0 },
        uGradeShadow: { value: v3(mapViz.post.gradeShadow) },
        uGradeHi: { value: v3(mapViz.post.gradeHighlight) },
        uGradeStrength: { value: mapViz.post.gradeStrength },
      },
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compositeMat);
    quad.frustumCulled = false;
    this.quadScene.add(quad);

    // -- theme: Calm Brutal day/night palette for the map ---------------------
    this.applyMapTheme(useSettingsStore.getState().theme);
    this.unsub.push(
      useSettingsStore.subscribe((st, prev) => {
        if (st.theme !== prev.theme) {
          this.applyMapTheme(st.theme);
          this.overlay.setOverlay(useUIStore.getState().activeOverlay); // day and night paint countries differently
          this.wake();
        }
      }),
    );

    // -- map art: stamps + ground detail, themed (Calm Brutal) --------------
    this.initMapArt(data, q.name);

    // -- store bindings ----------------------------------------------------
    this.unsub.push(
      useUIStore.subscribe((s, prev) => {
        if (s.activeOverlay !== prev.activeOverlay) {
          this.overlay.setOverlay(s.activeOverlay);
          this.reliefTarget = s.activeOverlay === 'terrain' ? 1 : 0;
          this.satelliteActive = s.activeOverlay === 'satellite';
          // Gold capitals over a GDP heat map would lie — political view only.
          this.cityHighlightsOn = s.activeOverlay === 'sovereignty' ? 1 : 0;
          // Terrain colours stay on the Terrain view; Sovereignty keeps its
          // political fills at every zoom (relief shading still applies).
          this.terrainColorsOn = s.activeOverlay === 'terrain' ? 1 : 0;
          this.wake();
        }
        if (s.selectedProvinceId !== prev.selectedProvinceId) {
          this.fillMat.uniforms.uSelectedId.value = s.selectedProvinceId ?? -1;
          if (this.seaMat) this.seaMat.uniforms.uSelectedId.value = s.selectedProvinceId ?? -1;
          this.wake();
        }
      }),
    );

    // -- session bindings: drive the interaction mode + country picker -------
    // NB: wake only on REAL transitions — sessionStore also mutates on every
    // 2s autosave, which must not hold the renderer at full rate.
    this.unsub.push(
      useSessionStore.subscribe((s, prev) => {
        if (s.screen !== prev.screen) {
          this.applyScreen(s.screen);
          this.wake();
        }
        if (s.setupNationId !== prev.setupNationId) {
          this.onSetupNationChanged(s.setupNationId);
          this.wake();
        }
      }),
    );
    this.applyScreen(useSessionStore.getState().screen);

    // -- diplomacy binding: the DIP/COA overlays are LIVE — recolour when any
    //    relationship changes while one of them is on screen.
    this.unsub.push(
      useDiplomacyStore.subscribe((s, prev) => {
        if (s.rev === prev.rev) return;
        const active = useUIStore.getState().activeOverlay;
        if (active === 'diplomatic' || active === 'coalition' || active === 'sides') {
          this.overlay.setOverlay(active);
          this.wake();
        }
      }),
    );

    // -- a place taken or lost changes sides on the military map
    this.unsub.push(
      useUnitStore.subscribe((s, prev) => {
        if (s.control === prev.control || useUIStore.getState().activeOverlay !== 'sides') return;
        this.overlay.setOverlay('sides');
        this.wake();
      }),
    );

    // -- smart orders: the picked unit lights the provinces it can be ordered to; the rest go grey
    this.unsub.push(
      useLit.subscribe((s, prev) => {
        if (s.rev === prev.rev) return;
        this.overlay.setOverlay(useUIStore.getState().activeOverlay);
        this.wake();
      }),
    );

    // -- fallout binding: a warhead has landed while the NUC view is up.
    this.unsub.push(
      useNuclearStore.subscribe((s, prev) => {
        if (s.fallout === prev.fallout || useUIStore.getState().activeOverlay !== 'fallout') return;
        this.overlay.setOverlay('fallout');
        this.wake();
      }),
    );

    // -- sovereignty binding: a peace has moved a border. EVERY overlay is
    //    affected — the political fills obviously, but so are population, GDP
    //    and military strength, which are all read per owner. Recolouring is
    //    the palette's ordinary cross-fade, so the annexation arrives as the
    //    map bleeding into its new colours rather than snapping.
    this.unsub.push(
      useWorldStore.subscribe((s, prev) => {
        if (s.sovereigntyRev === prev.sovereigntyRev) return;
        this.overlay.setOverlay(useUIStore.getState().activeOverlay);
        this.wake();
      }),
    );

    // -- events ------------------------------------------------------------
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointerleave', () => useUIStore.getState().setHovered(null));
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('resize', this.resize);

    this.resize();
    this.loop();

    registerMapControl({
      zoomBy: (f) => this.cam.zoomBy(f),
      resetView: () => this.cam.resetTo(),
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
      project: (x, y, out) => this.cam.worldToScreen(groundPoint(x, y), out),
      circle: (x, y, km) => {
        const c = groundPoint(x, y).clone();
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
  }

  resetView() {
    this.cam.resetTo();
  }

  private resize = () => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const pr = this.renderer.getPixelRatio();
    this.renderer.setSize(w, h, false);
    this.sceneRT.setSize(Math.max(1, w * pr), Math.max(1, h * pr));
    this.cam.resize(w, h);
    this.wake();
  };

  /** id-indexed texture (palette layout): r = settlement class of the province
   *  (0 none / 1 capital / 2 major city / 3 town). Strongest class wins when a
   *  province holds several cities. */
  private buildCityClassTexture(cities: FlatMapData['cities']) {
    const w = this.overlay.width;
    const h = this.overlay.height;
    const data = new Float32Array(w * h * 4);
    for (const c of cities) {
      if (!c.province || c.province * 4 >= data.length) continue;
      // Small towns keep their label but don't tint the province — otherwise
      // dense regions turn into a patchwork of highlighted provinces.
      if (!c.cap && c.pop < mapViz.city.townMinPop) continue;
      const cls = c.cap ? 1 : c.pop >= mapViz.city.majorMinPop ? 2 : 3;
      const o = c.province * 4;
      if (data[o] === 0 || cls < data[o]) data[o] = cls;
    }
    const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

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
    this.fillMat.uniforms.uHoveredId.value = -1;
    if (this.seaMat) this.seaMat.uniforms.uHoveredId.value = -1;
    this.hoverNationIdx = 0;

    if (this.mode === 'menu') {
      useUIStore.getState().setHovered(null);
      this.committedNationIdx = 0;
      this.setHighlightNation(0);
      this.cam.resetTo();
    } else if (this.mode === 'setup') {
      useUIStore.getState().setHovered(null);
      this.cam.resetTo();
      this.onSetupNationChanged(useSessionStore.getState().setupNationId);
    } else {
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
    this.fillMat.uniforms.uHiNation.value = idx;
    if (this.seaMat) this.seaMat.uniforms.uHiNation.value = idx;
  }

  private flyToNation(id: string) {
    const c = this.nationCentroid.get(id);
    if (c) this.cam.flyTo(c.lng, c.lat, c.dist);
  }

  private pick(px: number, py: number): number {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.fillMat.uniforms.uPickMode.value = 1;
    this.cam.camera.setViewOffset(w, h, px, py, 1, 1);
    this.renderer.setRenderTarget(this.pickTarget);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear();
    this.renderer.render(this.pickScene, this.cam.camera);
    this.renderer.readRenderTargetPixels(this.pickTarget, 0, 0, 1, 1, this.pickBuffer);
    this.renderer.setRenderTarget(null);
    this.cam.camera.clearViewOffset();
    this.fillMat.uniforms.uPickMode.value = 0;
    const [r, g, b] = this.pickBuffer;
    return r | (g << 8) | (b << 16);
  }

  /** Restore full frame rate (render-on-demand). Cheap — just a timestamp. */
  private wake() {
    this.lastActivity = performance.now();
  }

  private onDown = (e: PointerEvent) => {
    this.dragging = true;
    this.moved = 0;
    this.last = { x: e.clientX, y: e.clientY };
    this.canvas.setPointerCapture(e.pointerId);
    this.wake();
  };

  private onMove = (e: PointerEvent) => {
    this.wake();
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
    this.fillMat.uniforms.uHoveredId.value = id > 0 ? id : -1;
    if (this.seaMat) this.seaMat.uniforms.uHoveredId.value = id > 0 ? id : -1;
  };

  private onUp = (e: PointerEvent) => {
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
    useUIStore.getState().select(id > 0 ? id : null);
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1 / GLOBE.wheelZoomStep : GLOBE.wheelZoomStep;
    this.cam.zoomBy(factor);
    this.wake();
  };

  private localX = (e: { clientX: number }) => e.clientX - this.canvas.getBoundingClientRect().left;
  private localY = (e: { clientY: number }) => e.clientY - this.canvas.getBoundingClientRect().top;

  private loop = () => {
    if (this.disposed) return;

    // -- render-on-demand gate (GLOBE.idle) --------------------------------
    // Full frame rate while anything moves: dragging, camera easing, an overlay
    // cross-fade, a relief reveal, the menu auto-orbit, or any interaction in
    // the last grace window. Once still, drop to the ambient cadence — the
    // ocean keeps breathing at idle.fps while the iGPU rests.
    // The home page is an opaque custom screen: the planet does not render behind it.
    if (this.mode === 'menu') {
      this.raf = requestAnimationFrame(this.loop);
      return;
    }
    const nowMs = performance.now();
    const active =
      this.dragging ||
      !this.cam.settled ||
      this.overlay.animating ||
      !this.reliefSettled ||
      !!this.tileArt?.animating ||
      nowMs - this.lastActivity < GLOBE.idle.graceMs;
    if (!active && nowMs - this.lastRender < 1000 / GLOBE.idle.fps) {
      this.raf = requestAnimationFrame(this.loop);
      return;
    }
    this.lastRender = nowMs;

    const dt = this.clock.getDelta();
    this.cam.update(dt);
    this.overlay.update(dt);
    const t = this.clock.elapsedTime;
    this.fillMat.uniforms.uTime.value = t;
    this.oceanMat.uniforms.uTime.value = 0;
    this.lakeMat.uniforms.uTime.value = 0;
    if (this.seaMat) this.seaMat.uniforms.uTime.value = 0;

    const alt = this.cam.altitude;
    const z01 = this.cam.zoom01;
    // Rivers: boosted width for readability when far out, real km width close.
    if (this.riverMat && this.riverMesh) {
      const RV = mapViz.river;
      this.riverMat.uniforms.uZoom.value = z01;
      this.riverMat.uniforms.uTime.value = 0; // static water: no flowing effect
      this.riverMat.uniforms.uBoost.value = 1 + (RV.widthBoostFar - 1) * Math.pow(1 - z01, 1.5);
      this.riverMesh.visible = z01 > RV.fadeMajor[0];
    }

    // Reveals keyed on altitude (start > end because closer = lower altitude).
    const band = (b: { start: number; end: number }) =>
      Math.max(0, Math.min(1, (b.start - alt) / (b.start - b.end)));
    const zr = band(GLOBE.reliefReveal);
    const bCap = band(GLOBE.capitalReveal);
    const bMaj = band(GLOBE.cityReveal);
    const bTown = band(GLOBE.townReveal);
    this.fillMat.uniforms.uCapReveal.value = bCap * this.cityHighlightsOn;
    this.fillMat.uniforms.uMajReveal.value = bMaj * this.cityHighlightsOn;
    this.fillMat.uniforms.uTownReveal.value = bTown * this.cityHighlightsOn;

    const target = Math.max(zr, this.reliefTarget);
    this.reliefReveal += (target - this.reliefReveal) * (1 - Math.pow(1 - 0.16, dt * 60));
    this.reliefSettled = Math.abs(target - this.reliefReveal) < 0.004;
    const reliefOn = false; // built-in terrain retired: custom map art replaces it
    this.reliefMat.uniforms.uReveal.value = this.satelliteActive ? 0 : this.reliefReveal;
    // Terrain character (Civ-6 close-up look) — Terrain view only; the
    // Sovereignty map stays honestly political at every zoom.
    this.fillMat.uniforms.uTerrainMix.value =
      0 * this.terrainColorsOn * this.reliefReveal;
    // Grain is a close-up detail; from a vista it aliases into a dot lattice.
    this.fillMat.uniforms.uGrainAtt.value = band({ start: 0.4, end: 0.15 });
    this.reliefMesh.visible = reliefOn;
    this.tileArt?.update(this.cam.camera, this.cam.distance, alt, performance.now());
    this.contour?.render(this.renderer, this.cam.camera, alt, this.container.clientWidth, this.container.clientHeight);
    this.satelliteMesh.visible = this.satelliteActive;
    this.internalBorderMat.opacity = zr * Math.max(0.85, this.mapT.borderInternalOpacity);
    for (const o of this.internalObjs) o.visible = zr > 0.015;

    // Render the globe → RT, then composite (vignette + grade) → screen.
    this.renderer.setClearColor(this.spaceColor, 1);
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.clear();
    this.renderer.render(this.scene, this.cam.camera);
    this.compositeMat.uniforms.uScene.value = this.sceneRT.texture;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCam);
    mapFrameDrawn();

    // DOM labels — projected a few times a second, LOD-gated by reveal class.
    this.labelAccum += dt;
    // while the camera moves, every frame: a label that trails the map looks loose
    if (this.labelAccum > 0.1 || this.dragging || !this.cam.settled) {
      this.labelAccum = 0;
      if (this.mode === 'play' && bCap > 0.02) this.projectLabels(bCap, bMaj, bTown);
      else if (useLabelStore.getState().labels.length) useLabelStore.getState().setLabels([]);
      // War theatres ride the same cadence. They are NOT gated on the label
      // reveal band: a war is worth seeing from the framed world, which is
      // exactly the zoom at which no city label is drawn.
      if (this.mode === 'play') this.projectTheatres();
      else if (useTheatreStore.getState().theatres.length) useTheatreStore.getState().setTheatres([]);
      // The player's units (WAR_MODEL slice 2): one marker per province.
      if (this.mode === 'play') this.projectUnits();
      else if (useUnitMarkerStore.getState().markers.length) useUnitMarkerStore.getState().setMarkers([]);
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  /** Project every live war onto the screen: where each side's weight sits,
   *  and where the FRONT between them stands today.
   *
   *  The front is the model's own number (-100..+100 toward the aggressor's
   *  aims), so its screen position is a straight interpolation along the axis
   *  between the two capitals — at 0 the marker sits on the midpoint, at +100
   *  it is on the defender's capital. Nothing here decides anything; the war
   *  is decided in `sim/war` and this reads it out. Which is what makes it
   *  worth drawing: a front creeping across the map IS the simulation. */
  /** Flat Calm Brutal water, hairline borders and quiet fills (see mapTheme). */
  private applyMapTheme(name: ThemeName) {
    const t = mapTheme[name] ?? mapTheme.night;
    this.mapT = t;
    this.spaceColor.set(t.space);
    this.renderer.setClearColor(this.spaceColor, 1);
    const c = (h: string) => new THREE.Color(h);
    if (this.atmosMat) {
      this.atmosMat.uniforms.uColor.value = c(t.borderIntl);
      this.atmosMat.uniforms.uStrength.value = 1;
    }
    // water: one flat colour, no shimmer / glint / coastal pulse
    const o = this.oceanMat.uniforms;
    o.uDeep.value = c(t.ocean); o.uShallow.value = c(t.ocean); o.uGlow.value = c(t.ocean);
    o.uShimmer.value = 0; o.uGlint.value = 0; o.uFlow.value = 0;
    o.uShoreShimmer.value = 0; o.uShoreGlint.value = 0; o.uShoreLift.value = 0; o.uShorePulse.value = 0;
    const l = this.lakeMat.uniforms;
    l.uDeep.value = c(t.lake); l.uShallow.value = c(t.lake); l.uGlow.value = c(t.lake);
    l.uShimmer.value = 0; l.uGlint.value = 0; l.uFlow.value = 0;
    if (this.riverMat) {
      const r = this.riverMat.uniforms;
      const W = RIVER_WATER[name === 'day' ? 'day' : 'night'];
      r.uCore.value = c(W.core); r.uMid.value = c(W.mid); r.uBank.value = c(W.edge); r.uGlint.value = c(W.core);
      r.uFlow.value = 0; r.uTime.value = 0;
      r.uOpacity.value = 1;
    }
    // political fills
    for (const m of [this.fillMat]) {
      const u = m.uniforms;
      u.uSat.value = t.fillSaturation; u.uTone.value = c(t.fillTone); u.uToneAmt.value = t.fillToneAmount;
      u.uHoverTint.value = c(t.hoverTint); u.uHoverAmt.value = t.hoverAmount; u.uHoverBright.value = t.hoverBrighten;
      u.uSelectTint.value = c(t.selectTint); u.uOutline.value = c(t.borderIntl === '#000000' ? '#ececec' : t.borderIntl); u.uSelectWash.value = new THREE.Vector2(t.selectWash, 0);
      u.uSelectBright.value = t.selectBrighten; u.uDimOthers.value = t.dimOthers; u.uShadeAmt.value = 0;
    }
    if (this.seaMat) { this.seaMat.uniforms.uSelectTint.value = c(t.selectTint); this.seaMat.uniforms.uOutline.value = c(t.borderIntl === '#000000' ? '#ececec' : t.borderIntl); }
    // borders
    this.intlBorderMat.color.set(t.borderIntl); this.intlBorderMat.opacity = t.borderIntlOpacity;
    if (this.maritimeBorderMat) { this.maritimeBorderMat.color.set(t.borderMaritime); this.maritimeBorderMat.opacity = t.borderMaritimeOpacity; }
    this.internalBorderMat.color.set(this.internalBorderMat.vertexColors ? '#ffffff' : t.borderIntl);
  }

  private projectTheatres() {
    const wars = Object.values(useDiplomacyStore.getState().wars);
    const prev = useTheatreStore.getState().theatres;
    if (wars.length === 0) {
      if (prev.length) useTheatreStore.getState().setTheatres([]);
      return;
    }
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const m = mapViz.war.cullMargin;
    const player = useSessionStore.getState().playerNation;
    const a = { x: 0, y: 0 };
    const b = { x: 0, y: 0 };
    const f = { x: 0, y: 0 };
    const out: Theatre[] = [];

    for (const war of wars) {
      const ca = getNationStat(war.attacker)?.centroid;
      const cb = getNationStat(war.defender)?.centroid;
      if (!ca || !cb) continue;
      // t = 0 at the attacker, 1 at the defender: the front starts halfway and
      // walks toward whoever is giving ground.
      const t = 0.5 + war.front / 200;
      const fx = ca[0] + (cb[0] - ca[0]) * t;
      const fy = ca[1] + (cb[1] - ca[1]) * t;
      if (
        !this.cam.worldToScreen(theatrePoint(ca[0], ca[1]), a) ||
        !this.cam.worldToScreen(theatrePoint(cb[0], cb[1]), b) ||
        !this.cam.worldToScreen(theatrePoint(fx, fy), f)
      )
        continue;
      if (f.x < -m || f.x > w + m || f.y < -m || f.y > h + m) continue;

      // How hard it is still being fought: two rested armies hammer, two spent
      // ones barely move. The same exhaustion that decides the war.
      const spent = Math.max(war.attackerExhaustion, war.defenderExhaustion);
      const rate = frontRate(war, yearsElapsed(useSimStore.getState().gameHours));
      out.push({
        key: `${war.attacker}|${war.defender}`,
        attacker: war.attacker,
        defender: war.defender,
        ax: a.x,
        ay: a.y,
        bx: b.x,
        by: b.y,
        fx: f.x,
        fy: f.y,
        front: war.front,
        drive: rate > 1e-4 ? 1 : rate < -1e-4 ? -1 : 0,
        intensity: Math.max(0.15, 1 - spent),
        own: !!player && !!sideOf(war, player),
        attackers: 1 + war.attackerAllies.length,
        defenders: 1 + war.defenderAllies.length,
      });
    }
    useTheatreStore.getState().setTheatres(out);
  }

  /** Project the player's units: a marker per province they stand in, the
   *  strongest unit's glyph, its name or the stack's size, and where the
   *  first of them is marching. Backside stacks are culled; off-screen ones are NOT: the counters merge on the ground, and a
   *  group whose members came and went with the screen edge jumped as the map was panned (UnitMarkers culls after merging). */
  private projectUnits() {
    const me = useSessionStore.getState().playerNation;
    const units = useUnitStore.getState().units;
    if (!me || units.length === 0) {
      if (useUnitMarkerStore.getState().markers.length) useUnitMarkerStore.getState().setMarkers([]);
      return;
    }
    const provinces = useWorldStore.getState().provinces;
    // Ours, and the enemy's in the wars we fight on the map (slice 3) —
    // co-belligerents on either side included (slice 8c).
    const enemy = new Map<string, boolean>();
    const isEnemy = (n: string) => {
      let v = enemy.get(n);
      if (v === undefined) enemy.set(n, (v = mapEnemies(n, me)));
      return v;
    };
    const stacks = new Map<number, typeof units>();
    for (const u of units) {
      if ((u.nation !== me && !isEnemy(u.nation)) || u.order?.kind === 'FORMING') continue;
      // Ships and squadrons sit at their bases; on the war map, land units —
      // and only those we have seen (slice 7b).
      // Surface ships at sea are always seen; submarines never are.
      const surfaceAtSea = UNIT_TYPES[u.type].domain === 'naval' && u.type !== 'SUBMARINE' && !!provinces.get(u.location)?.isSea;
      if (u.nation !== me && !surfaceAtSea && (UNIT_TYPES[u.type].domain !== 'land' || !(useFog.getState().reveal || seenBy(me)?.has(u.id)))) continue;
      const k = u.location * 3 + (u.nation === me ? 0 : 1);
      const list = stacks.get(k);
      if (list) list.push(u);
      else stacks.set(k, [u]);
    }
    const p = { x: 0, y: 0 };
    const q = { x: 0, y: 0 };
    const out: UnitMarker[] = [];
    for (const [key, list] of stacks) {
      const pid = Math.floor(key / 3);
      const c = provinces.get(pid)?.centroid;
      if (!c || !this.cam.worldToScreen(theatrePoint(c[0], c[1]), p)) continue;
      const top = list.reduce((a, b) => (UNIT_TYPES[b.type].weight > UNIT_TYPES[a.type].weight ? b : a));
      const mover = list.find((u) => u.order?.kind === 'MOVE');
      let to: { x: number; y: number } | undefined;
      if (mover && mover.order?.kind === 'MOVE') {
        const dc = provinces.get(mover.order.path[mover.order.path.length - 1])?.centroid;
        if (dc && this.cam.worldToScreen(theatrePoint(dc[0], dc[1]), q)) to = { x: q.x, y: q.y };
      }
      out.push({
        key,
        side: key % 3 === 0 ? 'own' : 'enemy',
        x: p.x,
        y: p.y,
        icon: UNIT_TYPES[top.type].icon,
        // Supply (slice 4): a stack is as supplied as its worst-off unit.
        label: (list.length === 1 ? unitName(top) : `${list.length} units`) + supplyTag(list),
        count: list.length,
        unitIds: list.map((u) => u.id),
        to,
      });
      if (out.length >= 3000) break;
    }
    useUnitMarkerStore.getState().setMarkers(out);
  }

  /** Project visible city labels to screen px (backside culled, decluttered).
   *  Capitals first, then metropolises, then towns — each fading in with its
   *  own reveal band (the same ladder that colours their provinces). */
  private projectLabels(bCap: number, bMaj: number, bTown: number) {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const out: CityLabel[] = [];
    // boxes of the labels already placed: a name is kept only if its whole chip clears them
    const placed: { l: number; r: number; t: number; b: number }[] = [];
    const scratch = { x: 0, y: 0 };
    const MAX = 150;
    // unit counters (about 46 x 24 px, centred on their point) are not covered by a town or city name; a capital keeps its name
    const counters = useUnitMarkerStore.getState().markers;
    const tryPlace = (i: number, cls: 1 | 2 | 3, alpha: number, sepX: number) => {
      if (out.length >= MAX) return;
      if (!this.cam.worldToScreen(this.cityWorld[i], scratch)) return;
      if (scratch.x < -40 || scratch.x > w + 40 || scratch.y < -20 || scratch.y > h + 20) return;
      // the chip is centred on its anchor and sits above it (CityLabels: translate(-50%, -140%))
      const half = (this.cities[i].name.length * (cls === 1 ? 8.4 : cls === 2 ? 6.4 : 6) + 14) / 2;
      const box = { l: scratch.x - half - 3, r: scratch.x + half + 3, t: scratch.y - 30, b: scratch.y - 6 };
      void sepX;
      if (cls !== 1) for (const m of counters) if (box.l < m.x + 24 && box.r > m.x - 24 && box.t < m.y + 13 && box.b > m.y - 13) return;
      for (const p of placed) if (box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t) return;
      placed.push(box);
      out.push({ id: i, name: this.cities[i].name, x: scratch.x, y: scratch.y, cls, alpha });
    };
    for (let i = 0; i < this.cities.length && out.length < MAX; i++)
      if (this.cities[i].cap) tryPlace(i, 1, bCap, 64);
    if (bMaj > 0.02)
      for (let i = 0; i < this.cities.length && out.length < MAX; i++) {
        const c = this.cities[i];
        if (!c.cap && c.pop >= mapViz.city.majorMinPop) tryPlace(i, 2, bMaj, 50);
      }
    if (bTown > 0.02)
      for (let i = 0; i < this.cities.length && out.length < MAX; i++) {
        const c = this.cities[i];
        if (!c.cap && c.pop < mapViz.city.majorMinPop) tryPlace(i, 3, bTown, 44);
      }
    useLabelStore.getState().setLabels(out);
  }

  /** Stamps (instanced trees, rocks…) and the ground detail texture, then the
   *  day/night palette. 'auto' follows the GPU tier: full on a strong GPU, light otherwise. */
  private initMapArt(data: FlatMapData, gpu: 'high' | 'low') {
    const pref = useSettingsStore.getState().mapArt;
    const tier: MapArtTier = pref === 'auto' ? (gpu === 'high' ? 'full' : 'light') : pref;
    // Painted tile art replaces the Kenney stamps and the grey ground detail.
    this.groundOn = false;
    void data;
    const U = this.fillMat.uniforms;
    const asked = import.meta.env.DEV ? new URLSearchParams(location.search).get('map') : null;
    if ((asked ?? MAP_STYLE) !== 'painted') {
      this.contour = new ContourLayer({
        fillGeo: this.fillGeo!, river: this.riverMat, palette: U.uPalette, paletteW: U.uPaletteW,
        hoverId: U.uHoveredId, selId: U.uSelectedId, ocean: this.oceanMat, lake: this.lakeMat,
        sea: this.seaMat, maritime: this.maritimeBorderMat, composite: this.compositeMat,
      // Elevation steps are on (map/art/ContourLayer); step ink is tuned in CONTOUR so it stays under the borders.
      }, false, () => this.wake());
      this.scene.add(this.contour.group);
      this.pickScene.add(this.contour.riverPick);
    } else if (tier !== 'off') {
      this.tileArt = new TileArtLayer(
        { uHoveredId: U.uHoveredId, uSelectedId: U.uSelectedId, uHoverTint: U.uHoverTint, uSelectTint: U.uSelectTint, uPalette: U.uPalette, uPaletteW: U.uPaletteW, uElev: U.uElev, fillGeo: this.fillGeo },
        tier,
        () => this.wake(),
      );
      this.scene.add(this.tileArt.group);
    }
    if (this.groundOn) {
      new THREE.TextureLoader().load('/assets/map-art/ground.png', (tex) => {
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.colorSpace = THREE.NoColorSpace;
        this.fillMat.uniforms.uGround.value = tex;
        this.applyMapArtTheme(this.artTheme);
      });
    }
    this.applyMapArtTheme(useSettingsStore.getState().theme);
    this.unsub.push(
      useSettingsStore.subscribe((s, prev) => {
        if (s.theme !== prev.theme) this.applyMapArtTheme(s.theme);
      }),
    );
  }

  /** Day/night for the map ART only (stamps, ground detail, terrain colours, hillshade).
   *  Water, borders and political fills are `applyMapTheme` (config/tokens mapTheme). */
  private applyMapArtTheme(name: ThemeName) {
    this.artTheme = name;
    const T = MAP_THEMES[name];
    this.fillMat.uniforms.uGroundAmt.value = this.groundOn ? T.groundDetail : 0;
    this.reliefMat.uniforms.uAmbient.value = T.reliefAmbient;
    this.overlay.setTerrainTheme(name);
    this.tileArt?.setTheme(name);
    this.contour?.setTheme(name);
    this.wake();
  }

  dispose() {
    this.disposed = true;
    registerMapControl(null);
    cancelAnimationFrame(this.raf);
    this.unsub.forEach((u) => u());
    this.tileArt?.dispose();
    this.contour?.dispose();
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('resize', this.resize);
    useLabelStore.getState().setLabels([]);
    this.sceneRT.dispose();
    this.pickTarget.dispose();
    this.renderer.dispose();
  }
}

/** " · cut off" / " · supply 60%" for a stack short of supply, else "". */
function supplyTag(list: readonly { supply?: number }[]): string {
  const worst = Math.min(...list.map((u) => u.supply ?? 1));
  if (worst <= 0) return ' · cut off';
  return worst < 1 ? ` · supply ${Math.round(worst * 100)}%` : '';
}

/* ---- geometry helpers ----------------------------------------------------*/
function sphereGeo(positions3: Float32Array, attrs: Record<string, Float32Array> = {}, index?: Uint32Array) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions3, 3));
  for (const [name, arr] of Object.entries(attrs)) {
    g.setAttribute(name, new THREE.BufferAttribute(arr, 1));
  }
  if (index) g.setIndex(new THREE.BufferAttribute(index, 1));
  // No normal attribute needed — shaders derive the sphere normal from position.
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), GLOBE_R * 1.1);
  return g;
}

function lineLayer(positions3: Float32Array, hex: string, opacity: number, order: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions3, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), GLOBE_R * 1.1);
  const mat = new THREE.LineBasicMaterial({
    color: new THREE.Color(hex),
    transparent: true,
    opacity,
    depthTest: true,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(g, mat);
  lines.frustumCulled = false;
  lines.renderOrder = order;
  return lines;
}

/**
 * Expand the river stream ([nPts, importance, x,y ...] per polyline) into a
 * tapered ribbon: every point emits two vertices; the lateral half-width offset
 * (in the sphere's local tangent plane) is stored as an attribute so the vertex
 * shader can boost width when zoomed out without rebuilding geometry.
 */
function buildRiverRibbons(stream: Float32Array, radius: number): THREE.BufferGeometry | null {
  if (!stream || stream.length < 6) return null;
  const RV = mapViz.river;
  const KM = 1 / 6371; // world units per km (GLOBE_R = 1 earth radius)
  // one clean ribbon per river: hairline tributaries are left to the carved channel in the ground art
  {
    const keep: number[] = [];
    for (let j = 0; j + 2 <= stream.length;) {
      const m = Math.round(stream[j]);
      if (m < 2) break;
      if (stream[j + 1] >= RV.minImportance) for (let q = 0; q < 2 + m * 2; q++) keep.push(stream[j + q]);
      j += 2 + m * 2;
    }
    stream = Float32Array.from(keep);
    if (stream.length < 6) return null;
  }

  let i = 0, totalPts = 0, lines = 0;
  while (i + 2 <= stream.length) {
    const n = Math.round(stream[i]);
    if (n < 2) break;
    totalPts += n;
    lines++;
    i += 2 + n * 2;
  }
  if (totalPts < 2) return null;

  const vCount = totalPts * 2;
  const pos = new Float32Array(vCount * 3);
  const off = new Float32Array(vCount * 3);
  const across = new Float32Array(vCount);
  const along = new Float32Array(vCount);
  const imp = new Float32Array(vCount);
  const idx = new Uint32Array((totalPts - lines) * 6);
  let v = 0, ii = 0;
  i = 0;
  const tan = new THREE.Vector3(), lat = new THREE.Vector3(), nrm = new THREE.Vector3();
  while (i + 2 <= stream.length) {
    const n = Math.round(stream[i++]);
    if (n < 2) break;
    const importance = stream[i++];
    const pts: THREE.Vector3[] = new Array(n);
    for (let k = 0; k < n; k++) {
      const [x, y, z] = spherifyPoint(stream[i + k * 2], stream[i + k * 2 + 1], radius);
      pts[k] = new THREE.Vector3(x, y, z);
    }
    i += n * 2;
    const wFull = (RV.widthMinKm + Math.pow(importance, RV.widthPow) * (RV.widthKm - RV.widthMinKm)) * KM;
    const cum = new Float32Array(n); // km downstream
    for (let k = 1; k < n; k++) cum[k] = cum[k - 1] + pts[k].distanceTo(pts[k - 1]) / KM;
    const total = cum[n - 1];
    for (let k = 0; k < n; k++) {
      tan.subVectors(pts[Math.min(n - 1, k + 1)], pts[Math.max(0, k - 1)]);
      nrm.copy(pts[k]).normalize();
      lat.crossVectors(nrm, tan);
      const L = lat.length();
      if (L > 1e-12) lat.multiplyScalar(1 / L);
      else lat.set(0, 0, 0);
      // Taper toward source and mouth so segments don't end in blunt bars —
      // low floor = rivers arrive at the sea as a fine point, not a stub.
      const taper = Math.min(1, 0.12 + Math.min(cum[k], total - cum[k]) / RV.taperKm);
      const hw = wFull * 0.5 * taper;
      for (let s = 0; s < 2; s++) {
        const sign = s === 0 ? -1 : 1;
        const o3 = (v + s) * 3;
        pos[o3] = pts[k].x; pos[o3 + 1] = pts[k].y; pos[o3 + 2] = pts[k].z;
        off[o3] = lat.x * hw * sign; off[o3 + 1] = lat.y * hw * sign; off[o3 + 2] = lat.z * hw * sign;
        across[v + s] = sign;
        along[v + s] = cum[k];
        imp[v + s] = importance;
      }
      if (k > 0) {
        const q = v - 2;
        idx[ii++] = q; idx[ii++] = q + 1; idx[ii++] = v;
        idx[ii++] = v; idx[ii++] = q + 1; idx[ii++] = v + 1;
      }
      v += 2;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aOff', new THREE.BufferAttribute(off, 3));
  g.setAttribute('aAcross', new THREE.BufferAttribute(across, 1));
  g.setAttribute('aAlong', new THREE.BufferAttribute(along, 1));
  g.setAttribute('aImp', new THREE.BufferAttribute(imp, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), GLOBE_R * 1.1);
  return g;
}

function internalBorderLayer(positions3: Float32Array, colors: Float32Array) {
  const hasCol = colors.length === (positions3.length / 3) * 3;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions3, 3));
  if (hasCol) g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), GLOBE_R * 1.1);
  const mat = new THREE.LineBasicMaterial({
    color: hasCol ? new THREE.Color(0xffffff) : new THREE.Color('#7c8997'),
    vertexColors: hasCol,
    transparent: true,
    opacity: 0,
    depthTest: true,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(g, mat);
  lines.frustumCulled = false;
  lines.renderOrder = 4;
  return lines;
}

