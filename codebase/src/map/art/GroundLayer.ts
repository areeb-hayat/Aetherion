/**
 * The painted ground: a continuous splat of seamless painted swatches, lit by the elevation map.
 *
 * One draw, the province fill's own geometry (so coasts are the vector coasts). What is under each
 * point comes from baked weight maps (build-ground.mjs); the shader blends the swatches with
 * organic edges, adds hillshade from the elevation map (north-west light), valley darkening, a faint
 * darkening along borders, and the owner's colour near nation borders. Zoomed out, the whole layer
 * fades so the political fill beneath takes over.
 */
import * as THREE from 'three';
import { GROUND, GROUND_MATERIALS } from '@/config/mapArt';

const PI = Math.PI.toFixed(8);

const vert = /* glsl */ `
  attribute float aId;
  uniform float uR;
  varying vec3 vN;
  varying float vId;
  void main() {
    vN = normalize(position);
    vId = aId;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vN * uR, 1.0);
  }
`;

const frag = /* glsl */ `
  precision highp float;
  precision highp sampler2DArray;
  uniform sampler2DArray uSw;
  uniform sampler2D uWA, uWB, uWC, uEdge, uDem, uWaste, uPalette;
  uniform float uPaletteW;
  uniform vec2 uElevTexel;
  uniform float uCalm, uTones, uMark, uStyle, uPaperAmt;
  uniform vec3 uPaper;
  uniform float uPeriod, uReveal, uLevel, uChroma, uWasteLevel, uWasteChroma, uShade, uAo, uTintBase, uTintEdge, uBorderDark, uWash;
  uniform vec3 uWasteTint, uHoverTint, uSelectTint;
  uniform float uHoverId, uSelId;
  varying vec3 vN;
  varying float vId;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  // Equal Earth forward projection: the map's own isotropic space, so swatches keep their size and shape
  vec2 eqearth(float lng, float lat) {
    float th = asin(0.8660254 * sin(lat)), t2 = th * th, t6 = t2 * t2 * t2;
    float x = 2.0 * 1.7320508 * lng * cos(th) / (3.0 * (9.0 * 0.003796 * t6 * t2 + 7.0 * 0.000893 * t6 + 3.0 * -0.081106 * t2 + 1.340264));
    float y = th * (1.340264 - 0.081106 * t2 + t6 * (0.000893 + 0.003796 * t2));
    return vec2(x, y);
  }
  vec3 mat(float layer, vec2 uv, vec2 gx, vec2 gy) { return textureGrad(uSw, vec3(uv, layer), gx, gy).rgb; }
  float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  float height(vec2 uv) { vec4 t = texture2D(uDem, uv); return t.r + t.g / 255.0; }

  void main() {
    float lng = atan(vN.x, vN.z), lat = asin(clamp(vN.y, -1.0, 1.0));
    vec2 uv = vec2(lng / (2.0 * ${PI}) + 0.5, 0.5 - lat / ${PI});
    // two charts, so the antimeridian seam of one is never where the other is read
    vec2 sA = eqearth(lng, lat) / uPeriod;
    float lng2 = lng > 0.0 ? lng - ${PI} : lng + ${PI};
    vec2 sB = eqearth(lng2, lat) / uPeriod + vec2(37.3, 11.1);
    vec2 gAx = dFdx(sA), gAy = dFdy(sA), gBx = dFdx(sB), gBy = dFdy(sB);
    // organic warp, so the repeat never lines up
    vec2 wp = vec2(vnoise(sA * 0.8), vnoise(sA * 0.8 + 17.0)) - 0.5;
    sA += wp * 0.22; sB += wp * 0.22;
    float useB = smoothstep(80.0, 120.0, abs(lng) * 57.29578);
    mat2 rotR = mat2(0.5, -0.866, 0.866, 0.5) * 0.83;
    vec2 sR = rotR * sA + vec2(7.1, 3.3), gRx = rotR * gAx, gRy = rotR * gAy;
    float blendN = smoothstep(0.38, 0.62, vnoise(sA * 0.9 + 3.7));
    mat2 rotQ = mat2(-0.22, -0.975, 0.975, -0.22) * 1.17;
    vec2 sQ = rotQ * sA + vec2(2.9, 8.7), gQx = rotQ * gAx, gQy = rotQ * gAy;
    float blendQ = smoothstep(0.4, 0.6, vnoise(sA * 0.63 + 41.0));

    vec4 a = texture2D(uWA, uv), b = texture2D(uWB, uv), c = texture2D(uWC, uv);
    float w[12];
    w[0] = a.x; w[1] = a.y; w[2] = a.z; w[3] = a.w; w[4] = b.x; w[5] = b.y; w[6] = b.z; w[7] = b.w; w[8] = c.x; w[9] = c.y; w[10] = c.z; w[11] = c.w;

    // light and relief from the elevation map
    vec2 d = uElevTexel * 4.0;
    float ex = height(uv + vec2(d.x, 0.0)) - height(uv - vec2(d.x, 0.0));
    float ey = height(uv - vec2(0.0, d.y)) - height(uv + vec2(0.0, d.y));
    float e0 = height(uv);
    ex -= clamp(ex, -0.007, 0.007); ey -= clamp(ey, -0.007, 0.007); // flat land stays flat: no stair-steps from the 8-bit source
    float slope = length(vec2(ex, ey));
    vec3 nrm = normalize(vec3(-ex * 9.0, -ey * 9.0, 1.0));
    vec3 L = normalize(vec3(-0.55, 0.62, 0.56));
    float shade = dot(nrm, L) / L.z;
    float eb = 0.25 * (height(uv + vec2(d.x * 3.0, 0.0)) + height(uv - vec2(d.x * 3.0, 0.0)) + height(uv + vec2(0.0, d.y * 3.0)) + height(uv - vec2(0.0, d.y * 3.0)));
    float ao = clamp((eb - e0 - 0.004) * 6.0, 0.0, 1.0);
    // steep ground shows bare rock
    float rock = smoothstep(0.012, 0.045, slope) * 0.55 * (1.0 - w[3] - w[9] - w[7] - w[0] * 0.3);
    w[6] += max(rock, 0.0);

    // patchy edges: each material's weight is broken up by its own slow noise
    float tot = 0.0;
    for (int i = 0; i < 12; i++) {
      if (w[i] > 0.01) { w[i] *= 0.92 + 0.16 * vnoise(sA * 4.0 + float(i) * 13.7); tot += w[i]; }
    }
    vec3 col;
    if (uStyle > 0.5) {
      // Calm Brutal: flat colour. The two strongest materials meet along a crisp, organic edge;
      // each is a few flat tones (the swatch's own light and dark, stepped), never a smear.
      int top = 0, sec = 1; float topw = -1.0, secw = -1.0;
      for (int i = 0; i < 12; i++) {
        if (w[i] > topw) { secw = topw; sec = top; topw = w[i]; top = i; }
        else if (w[i] > secw) { secw = w[i]; sec = i; }
      }
      float diff = topw - secw;
      float fw = max(fwidth(diff), 0.0006);
      float tEdge = smoothstep(-fw, fw, diff);                       // ~1px crisp boundary
      float line = 1.0 - smoothstep(0.0, fw * 1.6, diff);            // hairline where terrains meet
      vec3 colT, colS;
      {
        vec3 avgT = textureLod(uSw, vec3(sA, float(top)), 9.0).rgb, avgS = textureLod(uSw, vec3(sA, float(sec)), 9.0).rgb;
        vec3 sT = mat(float(top), sA, gAx, gAy), sS = mat(float(sec), sA, gAx, gAy);
        if (useB > 0.001) { sT = mix(sT, mat(float(top), sB, gBx, gBy), useB); sS = mix(sS, mat(float(sec), sB, gBx, gBy), useB); }
        float qT = clamp(floor((lum(sT) - lum(avgT)) / 0.06 + 0.5), -1.0, 1.0), qS = clamp(floor((lum(sS) - lum(avgS)) / 0.06 + 0.5), -1.0, 1.0);
        float tn = (top == 3 || sec == 3) ? uTones * 0.3 : uTones;
        colT = avgT * (1.0 + qT * tn); colS = avgS * (1.0 + qS * tn);
      }
      col = mix(colS, colT, tEdge);
      col *= 1.0 - 0.07 * line;
      // a faint crisp mark per family, in world space so it is sharp at every zoom and fades before it could shimmer
      {
        float fade = 1.0 - smoothstep(0.05, 0.16, fwidth(sA.x) * 16.0);
        vec2 g = sA * 16.0, f = fract(g);
        float mk = 0.0;
        if (top == 5 || top == 6 || top == 7) mk = smoothstep(0.42, 0.5, abs(fract((g.x + g.y) * 0.5) - 0.5)) * 0.0 + step(0.5, fract((g.x + g.y) * 0.5)) * 0.0 + (1.0 - smoothstep(0.0, 0.09, abs(fract((g.x + g.y) * 0.5) - 0.5)));  // hatch
        else if (top == 3 || top == 2) mk = 1.0 - smoothstep(0.1, 0.16, length(f - 0.5));                                                                          // dots
        else if (top == 4 || top == 10) mk = (1.0 - smoothstep(0.03, 0.07, abs(f.x - 0.5))) * step(f.y, 0.38);                                                        // ticks
        col *= 1.0 - uMark * mk * fade;
      }
      // snow is a flat cool tone
      col = mix(col, vec3(lum(col)) * vec3(0.9, 0.96, 1.04) * 0.9, smoothstep(0.0, 0.7, w[7]) * 0.7);

    } else {
      // PAINTED (default): the pack's own painted ground at native detail, tiled at world scale, blended along the terrain ladder.
      col = vec3(0.0); float sum = 0.0;
      for (int i = 0; i < 12; i++) {
        if (w[i] <= 0.01) continue;
        vec3 sa = mat(float(i), sA, gAx, gAy);
        // anti-tiling: a second copy, turned and offset, takes over wherever a slow noise says so, so no row of the same mark ever lines up
        if (w[i] / tot > 0.15) { sa = mix(sa, mat(float(i), sR, gRx, gRy), blendN); sa = mix(sa, mat(float(i), sQ, gQx, gQy), blendQ * 0.7); }
        if (useB > 0.001) sa = mix(sa, mat(float(i), sB, gBx, gBy), useB);
        float s = max(0.0, w[i] / tot + (lum(sa) - 0.42) * 0.5 * min(1.0, w[i] / tot * 3.0));
        col += sa * s; sum += s;
      }
      col /= max(sum, 0.0001);
      col *= 0.93 + 0.14 * vnoise(sA * 0.33 + 11.0) + 0.05 * vnoise(sA * 0.11);
      int top = 0; float topw = 0.0;
      for (int i = 0; i < 12; i++) if (w[i] > topw) { topw = w[i]; top = i; }
      vec2 rb = mat2(0.82, -0.57, 0.57, 0.82) * sA * 0.47 + 3.1;
      vec3 det = mat(float(top), rb, gAx * 0.47, gAy * 0.47);
      col *= 1.0 + (lum(det) - lum(col)) * 0.12;
      col = mix(col, vec3(lum(col)) * vec3(0.9, 0.96, 1.04) * 0.85, smoothstep(0.0, 0.7, w[7]) * 0.6);
      // dune swatches repeat as scales: sand keeps its colour and only a little of its strokes
      col = mix(col, textureLod(uSw, vec3(sA, 3.0), 9.0).rgb * (0.9 + 0.5 * (lum(col) - 0.4)), 0.7 * smoothstep(0.1, 0.6, w[3]));
      // rock and snow carry one strong mark in the pack's art: on the plateau keep their colour and ridges, lose the repeating strokes
      col = mix(col, (textureLod(uSw, vec3(sA, 6.0), 9.0).rgb * w[6] + textureLod(uSw, vec3(sA, 7.0), 9.0).rgb * w[7]) / max(w[6] + w[7], 0.001) * (0.92 + 0.6 * (lum(col) - 0.45)), 0.6 * smoothstep(0.15, 0.6, w[6] + w[7]));
    }

    // wasteland: ash replaces the ground
    float waste = texelFetch(uWaste, ivec2(int(vId + 0.5) % 4096, int(vId + 0.5) / 4096), 0).r;
    if (waste > 0.004) {
      vec3 ash = mat(12.0, sA, gAx, gAy);
      col = mix(col, mix(vec3(lum(ash)), ash, uWasteChroma) * uWasteLevel / max(uLevel, 0.001) * uWasteTint, waste);
    }

    // slow variation that no swatch carries: broad light and dark patches of the land itself
    // lighting
    // hillshade in flat steps (light / mid / shadow), aligned with the north-west light
    float sh = clamp(1.0 + (shade - 1.0) * uShade, 0.5, 1.45);
    if (uStyle > 0.5) sh = mix(sh, floor(sh * 5.0 + 0.5) / 5.0, 0.85); // flat steps only in the terrain-colours map mode
    col *= sh;
    col *= 1.0 - uAo * floor(ao * 3.0 + 0.5) / 3.0 * 0.4;
    col = mix(vec3(lum(col)), col, uChroma) * uLevel;
    // faded, not blurred: the sharp painting is blended toward the paper tone, so contrast and saturation drop and the game layer reads on top
    if (uStyle < 0.5) col = mix(col, uPaper * (0.8 + 0.35 * lum(col)), uPaperAmt);

    // who owns this ground: the palette colour of the province, strongest near nation borders; borders themselves darken the art a little
    vec4 edge = texture2D(uEdge, uv);
    int pw = int(uPaletteW), pid = int(vId + 0.5);
    vec3 pal = texelFetch(uPalette, ivec2(pid % pw, pid / pw), 0).rgb;
    vec3 tint = pal * (0.55 + 0.9 * lum(col));
    col = mix(col, tint, clamp(uTintBase + uTintEdge * edge.r * edge.r, 0.0, 0.95));
    col *= 1.0 - uBorderDark * edge.g * edge.g;
    // rivers are carved into the ground: a darker, wetter bed with soft banks, so water lies in the land, not on it
    col = mix(col, col * vec3(0.52, 0.62, 0.62), edge.b * edge.b * 0.75);

    float alpha = uReveal;
    if (abs(vId - uHoverId) < 0.5) { col = mix(col, uHoverTint, 0.12); alpha *= uWash; }
    if (abs(vId - uSelId) < 0.5) { col = mix(col, uSelectTint, 0.12); alpha *= uWash; }
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export interface GroundShared {
  uHoveredId: { value: number };
  uSelectedId: { value: number };
  uHoverTint: { value: THREE.Vector3 };
  uSelectTint: { value: THREE.Vector3 };
  uPalette: { value: THREE.Texture | null };
  uPaletteW: { value: number };
  uElev: { value: THREE.Texture | null };
}

export class GroundLayer {
  readonly mesh: THREE.Mesh;
  readonly uniforms: Record<string, THREE.IUniform>;
  ready = false;
  private dead = false;

  constructor(geo: THREE.BufferGeometry, shared: GroundShared, waste: THREE.Texture, radius: number, private onReady: () => void) {
    const tex = (url: string, linear = true) => new Promise<THREE.Texture>((res) => new THREE.TextureLoader().load(url, (t) => {
      t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = false;
      t.minFilter = linear ? THREE.LinearFilter : THREE.NearestFilter; t.magFilter = t.minFilter; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
      res(t);
    }));
    const empty = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    empty.needsUpdate = true;
    this.uniforms = {
      uSw: { value: null }, uWA: { value: empty }, uWB: { value: empty }, uWC: { value: empty }, uEdge: { value: empty },
      uDem: { value: null }, uElevTexel: { value: new THREE.Vector2(1 / GROUND.w, 1 / GROUND.h) },
      uWaste: { value: waste }, uPalette: shared.uPalette, uPaletteW: shared.uPaletteW,
      uStyle: { value: GROUND.style === 'classes' ? 1 : 0 }, uPaperAmt: { value: GROUND.paper }, uPaper: { value: new THREE.Vector3(0.92, 0.89, 0.82) }, uCalm: { value: GROUND.calm }, uTones: { value: GROUND.tones }, uMark: { value: GROUND.mark }, uPeriod: { value: GROUND.period }, uR: { value: radius }, uReveal: { value: 0 },
      uLevel: { value: 1 }, uChroma: { value: GROUND.chroma }, uWasteLevel: { value: 1 }, uWasteChroma: { value: 1 }, uWasteTint: { value: new THREE.Vector3(1, 1, 1) },
      uShade: { value: GROUND.shade }, uAo: { value: GROUND.ao },
      uTintBase: { value: 0.04 }, uTintEdge: { value: 0.3 }, uBorderDark: { value: 0.05 }, uWash: { value: 0.3 },
      uHoverId: shared.uHoveredId, uSelId: shared.uSelectedId, uHoverTint: shared.uHoverTint, uSelectTint: shared.uSelectTint,
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, uniforms: this.uniforms,
      transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.renderOrder = 0.2;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    void this.load(tex);
  }

  private async load(tex: (u: string, l?: boolean) => Promise<THREE.Texture>) {
    const base = '/assets/ground/';
    const [sheet, wa, wb, wc, edge, dem] = await Promise.all([tex(base + 'swatches.png'), tex(base + 'weights-a.png'), tex(base + 'weights-b.png'), tex(base + 'weights-c.png'), tex(base + 'edges.png'), tex(base + 'dem.png')]);
    if (this.dead) return;
    // the stacked sheet becomes one texture array (a layer per material), mipmapped so far-away ground averages out
    const SZ = GROUND.swatch, N = GROUND_MATERIALS.length;
    const cv = document.createElement('canvas');
    cv.width = SZ; cv.height = SZ * N;
    const g = cv.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(sheet.image as CanvasImageSource, 0, 0);
    const px = g.getImageData(0, 0, SZ, SZ * N).data;
    const arr = new THREE.DataArrayTexture(new Uint8Array(px.buffer.slice(0)), SZ, SZ, N);
    arr.format = THREE.RGBAFormat; arr.type = THREE.UnsignedByteType;
    arr.wrapS = arr.wrapT = THREE.RepeatWrapping;
    arr.minFilter = THREE.LinearMipmapLinearFilter; arr.magFilter = THREE.LinearFilter;
    arr.generateMipmaps = true; arr.anisotropy = 8; arr.colorSpace = THREE.NoColorSpace;
    arr.needsUpdate = true;
    this.uniforms.uSw.value = arr;
    this.uniforms.uWA.value = wa; this.uniforms.uWB.value = wb; this.uniforms.uWC.value = wc; this.uniforms.uEdge.value = edge; this.uniforms.uDem.value = dem;
    this.ready = true;
    this.mesh.visible = true;
    this.onReady();
  }

  sync() { /* the height map is baked with the ground, nothing arrives late */ }

  dispose() { this.dead = true; (this.mesh.material as THREE.Material).dispose(); }
}
