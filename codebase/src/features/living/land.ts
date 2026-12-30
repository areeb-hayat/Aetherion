/**
 * The ground of the living map: the game's real zones as cut sheets of paper, stacked as high as the land stands; the river between them,
 * exactly along their borders; and what lies in the ground (oil, wheat, coal, iron, cotton), painted by the shader, never an icon.
 */
import * as THREE from 'three';
import { SNOW } from '@/config/seasons';
import { COMMON, type Shared } from './glsl';
import { GROUND, lin, HOLDS, KINDS, PALETTE, STEP, WATER_Y, SIDES, type Hold, type Side } from './look';
import patch from './patch.json';

export type XZ = [number, number];
export interface RawZone { id: number; p: number; t: string; s: number; n?: string; g: string[]; c: number[]; r: number; ring: number[]; k: number[] }
export interface Patch { zones: RawZone[]; rivers: { w: number; line: number[]; l: number[]; r: number[] }[]; net: { pts: number[][]; ways: number[][] } }
export interface Zone { id: number; p: number; t: string; step: number; y: number; c: XZ; r: number; ring: XZ[]; name?: string; tags: string[]; kinds: number[] }
const CELL = 12, grid = new Map<string, Zone[]>();
export let ZONES: Zone[] = [], RIVERS: { w: number; line: XZ[]; l: number[]; r: number[] }[] = [], NET: { pts: number[][]; ways: number[][] } = { pts: [], ways: [] }, HIGH: number = STEP;
/** The piece of land everything below speaks of, and how high one of its steps is. */
export function useGround(q: Patch, high: number) {
  NET = q.net; RIVERS = q.rivers.map((r) => ({ w: r.w, line: Array.from({ length: r.line.length / 2 }, (_, i): XZ => [r.line[i * 2], r.line[i * 2 + 1]]), l: r.l, r: r.r }));
  useZones(q.zones.map((z) => ({ id: z.id, p: z.p, t: z.t, step: z.s, y: z.s * high, c: [z.c[0], z.c[1]], r: z.r, ring: Array.from({ length: z.ring.length / 2 }, (_, i): XZ => [z.ring[i * 2], z.ring[i * 2 + 1]]), name: z.n, tags: z.g, kinds: z.k })), high);
}
/** Zones that are ready as they are: a piece of the world's map. */
export function useZones(l: Zone[], high: number) {
  ZONES = l; HIGH = high; grid.clear();
  for (const z of ZONES) { const xs = z.ring.map((p) => p[0]), ys = z.ring.map((p) => p[1]); for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++) for (let j = Math.floor(Math.min(...ys) / CELL); j <= Math.floor(Math.max(...ys) / CELL); j++) { const k = `${i},${j}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(z); } }
}
useGround(patch, STEP);
export const zone = (id: number) => { const z = ZONES.filter((a) => a.id === id).sort((a, b) => b.ring.length - a.ring.length)[0]; if (!z) throw new Error(`no zone ${id}`); return z; };
export const inRing = (ring: XZ[], x: number, z: number) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [d, e] = ring[j]; if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c; } return c; };
export const zoneAt = (x: number, z: number) => grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.find((q) => inRing(q.ring, x, z));
/** Height of the ground; over the river, the water. */
export const groundY = (x: number, z: number) => zoneAt(x, z)?.y ?? WATER_Y;
/** How far a point lies inside an edge (negative: outside). */
export const insetOf = (ring: XZ[], x: number, z: number) => { let m = 1e9; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / l)); m = Math.min(m, Math.hypot(x - a[0] - t * (b[0] - a[0]), z - a[1] - t * (b[1] - a[1]))); }); return inRing(ring, x, z) ? m : -m; };
export const inset = (q: Zone, x: number, z: number) => insetOf(q.ring, x, z);

/** A level cut into a zone or set on it: the terraces of a mine and of a rice field. `from`: the height its side starts at. */
export interface Sheet { zone: Zone; ring: XZ[]; hole?: XZ[]; y: number; from: number; hold: Hold; tone?: string }
/** A ring drawn in towards a point, with every corner a little its own: a cut made by people, not a circle. */
export const drawIn = (ring: XZ[], c: XZ, k: number, seed: number): XZ[] => ring.map(([x, z], i) => { const j = k * (0.95 + 0.1 * Math.abs(Math.sin(seed * 91 + i * 7.3))); return [c[0] + (x - c[0]) * j, c[1] + (z - c[1]) * j]; });
/** An open mine: levels going down, each smaller. The zone's own sheet gets a hole where it begins. */
export function pit(z: Zone, hold: Hold, o: { c?: XZ; size?: number; levels?: number; deep?: number; bottom?: Hold } = {}): Sheet[] {
  const c = o.c ?? z.c, n = o.levels ?? 4, h = o.deep ?? 0.62, ring0 = drawIn(z.ring, c, o.size ?? 0.62, z.id), out: Sheet[] = []; let ring = ring0;
  for (let k = 1; k <= n; k++) { const next = drawIn(ring, [c[0] + 0.25 * k, c[1] - 0.2 * k], 1 - 0.23, z.id + k); out.push({ zone: z, ring, hole: k < n ? next : undefined, y: z.y - k * h, from: z.y - (k - 1) * h, hold: k === n && o.bottom ? o.bottom : hold }); ring = next; } return out;
}
/** Terraces: levels going up, each smaller. */
export function terraces(z: Zone, hold: Hold, o: { c?: XZ; levels?: number; high?: number; first?: number; by?: number } = {}): Sheet[] { const c = o.c ?? [z.c[0] + 0.6, z.c[1] - 0.8] as XZ, h = o.high ?? 0.5, out: Sheet[] = []; let ring = drawIn(z.ring, c, o.first ?? 0.86, z.id); for (let k = 1; k <= (o.levels ?? 3); k++) { out.push({ zone: z, ring, y: z.y + k * h, from: z.y + (k - 1) * h, hold }); ring = drawIn(ring, [c[0] + 0.2 * k, c[1] - 0.3 * k], 1 - (o.by ?? 0.25), z.id + k); } return out; }

const OUT = /* glsl */ `layout(location=0) out vec4 oCol; layout(location=1) out vec4 oNor;`;
/** The kinds of ground, one function each: colour, slope, how rough. All in ground units, so they are as sharp from near as from far. What nature made is a stain with no straight line; what people made is cut to the shape of the zone. A, B, C: the colours of what lies there. */
const RES = /* glsl */ `
struct G { vec3 c; vec2 s; float rough; float metal; float on; };
vec2 cellF(vec2 p, out vec2 id, out float edge){ vec2 i=floor(p), f=fract(p), best=vec2(0); float d=9.0, d2=9.0; for(int a=-1;a<2;a++)for(int b=-1;b<2;b++){ vec2 g=vec2(a,b), o=g+hash2(i+g)*0.8+0.1-f; float q=dot(o,o); if(q<d){ d2=d; d=q; best=o; id=i+g; } else d2=min(d2,q); } edge=sqrt(d2)-sqrt(d); return best; }
mat2 turn(float a){ return mat2(cos(a),-sin(a),sin(a),cos(a)); }
/** Hand-cut plots: which one (id), where in it (f, from the middle), and whether its rows run the other way. */
void plots(vec2 p, vec2 size, float seed, out vec2 id, out vec2 f, out float r){ p.x+=floor(p.y/size.y)*size.x*0.315; id=floor(p/size); f=(fract(p/size)-0.5)*size; r=hash(id+seed); }
float oilH(vec2 p, float mask){ return fbm(p*0.27)*0.72+noise(p*0.9+4.0)*0.2+mask*0.42; }
G oil(vec2 p, vec3 base, float mask, float seed, float px, float worked){ G g; vec2 q=p+seed*31.0; float h=oilH(q,mask)-worked*0.13, e=0.05, hx=oilH(q+vec2(e,0),mask)-worked*0.13-h, hy=oilH(q+vec2(0,e),mask)-worked*0.13-h;
  float w=fwidth(h)+0.004, pool=smoothstep(0.80-w,0.80+w,h), soak=smoothstep(0.56,0.70,h), tide=smoothstep(0.045,0.0,abs(h-0.665))*(1.0-pool), rim=smoothstep(0.06,0.0,h-0.80)*pool;
  g.c=base; vec3 stain=base*vec3(0.42,0.34,0.27); g.c=mix(g.c,stain*(0.85+0.3*noise(q*1.7)),soak*0.9); g.c=mix(g.c,base*vec3(0.30,0.22,0.16),tide*0.75);
  float film=noise(q*0.55); vec3 sheen=0.5+0.5*cos(6.2832*(film*1.8+vec3(0.0,0.33,0.67))); vec3 black=vec3(0.0082,0.0062,0.0052)+(0.35+0.65*sheen)*vec3(0.024,0.021,0.014)*smoothstep(0.13,0.0,h-0.80)*uDetail;
  g.c=mix(g.c,black,pool); g.s=-vec2(hx,hy)/e*rim*1.2; g.rough=mix(mix(0.95,0.6,soak),mix(0.34,0.08,uDetail),pool); g.metal=0.0; g.on=max(pool,soak); return g; }
/** Standing crops in plots. */
G crop(vec2 p, vec3 base, float on, float seed, float px, vec3 A, vec3 B, vec3 C){ G g; float a=seed*3.1; vec2 q=turn(a)*p, id, f; float r; q.x+=0.0; plots(q,vec2(5.4,3.3),seed,id,f,r); float edge=min(2.7-abs(f.x),1.65-abs(f.y));
  float field=smoothstep(0.10,0.20,edge), tn=step(0.5,fract(r*7.0)); float along=mix(f.y,f.x,tn), row=sin(along*13.0), fine=1.0-smoothstep(0.05,0.22,px);
  vec3 ripe=mix(A,B,fract(r*3.7)); if(r<0.16) ripe=vec3(0.30,0.21,0.125); else if(r>0.86) ripe=C; ripe*=0.95+0.16*row*fine+0.14*(noise(p*0.5)-0.5);
  g.c=mix(base,mix(vec3(0.40,0.27,0.14),ripe,field),on); g.on=on; vec2 dir=tn>0.5?vec2(cos(a),-sin(a)):vec2(sin(a),cos(a)); g.s=dir*cos(along*13.0)*0.35*fine*field*on; g.rough=0.95; g.metal=0.0; return g; }
/** Rows of bushes or small trees with bare earth between, in long beds. */
G rows(vec2 p, vec3 base, float on, float seed, float px, vec3 A, vec3 B, vec3 C){ G g; float a=seed*2.3+0.4; vec2 q=turn(a)*p; float fine=1.0-smoothstep(0.05,0.22,px), row=abs(fract(q.x/0.9)-0.5)*2.0, lane=smoothstep(0.0,0.06,abs(fract(q.y/6.5)-0.5)-0.045); vec3 leaf=mix(A,B,noise(q*1.6)), c=mix(leaf,C,smoothstep(0.50,0.72,row)*mix(0.45,1.0,fine)); c=mix(C*1.08,c,lane); g.on=on; g.c=mix(base,c,on); g.s=vec2(cos(a),-sin(a))*sin(q.x/0.9*6.2832)*0.45*fine*on; g.rough=0.95; g.metal=0.0; return g; }
/** The same plants wild: patches with no order. */
G wild(vec2 p, vec3 base, float mask, float seed, float px, vec3 A, vec3 B, vec3 C){ G g; float h=fbm(p*0.24+seed*13.0)*0.8+mask*0.5, on=smoothstep(0.60,0.68,h+0.10*(noise(p*2.1)-0.5)), deep=smoothstep(0.78,0.86,h); vec3 c=mix(A,B,noise(p*0.8+3.0)); c=mix(c,C,deep*0.75); c*=0.86+0.3*noise(p*vec2(3.1,2.3)); g.on=on; g.c=mix(base,c,on*0.82); g.s=(vec2(noise(p*2.2),noise(p*2.2+9.0))-0.5)*0.7*on; g.rough=0.95; g.metal=0.0; return g; }
/** Ore as nature shows it: broken rock in veins, and the ground stained round it. */
G ore(vec2 p, vec3 base, float mask, float seed, float px, vec3 A, vec3 B, vec3 C){ G g; vec2 id,id2; float e,e2; vec2 q=turn(seed*6.0)*p*vec2(0.62,1.25)+seed*17.0; cellF(q,id,e); cellF(q*2.7+5.0,id2,e2); float seam=fbm(p*0.2+seed*9.0)*0.8+mask*0.62, on=smoothstep(0.80,0.82,seam+hash(id)*0.16-0.04), fine=1.0-smoothstep(0.06,0.25,px);
  vec2 tilt=(hash2(id)-0.5)*1.5+(hash2(id2)-0.5)*0.8*fine; vec3 k=mix(A,B,step(0.58,hash(id2+3.0)))*(0.7+0.7*hash(id+3.0)); k=mix(k,A*0.25,smoothstep(0.07,0.0,e)*fine); float dust=smoothstep(0.50,0.76,seam+0.1*(noise(p*1.4)-0.5)); g.c=mix(base,mix(base,C,0.72),dust*0.85); g.c=mix(g.c,k,on); g.s=tilt*on; g.rough=mix(0.95,0.5,on); g.metal=0.1*on; g.on=max(on,dust); return g; }
/** Ground a mine has worn bare: dust of the ore, and the ways of the lorries. */
G worn(vec2 p, vec3 base, float on, float d, float seed, float px, vec3 A, vec3 B, vec3 C){ G g; g.c=mix(base,mix(C,base,0.25)*(0.86+0.24*noise(p*0.8+seed)),on); float way=smoothstep(0.30,0.24,abs(d-1.45)), rut=smoothstep(0.05,0.02,abs(abs(d-1.45)-0.13)); g.c=mix(g.c,mix(C,vec3(0.30,0.25,0.19),0.45),way*0.8); g.c*=1.0-rut*0.28; g.s=vec2(0); g.rough=0.95; g.metal=0.0; g.on=on; return g; }
/** A level of an open mine: the bands of the rock, and what was cut last. */
G strata(vec2 p, vec3 base, float d, float seed, float px, float lev, vec3 A, vec3 B, vec3 C){ G g; vec2 id; float e, fine=1.0-smoothstep(0.05,0.22,px); cellF(p*1.15+seed*31.0,id,e); float k=hash(id+lev); vec3 c=mix(mix(A,B,step(0.62,k)),C,0.25*step(k,0.3)); c*=0.80+0.42*hash(id+7.0); float rut=smoothstep(0.045,0.015,abs(abs(d-0.55)-0.12)); g.c=mix(c,C*0.82,smoothstep(0.42,0.30,abs(d-0.55))*0.55); g.c*=1.0-rut*0.3; g.s=(hash2(id)-0.5)*0.9*(1.0-smoothstep(0.42,0.30,abs(d-0.55)))*(0.4+0.6*fine); g.rough=0.8; g.metal=0.08; g.on=1.0; return g; }
/** A flooded field: a sheet of still water with rows of shoots, inside a low bank. */
G paddy(vec2 p, vec3 base, float d, float seed, float px, vec3 A, vec3 B, vec3 C){ G g; float a=seed*3.1; vec2 q=turn(a)*p, id, f; float r; plots(q,vec2(4.6,3.0),seed,id,f,r); float edge=min(min(2.3-abs(f.x),1.5-abs(f.y)),d-0.12), w=px*0.7+0.01, wet=smoothstep(0.13-w,0.13+w,edge), fine=1.0-smoothstep(0.03,0.12,px); vec2 s=abs(fract(q/vec2(0.30,0.22))-0.5); float tuft=(1.0-smoothstep(0.17,0.25,length(s)))*fine+0.42*(1.0-fine), grown=step(0.38,r); vec3 water=mix(vec3(0.16,0.30,0.31),vec3(0.28,0.46,0.46),noise(p*0.3)); vec3 c=mix(water,mix(A,B,r)*vec3(0.92,1.22,0.72),tuft*mix(0.45,1.0,grown)+0.30*grown); g.c=mix(C,c,wet); g.rough=mix(0.95,0.16,wet*(1.0-tuft*0.8)); g.metal=0.0; g.s=vec2(0); g.on=1.0; return g; }
/** Basins side by side, each drier and paler than the last, between dykes of salt. */
G ponds(vec2 p, vec3 base, float on, float seed, float px, vec3 A, vec3 B, vec3 C){ G g; vec2 q=turn(seed*3.1)*p, id, f; float r; plots(q,vec2(3.7,2.5),seed,id,f,r); float edge=min(1.85-abs(f.x),1.25-abs(f.y)), w=px*0.7+0.01, in2=smoothstep(0.20-w,0.20+w,edge), rim=smoothstep(0.5,0.2,edge)*in2; vec3 c=r<0.5?mix(A,B,r*2.0):mix(B,C,r*2.0-1.0); c*=0.9+0.2*noise(p*0.6); c=mix(c,vec3(0.80,0.78,0.71),rim*0.35); g.c=mix(base,mix(vec3(0.74,0.71,0.63),c,in2),on); g.rough=mix(0.95,0.14,in2*on); g.metal=0.0; g.s=vec2(0); g.on=on; return g; }
/** Split ground that breathes gas. */
G vents(vec2 p, vec3 base, float mask, float seed, float px, vec3 A, vec3 B, vec3 C){ G g; vec2 id; float e; cellF(p*0.75+seed*9.0,id,e); float on=smoothstep(0.42,0.62,mask+0.4*(fbm(p*0.3+seed)-0.5)), hot=smoothstep(0.72,0.98,mask+0.45*(fbm(p*0.45+seed*3.0)-0.5)), crack=smoothstep(0.075+px*0.5,0.02,e); g.c=mix(base,mix(A,B,hash(id+2.0)),on*0.85); g.c=mix(g.c,C,smoothstep(0.20,0.05,e)*on*0.7); g.c=mix(g.c,vec3(0.05,0.045,0.04),max(crack*on,hot*0.82)); g.s=(hash2(id)-0.5)*0.4*on; g.rough=0.95; g.metal=0.0; g.on=on; return g; }
/** Heavy sand, blown into ripples. */
G sands(vec2 p, vec3 base, float mask, float seed, float px, float worked, float d, vec3 A, vec3 B, vec3 C){ G g; float h=fbm(p*0.2+seed*7.0)*0.7+mask*0.5, on=worked>0.5?smoothstep(0.85,0.95,d):smoothstep(0.55,0.66,h); vec2 q=turn(0.5)*p; float y=q.y*3.6+fbm(q*vec2(0.5,1.0))*5.0, rip=sin(y); float fine=1.0-smoothstep(0.08,0.3,px); vec3 c=mix(A,B,smoothstep(-0.2,0.9,rip)*0.7*fine+0.2); c=mix(c,C,smoothstep(0.74,0.82,h)*0.6*(1.0-worked)); if(worked>0.5){ float cut3=step(0.5,fract(q.x/3.4)); c=mix(c,mix(A,C,0.45),cut3*0.7); } g.c=mix(base,c,on); g.s=turn(-0.5)*vec2(0.0,cos(y))*0.4*fine*on; g.rough=0.7; g.metal=0.1*on; g.on=on; return g; }
/** Grass: as it grows, or cut into paddocks. */
G meadow(vec2 p, vec3 base, float mask, float on, float seed, float px, float worked, vec3 A, vec3 B, vec3 C){ G g; float h=fbm(p*0.22+seed*7.0)*0.7+mask*0.55, w2=smoothstep(0.55,0.68,h+0.12*(noise(p*1.8)-0.5)); vec3 c=mix(A,B,noise(p*0.7))*(0.88+0.24*noise(p*3.3)); if(worked>0.5){ vec2 id,f; float r; vec2 q=turn(seed*3.1)*p; plots(q,vec2(6.2,4.4),seed,id,f,r); float s=step(0.5,fract(mix(q.x,q.y,step(0.5,r))/1.1)); c=mix(A,B,r)*(0.94+0.12*s); float e=min(3.1-abs(f.x),2.2-abs(f.y)); c=mix(C,c,smoothstep(0.08,0.14,e)); w2=on; } g.c=mix(base,c,w2*mix(0.8,1.0,worked)); g.s=vec2(0); g.rough=0.95; g.metal=0.0; g.on=w2; return g; }
G town(vec2 p, vec3 base, float mask, float seed, float px){ G g; float a=seed*1.7; vec2 q=turn(a)*p/2.6; vec2 f=abs(fract(q)-0.5); float st=1.0-smoothstep(0.40,0.42+px*0.3,max(f.x,f.y)); vec3 yard=mix(base,vec3(0.50,0.43,0.33),0.55)*(0.86+0.24*hash(floor(q))); g.c=mix(vec3(0.30,0.28,0.25),yard,st); g.on=smoothstep(0.26,0.34,mask+0.16*(noise(p*0.5+seed)-0.5)); g.c=mix(base,g.c,g.on); g.s=vec2(0); g.rough=0.9; vec2 lp=(0.5-f)*2.6; g.metal=-g.on*smoothstep(0.30,0.85,mask)*((1.0-st)*0.40+exp(-dot(lp,lp)*2.2)*1.1*step(0.45,hash(floor(q+0.5)+seed)))/(1.0+px*1.6); return g; }
/** Paved ground: slabs with worn joints, cut to the zone, with a pale kerb. */
G paved(vec2 p, vec3 base, float d, float seed, float px, vec3 A, vec3 B, vec3 C){ G g; vec2 q=turn(0.52)*p, id=floor(q/1.9), f=(fract(q/1.9)-0.5)*1.9; float w=px*0.7+0.008, on=smoothstep(1.0-w,1.0+w,d), kerb=smoothstep(0.86-w,0.86+w,d)*(1.0-on), joint=1.0-smoothstep(0.02+px*0.4,0.05+px*0.7,0.95-max(abs(f.x),abs(f.y))); vec3 c=mix(A,B,hash(id+seed*7.0)*0.6+0.3*(fbm(p*0.35+seed)-0.3)); c*=1.0-joint*0.24*(1.0-smoothstep(0.10,0.3,px)); c=mix(c,C,smoothstep(0.60,0.85,fbm(p*0.22+seed*5.0))*0.3); g.c=mix(base,c,on); g.c=mix(g.c,vec3(0.66,0.61,0.50),kerb*0.9); g.s=vec2(0); g.rough=0.85; g.metal=0.0; g.on=max(on,kerb); return g; }
`;
export const VERT = /* glsl */ `
attribute vec4 aZone; attribute vec4 aAt; attribute vec3 aTone; attribute float aTop; attribute vec2 aCold; flat varying vec2 vCold; uniform float uBend; // uBend: how the ground falls away with the globe (0 on the table)
varying vec3 vP, vL, vN; flat varying vec4 vZone, vAt; flat varying vec3 vTone; varying float vTop;
void main(){ vL=position; vec3 q=position; q.y-=dot(q.xz,q.xz)*uBend; vP=(modelMatrix*vec4(q,1.0)).xyz; vN=mat3(modelMatrix)*normal; vZone=aZone; vAt=aAt; vTone=aTone; vTop=aTop; vCold=aCold; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }`;
/** Only on the world's map (world/ground.ts): whose land it is now, the province under the pointer, and the maps that colour whole provinces. */
const WORLD = /* glsl */ `
uniform sampler2D tSides, tColours, tPalette, tWaste, tNation; uniform float uWide, uPlain, uHoverId, uSelId, uHiNation; uniform vec3 uBrass;
ivec2 spot(float p){ int i=int(p+0.5), w=int(uWide); return ivec2(i%w,i/w); }
vec3 card(float n){ return pow(texelFetch(tColours,ivec2(int(n+0.5),0),0).rgb,vec3(2.2)); }`;
export const FRAG = /* glsl */ `
${COMMON}
${OUT}
uniform highp sampler2D tEdge; uniform vec3 uPal[${PALETTE.length}];
#ifdef WORLD
${WORLD}
#else
uniform vec3 uSides[${SIDES.length}];
#endif
 uniform int uKind[${HOLDS.length}];
varying vec3 vP, vL, vN; flat varying vec4 vZone, vAt; flat varying vec3 vTone; flat varying vec2 vCold; varying float vTop; // vL: the place on its own piece of ground. vZone: first edge, how many, what lies in it, seed. vAt: centre, radius, height of the zone
${RES}
void main(){
  vec3 N=normalize(vN), c=vTone; float px=length(fwidth(vP.xz)), rough=0.95, metal=0.0, wet=0.0; vec2 p=vL.xz; vec3 glow=vec3(0);
  if(vTop>0.5){
    float d=1e9, river=1e9, other=1e9, land=1e9, drop=1e9, sea=1e9, front=1e9, mine=0.0, out0=1e9, theirs=0.0; vec2 away=vec2(0); float low=0.0;
    for(int i=0;i<int(vZone.y);i++){ ivec2 at=ivec2((int(vZone.x)+i)*2%2048,(int(vZone.x)+i)*2/2048); vec4 e=texelFetch(tEdge,at,0), k=texelFetch(tEdge,at+ivec2(1,0),0); vec2 ab=e.zw-e.xy, ap=p-e.xy; float t=clamp(dot(ap,ab)/dot(ab,ab),0.0,1.0); vec2 o=ap-ab*t; float q=length(o);
      if(k.x<4.5) out0=min(out0,q); if(q<d){ d=q; away=-o/max(q,1e-4); low=k.y; } if(k.x>2.5&&k.x<3.5) river=min(river,q); if(k.x>0.5&&k.x<2.5) other=min(other,q); if(k.x>1.5&&k.x<2.5) land=min(land,q); if(k.x>3.5&&k.x<4.5) sea=min(sea,q); mine=k.w;
#ifdef WORLD
      if(k.x>5.5) sea=min(sea,q); if(k.x>0.5&&k.x<1.5&&q<front&&q<max(1.2,px*9.0)){ if(abs(texelFetch(tSides,spot(k.z),0).g-texelFetch(tSides,spot(k.w),0).g)>0.5) front=q; }
#else
      if(abs(k.z-k.w)>0.5&&k.z+k.w>0.5) front=min(front,q);
#endif
      if(k.y<vAt.w) drop=min(drop,q); }
    float seed=vZone.w, reach=vAt.z, mask=clamp(1.0-length(p-vAt.xy)/(reach*1.75),0.0,1.0); mask=min(mask*1.25,clamp(out0/(reach*0.42),0.0,1.0)*0.75+0.12); mask*=smoothstep(0.25,0.7,out0);
    vec4 S=sheet(p,px); c*=0.965+0.07*hash(vec2(seed,3.0)); c*=1.0+S.a*0.10; float dry=fbm(p*0.13+seed*5.0); c=mix(c,c*mix(vec3(0.84,0.80,0.74),vec3(1.10,1.07,1.0),dry),uDetail*0.75);
    // fine stones and scrub in the real ground
    { float near=1.0-smoothstep(0.02,0.09,px); vec2 cq=p*2.3+seed*40.0, ci=floor(cq), h2=hash2(ci); vec2 o2=fract(cq)-0.25-0.5*h2; float r0=0.05+0.10*hash(ci+9.0)*hash(ci+4.0), st=(1.0-smoothstep(r0*0.7,r0,length(o2*vec2(1.0,1.25))))*step(0.62,hash(ci+2.0)); c=mix(c,c*mix(vec3(0.66,0.64,0.62),vec3(1.12,1.10,1.06),step(0.0,-o2.x-o2.y)),st*uDetail*near*0.8); vec2 wq=vec2(p.x*0.9+p.y*0.45,p.y*0.9-p.x*0.45); float rip=sin(wq.y*9.0+fbm(wq*vec2(0.5,1.1))*9.0); c*=1.0+rip*0.028*uDetail*near*smoothstep(0.35,0.7,fbm(p*0.21+seed*3.0)); }
    // the banks: damp ground and green
    float bank=min(river,sea+0.6); c=mix(c,mix(c,vec3(0.185,0.215,0.105),0.62),smoothstep(3.4,0.5,bank+1.4*(noise(p*0.7)-0.5))*0.7); c=mix(c,c*vec3(0.60,0.56,0.50),smoothstep(0.75,0.12,bank)*0.8);
    vec2 slope=vec2(0); G g; g.on=0.0; g.c=c; g.s=vec2(0); g.rough=0.95; g.metal=0.0; int hold=int(vZone.z+0.5); float worked=0.0; if(hold>=64){ hold-=64; worked=1.0; } int kind=uKind[hold];
    if(kind>0){ vec3 A=uPal[hold*3], B=uPal[hold*3+1], C=uPal[hold*3+2]; float cutOn=smoothstep(0.93-px*0.6,0.95+px*0.6,out0); bool w1=worked>0.5;
      if(kind==1) g=oil(p,c,mask,seed,px,worked); else if(kind==2){ if(w1) g=crop(p,c,cutOn,seed,px,A,B,C); else g=wild(p,c,mask,seed,px,A,B,C); } else if(kind==3){ if(w1) g=worn(p,c,cutOn,out0,seed,px,A,B,C); else g=ore(p,c,mask,seed,px,A,B,C); } else if(kind==4){ if(w1) g=rows(p,c,cutOn,seed,px,A,B,C); else g=wild(p,c,mask,seed,px,A,B,C); }
      else if(kind==5) g=town(p,c,w1?cutOn:mask,seed,px); else if(kind==6) g=strata(p,c,out0,seed,px,floor(vL.y*3.0),A,B,C); else if(kind==7){ if(w1) g=paddy(p,c,out0,seed,px,A,B,C); else g=wild(p,c,mask,seed,px,A,B,vec3(0.10,0.15,0.13)); } else if(kind==8){ if(w1) g=ponds(p,c,cutOn,seed,px,A,B,C); else g=ore(p,c,mask,seed,px,C*0.9,C,mix(C,B,0.35)); } else if(kind==9){ if(w1) g=worn(p,c,cutOn,out0,seed,px,A,B,C); else g=vents(p,c,mask,seed,px,A,B,C); } else if(kind==10) g=sands(p,c,mask,seed,px,worked,out0,A,B,C); else if(kind==11) g=meadow(p,c,mask,cutOn,seed,px,worked,A,B,C); else if(kind==12) g=paved(p,c,out0,seed,px,A,B,C); else if(kind==13){ g.c=mix(A,B,noise(p*0.35))*(0.9+0.2*noise(p*1.3)); g.rough=0.13; g.on=1.0; } }
    c=g.c; slope+=g.s; rough=g.rough; metal=g.metal; if(metal<0.0){ glow=vec3(1.0,0.60,0.26)*uNight*0.42*-metal; metal=0.0; } float smoothOil=(kind==1||kind==13||kind==7||kind==8)?1.0-smoothstep(0.5,0.2,rough):1.0;
    // the paper: tone and fibres; the real ground: soft unevenness
    float show=mix(1.0,0.12,1.0-smoothOil); c*=1.0+S.r*uGrain*0.19*show; slope+=S.gb*uRelief*0.72*show; slope+=(vec2(fbm(p*0.55+9.0),fbm(p*0.55+31.0))-0.5)*0.34*uDetail*show;
    // where two sheets meet: a cut, its edge rounded a little, and lit
    float w=0.055+px*0.55, fade=1.0-smoothstep(0.25,0.9,px); float lip=smoothstep(0.30+px,0.05,d); slope-=away*lip*0.62*fade; float cut2=smoothstep(w,w*0.35,d); float down=step(low+0.5,vAt.w);
    c=mix(c,c*1.22+0.03,smoothstep(0.17+px,0.06,d)*uCut*0.8*down); c*=1.0-cut2*mix(0.42,0.16,down)*mix(0.75,1.0,uCut); 
    c*=1.0-0.30*smoothstep(0.10+px*1.1,0.03,other)*(1.0-down*0.5);
    // whose land: along a border with another side, a strip of card in its colour
#ifdef WORLD
    vec4 own=texelFetch(tSides,spot(mine),0); float held=own.g; { float part=0.0, by=0.0; if(abs(own.g-own.r)>0.5){ part=0.5; by=own.g; } else if(own.b>0.5){ part=0.5*own.a; by=own.b; }
      // ground held by another, or being taken: strips of card in the colour of who is there, as wide as the taking has come
      if(part>0.0&&uPlain<0.5){ float z=exp2(ceil(log2(max(px*17.0,1.5)))), f=fract((p.x+p.y)*0.7071/z), e=px/z; float on=smoothstep(0.0,e,f)*(1.0-smoothstep(part,part+e,f)); vec3 sc=card(by)*(1.0+S.r*uGrain*0.16); c=mix(c,sc,on*0.62); } }
    { vec4 w=texelFetch(tWaste,ivec2(int(mine+0.5)%4096,int(mine+0.5)/4096),0); c=mix(c,vec3(dot(c,vec3(0.333)))*vec3(0.55,0.49,0.45),w.r*0.85);
      // snow: thin at first and in patches, then over everything; the cut of the sheets and what has been laid on the ground still show through
      float cx=clamp((${SNOW.from.toFixed(1)}-(w.b*80.0-40.0-vCold.x))/${(SNOW.from - SNOW.full).toFixed(1)},0.0,1.0), lie=cx*cx*(3.0-2.0*cx)*vCold.y; if(lie>0.01){ float on=smoothstep(0.0,0.22,lie*1.22-fbm(p*0.32+seed*7.0)*0.9)*smoothstep(0.1,0.5,bank); c=mix(c,vec3(0.86,0.89,0.90)*(0.94+0.08*S.a),on*(worked>0.5?0.72:0.9)); rough=mix(rough,0.95,on); metal*=1.0-on; } }
    // the maps that ask something of a whole province: its own flat colour, the ground still under it
    if(uPlain>0.0){ vec3 pc=pow(texelFetch(tPalette,spot(mine),0).rgb,vec3(2.2)); c=mix(c,pc*(0.92+0.10*S.a)*(1.0+S.r*uGrain*0.10),uPlain*0.86); rough=mix(rough,0.95,uPlain); metal*=1.0-uPlain; }
    if(uHiNation>0.5) c*=abs(texelFetch(tNation,spot(mine),0).r-uHiNation)<0.5?1.12:0.55;
    if(abs(mine-uHoverId)<0.5) c=mix(c,vec3(0.95,0.90,0.78),0.11);
    if(abs(mine-uSelId)<0.5){ float bw=max(0.22,px*3.0); c=mix(c,uBrass,0.09+0.80*(1.0-smoothstep(bw-px,bw+px,other))); }
    mine=held;
#endif
    if(front<9.0){ float wide=max(0.34,px*3.2), on=1.0-smoothstep(wide-px*0.6-0.012,wide+px*0.6+0.012,front);
#ifdef WORLD
      vec3 sc=card(mine)*(1.0+S.r*uGrain*0.16);
#else
      vec3 sc=uSides[int(mine+0.5)]*(1.0+S.r*uGrain*0.16);
#endif
      c=mix(c,c*0.72,(1.0-smoothstep(wide,wide+0.10+px,front))*0.55); c=mix(c,sc,on*0.88*step(0.5,mine)); c*=1.0-0.45*cut2; }
    N=normalize(vec3(slope.x,1.0,slope.y));
  } else {
    // the side: the edges of the stacked sheets
    float y=vL.y, along=dot(p,vec2(N.z,-N.x)); float lay=y*9.0+noise(vec2(along*0.5,y*3.0))*mix(0.3,1.6,uDetail), f=fract(lay), fine=1.0-smoothstep(0.04,0.16,px); vec4 S=sheet(vec2(along,y),px); c*=mix(0.90,1.10,hash(vec2(floor(lay),vZone.w)))*mix(1.0,0.76+0.24*smoothstep(0.0,0.3,f),fine); c=mix(c,c*vec3(0.86,0.76,0.66),0.75*uDetail+0.25);
    c*=1.0+S.r*uGrain*0.12; N=normalize(N+vec3(0,(f-0.5)*0.5*fine,0)+vec3(-N.z,0,N.x)*S.g*0.5*uRelief+vec3(-N.z,0,N.x)*(noise(vec2(along*1.3,floor(lay)))-0.5)*uDetail*0.7);
  }
  float s=sunlight(vP,normalize(vN)); vec3 o=lit(c,N,vP,rough,metal,s)+glow;
  oCol=vec4(o,1.0); oNor=vec4(normalize((viewMatrix*vec4(N,0.0)).xyz)*0.5+0.5,0.1);
}`;

export const seedOf = (id: number) => ((id * 2654435761) >>> 0) / 4294967296; export const code = (h?: Hold) => (h ? HOLDS.indexOf(h.id) + (h.worked ? 64 : 0) : 0);
export function makeLand(shared: Shared, holds: Map<number, Hold>, side: (z: Zone) => Side = () => 0, sheets: Sheet[] = []) {
  const pos: number[] = [], nor: number[] = [], zn: number[] = [], at: number[] = [], tone: number[] = [], top: number[] = [], idx: number[] = [], edges: number[] = [];
  const other = (a: XZ, b: XZ, z: Zone) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n: XZ = [((b[1] - a[1]) / l) * 0.3, (-(b[0] - a[0]) / l) * 0.3], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, q = zoneAt(x + n[0], y + n[1]), o = q && q !== z ? q : zoneAt(x - n[0], y - n[1]); return o && o !== z ? side(o) : side(z); };
  let first = 0, count = 0, hold = 0, z = ZONES[0], col = lin('#ffffff'); const put = (x: number, h: number, w: number, nx: number, ny: number, nz: number, t: number) => { pos.push(x, h, w); nor.push(nx, ny, nz); zn.push(first, count, hold, seedOf(z.id)); at.push(z.c[0], z.c[1], z.r, z.step); tone.push(col.r, col.g, col.b); top.push(t); };
  const flat = (ring: XZ[], hole: XZ[] | undefined, y: number) => { const base = pos.length / 3, v = (r: XZ[]) => r.map(([x, w]) => new THREE.Vector2(x, w)), pts = v(ring), h = hole ? v(hole) : [], all = [...pts, ...h]; for (const p of all) put(p.x, y, p.y, 0, 1, 0, 1); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, h.length ? [h] : [])) { const cr = (all[b].x - all[a].x) * (all[c].y - all[a].y) - (all[b].y - all[a].y) * (all[c].x - all[a].x); idx.push(base + a, base + (cr > 0 ? c : b), base + (cr > 0 ? b : c)); } };
  const wall = (a: XZ, b: XZ, y: number, foot: number, out: 1 | -1) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (out * (b[1] - a[1])) / l, nz = (-out * (b[0] - a[0])) / l, o = pos.length / 3; put(a[0], y, a[1], nx, 0, nz, 0); put(b[0], y, b[1], nx, 0, nz, 0); put(b[0], foot, b[1], nx, 0, nz, 0); put(a[0], foot, a[1], nx, 0, nz, 0); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const holes = new Map<Zone, XZ[]>(); for (const s of sheets) if (s.from === s.zone.y && s.y < s.from) holes.set(s.zone, s.ring);
  for (z of ZONES) {
    const n = z.ring.length, hole = holes.get(z), own = side(z), me = z; first = edges.length / 8; hold = code(holds.get(z.id)); col = lin(GROUND[z.t] ?? GROUND.STEPPE);
    z.ring.forEach((a, i) => { const b = me.ring[(i + 1) % n]; edges.push(a[0], a[1], b[0], b[1], me.kinds[i * 2], me.kinds[i * 2 + 1], other(a, b, me), own); }); hole?.forEach((a, i) => { const b = hole[(i + 1) % hole.length]; edges.push(a[0], a[1], b[0], b[1], 5, me.step - 1, own, own); }); count = edges.length / 8 - first;
    flat(z.ring, hole, z.y); z.ring.forEach((a, i) => { const kind = me.kinds[i * 2], lower = me.kinds[i * 2 + 1]; if (kind < 3 && lower >= me.step) return; wall(a, me.ring[(i + 1) % n], me.y, kind >= 3 ? WATER_Y - 0.5 : lower * HIGH - 0.05, 1); });
  }
  for (const s of sheets) { z = s.zone; first = edges.length / 8; hold = code(s.hold); const n = s.ring.length, down = s.y < s.from, P = PALETTE, k = HOLDS.indexOf(s.hold.id) * 3; col = s.tone ? lin(s.tone) : down ? P[k + 1].clone().lerp(P[k + 2], 0.45) : lin(GROUND[z.t]).lerp(P[k + 2], 0.6);
    s.ring.forEach((a, i) => { const b = s.ring[(i + 1) % n]; edges.push(a[0], a[1], b[0], b[1], 0, down ? z.step + 1 : z.step - 1, 0, 0); }); s.hole?.forEach((a, i) => { const b = s.hole![(i + 1) % s.hole!.length]; edges.push(a[0], a[1], b[0], b[1], 5, z.step - 1, 0, 0); }); count = edges.length / 8 - first;
    flat(s.ring, s.hole, s.y); s.ring.forEach((a, i) => wall(a, s.ring[(i + 1) % n], Math.max(s.y, s.from), Math.min(s.y, s.from), down ? -1 : 1)); }
  const g = new THREE.BufferGeometry(), f = (name: string, v: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(v, n)); f('position', pos, 3); f('normal', nor, 3); f('aZone', zn, 4); f('aAt', at, 4); f('aTone', tone, 3); f('aTop', top, 1); g.setIndex(idx);
  const W = 2048, H = Math.ceil(edges.length / 4 / W), data = new Float32Array(W * H * 4); data.set(edges); const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...shared, tEdge: { value: t }, uBend: { value: 0 }, uSides: { value: SIDES }, uPal: { value: PALETTE }, uKind: { value: KINDS } }, vertexShader: VERT, fragmentShader: FRAG });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false;
  mesh.userData.shadow = landShadow(0);
  return mesh;
}
/** What the land throws a shadow with. */
export const landShadow = (bend: number) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uBend: { value: bend } }, vertexShader: 'uniform float uBend; varying float vZ; void main(){ vec3 q=position; q.y-=dot(q.xz,q.xz)*uBend; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(q,1.0); vZ=gl_Position.z*0.5+0.5; }', fragmentShader: 'varying float vZ; void main(){ gl_FragColor=vec4(vZ,0,0,1); }' });

/** How far every place on the sea is from the land, as a small picture: the steps of shallow water and the surf follow it. */
function shoreField() {
  const e: number[][] = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const z of ZONES) z.ring.forEach((a, i) => { x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); z0 = Math.min(z0, a[1]); z1 = Math.max(z1, a[1]); if (z.kinds[i * 2] === 4) { const b = z.ring[(i + 1) % z.ring.length]; e.push([a[0], a[1], b[0] - a[0], b[1] - a[1]]); } });
  const pad = 24, W = 384, H = 256, d = new Uint8Array(W * H).fill(255); x0 -= pad; x1 += pad; z0 -= pad; z1 += pad; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + ((i + 0.5) / W) * (x1 - x0), z = z0 + ((j + 0.5) / H) * (z1 - z0); let m = 144; for (const [ax, az, bx, bz] of e) { const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz))), q = (x - ax - t * bx) ** 2 + (z - az - t * bz) ** 2; if (q < m) m = q; } d[j * W + i] = (Math.sqrt(m) / 12) * 255; }
  const t = new THREE.DataTexture(d, W, H, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return { t, at: new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)) };
}
/**
 * The water. It is made like the land: flat faces, here small ones that ride down the river and tip a little as they go, so light runs over
 * them; steps of depth along the banks; thin lines that show how fast it runs, fastest in the middle; a white edge where it meets the land.
 */
export const WATER_VERT = 'attribute vec2 aRun; attribute float aWide; attribute vec2 aPat; uniform float uBend, uOwnPat; varying vec3 vP; varying vec2 vRun, vQ; varying float vWide; void main(){ vec3 q=position; q.y-=dot(q.xz,q.xz)*uBend; vP=(modelMatrix*vec4(q,1.0)).xyz; vQ=uOwnPat>0.5?aPat:position.xz; vRun=aRun; vWide=aWide; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }';
export const WATER_FRAG = /* glsl */ `${COMMON}${OUT}
    varying vec3 vP; varying vec2 vRun, vQ; varying float vWide; uniform sampler2D tShore; uniform vec4 uShore; uniform float uSea;
    /** Faces of a folded sheet: which one we are on, and how far from its edge. */
    vec2 face(vec2 p, out float edge){ vec2 i=floor(p), f=fract(p), id=i; float d=9.0, d2=9.0; for(int a=-1;a<2;a++)for(int b=-1;b<2;b++){ vec2 g=vec2(a,b), o=g+0.12+0.76*hash2(i+g)-f; float q=dot(o,o); if(q<d){ d2=d; d=q; id=i+g; } else d2=min(d2,q); } edge=sqrt(d2)-sqrt(d); return id; }
    vec2 tip(vec2 id, float t){ vec2 h=hash2(id+5.0)*6.283; return vec2(sin(t*1.1+h.x),cos(t*0.9+h.y)); }
    void main(){ float px=length(fwidth(vP.xz)), t=uRun*uMotion, river=step(0.01,vWide), w=px*0.7+0.004; vec4 S=sheet(vQ,px); float s=sunlight(vP,vec3(0,1,0));
      vec3 deep=vec3(0.090,0.215,0.250), mid=vec3(0.135,0.300,0.335), pale=vec3(0.235,0.425,0.445), foam=vec3(0.78,0.80,0.74); vec3 c; vec2 tilt=vec2(0); float white=0.0, e, fine=1.0-smoothstep(0.10,0.42,px);
      if(river>0.5){ float x=vRun.x/vWide, edge=vWide-abs(vRun.x), v=vRun.y; // the steps of depth, their edges cut in straight pieces that travel
        float k=v*0.42-t*0.16, saw=abs(fract(k)-0.5)*2.0, saw2=abs(fract(k*0.61+0.3)-0.5)*2.0; float a=edge/vWide+(saw-0.5)*0.13; c=mix(pale,mid,smoothstep(0.24-w,0.24+w,a)); c=mix(c,deep,smoothstep(0.60-w,0.60+w,edge/vWide+(saw2-0.5)*0.2));
        vec2 q=vec2(vRun.x*1.55,(v-t*0.95)*0.72); vec2 id=face(q,e); tilt=tip(id,t)*0.16*fine; c*=1.0+0.11*(hash(id+2.0)-0.5)*fine; c=mix(c,c*1.14,smoothstep(0.06+px*2.0,0.0,e)*0.35*fine);
        for(int i=0;i<2;i++){ float fi=float(i), n=6.0+fi*3.0, lane=floor((x*0.5+0.5)*n), rnd=hash(vec2(lane,fi*7.0+3.0)), sp=(1.55-0.75*abs((lane+0.5)/n*2.0-1.0))*(1.0+0.25*rnd), len=3.4+rnd*3.0, u=(v-t*sp)/len+rnd*9.0, cell=floor(u), f=fract(u), show=step(0.42,hash(vec2(cell,lane+fi*31.0))), body=smoothstep(0.0,0.22,f)*smoothstep(0.72,0.30,f); float cx=((lane+0.5+0.5*(hash(vec2(cell,lane))-0.5))/n*2.0-1.0)*vWide+0.03*sin(v*1.7+t*0.6); float wd=0.030*body+0.001; white=max(white,(1.0-smoothstep(wd,wd+px*0.9+0.008,abs(vRun.x-cx)))*body*show*(0.62-0.2*fi)); }
        white*=1.0-smoothstep(0.12,0.36,px); float lap=0.045+0.055*noise(vec2(v*1.9-t*0.8,sign(vRun.x)*7.0)); white=max(white,(1.0-smoothstep(lap,lap+w,edge))*0.75); float lap2=lap+0.13+0.05*sin(v*0.9-t*0.7); white=max(white,(1.0-smoothstep(0.012,0.02+w,abs(edge-lap2)))*0.34*step(0.35,noise(vec2(v*0.8-t*0.5,3.0))));
      } else { 
#ifdef WORLD
        float d=min(12.0,texture(tShore,gl_FragCoord.xy/uShore.xy).r);
#else
        float d=uSea>0.5?texture(tShore,(vP.xz-uShore.xy)*uShore.zw).r*12.0:12.0;
#endif
        vec2 q=vQ*0.30+vec2(t*0.030,t*0.045); vec2 id=face(q,e); float jag=(hash(floor(vQ*0.35))-0.5)*0.0+(noise(vQ*0.45)-0.5)*0.8; float a=d+jag; c=mix(pale,mid,smoothstep(2.6-w,2.6+w,a)); c=mix(c,deep,smoothstep(6.4-w,6.4+w,a)*0.85); tilt=tip(id,t*0.8)*0.12*fine; c*=1.0+0.07*(hash(id+2.0)-0.5); c=mix(c,c*1.10,smoothstep(0.035+px*0.5,0.0,e)*0.30*fine);
        // the surf: two lines that come in, and one that stays
        float n=noise(vQ*0.8+t*0.05); white=(1.0-smoothstep(0.10+0.12*n,0.12+0.12*n+w,d))*0.8; for(int i=0;i<2;i++){ float ph=fract(t*0.10+float(i)*0.5+n*0.12), at=mix(2.1,0.15,ph); white=max(white,(1.0-smoothstep(0.02,0.035+w,abs(d-at)))*smoothstep(0.0,0.3,ph)*(1.0-smoothstep(0.8,1.0,ph))*0.55*step(0.3,noise(vQ*0.55+float(i)*9.0))); } }
      c*=1.0+S.r*uGrain*0.13; c=mix(c,foam,white); vec3 N=normalize(vec3(tilt.x+S.g*uRelief*0.25,1.0,tilt.y+S.b*uRelief*0.25)); vec3 o=lit(c,N,vP,mix(0.34,0.95,white),0.0,s);
      oCol=vec4(o,1.0); oNor=vec4(normalize((viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz)*0.5+0.5,0.3); }`;
export function makeWater(shared: Shared, sea = false) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], kind: number[] = [];
  for (const r of RIVERS) { let run = 0; const n = r.line.length, o = pos.length / 3; for (let i = 0; i < n; i++) { if (i) run += Math.hypot(r.line[i][0] - r.line[i - 1][0], r.line[i][1] - r.line[i - 1][1]); for (const [s, a] of [[-1, r.l], [1, r.r]] as const) { pos.push(a[i * 2], WATER_Y, a[i * 2 + 1]); uv.push(s * r.w, run); kind.push(r.w); } if (i) { const b = o + i * 2; idx.push(b - 2, b, b - 1, b - 1, b, b + 1); } } }
  { const o = pos.length / 3; for (const [x, z] of [[-900, -900], [900, -900], [900, 900], [-900, 900]]) { pos.push(x, WATER_Y - 0.03, z); uv.push(0, 0); kind.push(0); } idx.push(o, o + 2, o + 1, o, o + 3, o + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRun', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aWide', new THREE.Float32BufferAttribute(kind, 1)); g.setIndex(idx); const shore = sea ? shoreField() : { t: null, at: new THREE.Vector4() };
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...shared, tShore: { value: shore.t }, uShore: { value: shore.at }, uSea: { value: sea ? 1 : 0 }, uBend: { value: 0 }, uOwnPat: { value: 0 } }, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}
