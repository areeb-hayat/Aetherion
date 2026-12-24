/** The one light and the one sheet of paper every shader of the living map uses. */
import * as THREE from 'three';
import { grain, GRAIN } from '@/lib/paperGrain';

export const LAMPS = 20;
export const COMMON = /* glsl */ `
precision highp float; precision highp sampler2DShadow;
uniform vec3 uSun, uSunCol, uUp, uHor, uBounce, uEye;
uniform float uTime, uRun, uMotion, uNight, uGrain, uRelief, uFacet, uCut, uShine, uSoft, uDetail, uWater, uSat;
uniform sampler2D tPaper, tSunZ; uniform sampler2DShadow tSun; uniform mat4 uSunVP; uniform vec4 uSunInfo;
uniform vec4 uLampP[${LAMPS}], uLampC[${LAMPS}]; uniform int uLamps;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
uniform sampler2D tNoise; // the four corners of every cell, thrown once: one look instead of four sums, and the shaders are ready four times sooner
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); vec4 q=texelFetch(tNoise,ivec2(i)&255,0); q.xy=mix(q.xz,q.yw,f.x); return mix(q.x,q.y,f.y); }
float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.7; a*=0.5; } return s/0.9375; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
/** The sheet: height, its slope, and the slow change of tone. It keeps about the same size on the screen at every zoom: two sizes fade into each other. px: ground units in one pixel. */
vec4 sheet(vec2 p, float px){ float k=log2(max(px,1e-5)*620.0), z=floor(k), f=smoothstep(0.25,0.75,k-z); vec4 a=texture(tPaper,p/exp2(z)), b=texture(tPaper,p/exp2(z+1.0)+0.37); return mix(a,b,f)*2.0-1.0; }
/** How much of the sun arrives: a soft edge that widens with the distance to what throws the shadow. */
float sunlight(vec3 P, vec3 N){
  vec3 q=(uSunVP*vec4(P+N*uSunInfo.w,1.0)).xyz*0.5+0.5; if(q.x<0.0||q.y<0.0||q.x>1.0||q.y>1.0||q.z>1.0) return 1.0;
  float j=ign(gl_FragCoord.xy)*6.2832, wide=uSunInfo.y*mix(0.5,1.0,uSoft), sum=0.0, n=0.0; // the search
  for(int i=0;i<8;i++){ float a=j+float(i)*2.39996, r=sqrt((float(i)+0.5)/8.0)*wide; float z=textureLod(tSunZ,q.xy+vec2(cos(a),sin(a))*r,0.0).r; if(z<q.z-0.0004){ sum+=z; n+=1.0; } }
  if(n<0.5) return 1.0; float gap=(q.z-sum/n)*uSunInfo.z, R=clamp(gap*uSunInfo.x*mix(0.012,0.075,uSoft),uSunInfo.x*0.012,uSunInfo.y)+1.0/4096.0, s=0.0;
  for(int i=0;i<14;i++){ float a=j+float(i)*2.39996, r=sqrt((float(i)+0.5)/14.0)*R; s+=textureLod(tSun,vec3(q.xy+vec2(cos(a),sin(a))*r,q.z-0.00025),0.0); }
  return s/14.0;
}
vec3 sky(vec3 d){ float h=max(d.y,0.0); vec3 c=mix(uHor*2.6,uUp*2.3,1.0-exp(-h*3.6)); return mix(c,uBounce*1.6,smoothstep(0.02,-0.2,d.y)); }
/** One light for all. rough 0 to 1, metal 0 to 1. */
vec3 lit(vec3 c, vec3 N, vec3 P, float rough, float metal, float sun){
  vec3 V=normalize(uEye-P), H=normalize(V+uSun); float nl=dot(N,uSun), paper=1.0-uDetail*0.5, d=clamp((nl+0.1*paper)/(1.0+0.1*paper),0.0,1.0);
  vec3 amb=mix(mix(uBounce,uHor,smoothstep(-1.0,0.1,N.y)),uUp,smoothstep(-0.1,1.0,N.y)), o=c*(1.0-metal*0.65*uShine)*(uSunCol*d*sun+amb);
  float shine=uShine*(1.0-rough); if(shine>0.01){ float a=max(rough*rough,0.02), a2=a*a, nh=max(dot(N,H),0.0), nv=max(dot(N,V),0.02), nll=max(nl,0.0), D=a2/(3.1416*pow(nh*nh*(a2-1.0)+1.0,2.0)), F0=mix(0.04,0.75,metal), F=F0+(1.0-F0)*pow(1.0-max(dot(V,H),0.0),5.0), Fv=F0+(1.0-F0)*pow(1.0-nv,5.0)*(1.0-rough); vec3 tint=mix(vec3(1.0),c*1.4,metal);
    o+=tint*uSunCol*min(D*F*0.25/max(nll+nv,0.1)*2.0,6.0)*nll*sun*uShine+tint*sky(reflect(-V,N))*Fv*shine; }
  for(int i=0;i<uLamps;i++){ vec3 l=uLampP[i].xyz-P; float r=length(l), q=clamp(1.0-r/uLampP[i].w,0.0,1.0); if(q>0.0) o+=c*uLampC[i].rgb*q*q*(0.35+0.65*max(dot(N,l/max(r,0.01)),0.0)); }
  return o;
}
`;

/** The game's own grain, made deeper: fibres and small creases with a height, so that light can lie across them. */
export function paperTexture(): THREE.DataTexture {
  const n = 1024, h = new Float32Array(n * n), g = grain(); let seed = 77; const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, at = (x: number, y: number) => ((y + n * 4) % n) * n + ((x + n * 4) % n);
  const soft = (cells: number) => { const v = Float32Array.from({ length: cells * cells }, r), out = (x: number, y: number) => { const a = (x / n) * cells, b = (y / n) * cells, i = Math.floor(a), j = Math.floor(b), s = (t: number) => t * t * (3 - 2 * t), u = s(a - i), w = s(b - j), q = (p: number, k: number) => v[((k + cells) % cells) * cells + ((p + cells) % cells)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - w) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * w; }; return out; };
  const a = soft(6), b = soft(23), c = soft(90), d = soft(250);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = (b(x, y) - 0.5) * 0.5 + (c(x, y) - 0.5) * 0.55 + (d(x, y) - 0.5) * 0.5 + g[(y % GRAIN) * GRAIN + (x % GRAIN)] * 0.2;
  for (let k = 0; k < 2600; k++) { let x = r() * n, y = r() * n, t = r() * Math.PI * 2; const turn = (r() - 0.5) * 0.09, long = 14 + r() * 46, up = (r() < 0.62 ? 1 : -1) * (0.3 + r() * 0.5); for (let s = 0; s < long; s++) { const f = Math.sin((s / long) * Math.PI) * up, o = at(Math.floor(x), Math.floor(y)); h[o] += f * 0.7; h[at(Math.floor(x + 1), Math.floor(y))] += f * 0.35; x += Math.cos(t); y += Math.sin(t); t += turn; } }
  const px = new Uint8Array(n * n * 4), put = (v: number) => Math.max(0, Math.min(255, 128 + v * 127));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = y * n + x; px[o * 4] = put(h[o] * 0.7); px[o * 4 + 1] = put((h[at(x + 1, y)] - h[at(x - 1, y)]) * 0.9); px[o * 4 + 2] = put((h[at(x, y + 1)] - h[at(x, y - 1)]) * 0.9); px[o * 4 + 3] = put((a(x, y) - 0.5) * 1.1 + (b(x, y) - 0.5) * 0.5); }
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

/** Chance for noise(): in each dot the values at the four corners of its cell. */
function noiseTexture(): THREE.DataTexture {
  const n = 256, px = new Uint8Array(n * n * 4), v = new Uint8Array(n * n); let seed = 4711; for (let i = 0; i < v.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; v[i] = seed >>> 24; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 4; k++) px[(y * n + x) * 4 + k] = v[((y + (k >> 1)) % n) * n + ((x + (k & 1)) % n)];
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat); t.needsUpdate = true; return t;
}

/** What every shader shares: set once a frame. */
export function sharedUniforms() {
  const v3 = () => ({ value: new THREE.Vector3() }), c = () => ({ value: new THREE.Color() }), f = (value = 0) => ({ value });
  return { uSun: v3(), uSunCol: c(), uUp: c(), uHor: c(), uBounce: c(), uEye: v3(), uTime: f(), /** Time that never starts again: for water. */ uRun: f(), uMotion: f(1), uNight: f(), uGrain: f(), uRelief: f(), uFacet: f(), uCut: f(), uShine: f(), uSoft: f(), uDetail: f(), uWater: f(), uSat: f(1), tPaper: { value: paperTexture() as THREE.Texture }, tNoise: { value: noiseTexture() as THREE.Texture }, tSunZ: { value: null as THREE.Texture | null }, tSun: { value: null as THREE.Texture | null }, uSunVP: { value: new THREE.Matrix4() }, uSunInfo: { value: new THREE.Vector4() },
    uLampP: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, uLampC: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, uLamps: f() };
}
export type Shared = ReturnType<typeof sharedUniforms>;
