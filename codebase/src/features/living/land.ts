/**
 * The ground of the living map: the game's real zones as cut sheets of paper, stacked as high as the land stands; the river between them,
 * exactly along their borders; and what lies in the ground (oil, wheat, coal, iron, cotton), painted by the shader, never an icon.
 */
import * as THREE from 'three';
import { COMMON, type Shared } from './glsl';
import { GROUND, lin, RESOURCES, STEP, WATER_Y, SIDES, type ResourceId, type Side } from './look';
import patch from './patch.json';

export type XZ = [number, number];
interface RawZone { id: number; p: number; t: string; s: number; n?: string; g: string[]; c: number[]; r: number; ring: number[]; k: number[] }
export interface Zone { id: number; p: number; t: string; step: number; y: number; c: XZ; r: number; ring: XZ[]; name?: string; tags: string[]; kinds: number[] }
export const ZONES: Zone[] = (patch.zones as RawZone[]).map((z) => ({ id: z.id, p: z.p, t: z.t, step: z.s, y: z.s * STEP, c: [z.c[0], z.c[1]], r: z.r, ring: Array.from({ length: z.ring.length / 2 }, (_, i): XZ => [z.ring[i * 2], z.ring[i * 2 + 1]]), name: z.n, tags: z.g, kinds: z.k }));
export const zone = (id: number) => { const z = ZONES.filter((a) => a.id === id).sort((a, b) => b.ring.length - a.ring.length)[0]; if (!z) throw new Error(`no zone ${id}`); return z; };
export const inRing = (ring: XZ[], x: number, z: number) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [d, e] = ring[j]; if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c; } return c; };
const CELL = 12, grid = new Map<string, Zone[]>();
for (const z of ZONES) { const xs = z.ring.map((p) => p[0]), ys = z.ring.map((p) => p[1]); for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++) for (let j = Math.floor(Math.min(...ys) / CELL); j <= Math.floor(Math.max(...ys) / CELL); j++) { const k = `${i},${j}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(z); } }
export const zoneAt = (x: number, z: number) => grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.find((q) => inRing(q.ring, x, z));
/** Height of the ground; over the river, the water. */
export const groundY = (x: number, z: number) => zoneAt(x, z)?.y ?? WATER_Y;
/** How far a point lies inside a zone's edge (negative: outside). */
export const inset = (q: Zone, x: number, z: number) => { let m = 1e9; q.ring.forEach((a, i) => { const b = q.ring[(i + 1) % q.ring.length], l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / l)); m = Math.min(m, Math.hypot(x - a[0] - t * (b[0] - a[0]), z - a[1] - t * (b[1] - a[1]))); }); return inRing(q.ring, x, z) ? m : -m; };

export const RIVERS = patch.rivers.map((r) => ({ w: r.w, line: Array.from({ length: r.line.length / 2 }, (_, i): XZ => [r.line[i * 2], r.line[i * 2 + 1]]), l: r.l, r: r.r }));
export const NET = patch.net as { pts: number[][]; ways: number[][] };

const OUT = /* glsl */ `layout(location=0) out vec4 oCol; layout(location=1) out vec4 oNor;`;
/** The kinds of ground, one function each: colour, slope, how rough. All in ground units, so they are as sharp from near as from far. */
const RES = /* glsl */ `
struct G { vec3 c; vec2 s; float rough; float metal; float on; };
vec2 cellF(vec2 p, out vec2 id, out float edge){ vec2 i=floor(p), f=fract(p), best=vec2(0); float d=9.0, d2=9.0; for(int a=-1;a<2;a++)for(int b=-1;b<2;b++){ vec2 g=vec2(a,b), o=g+hash2(i+g)*0.8+0.1-f; float q=dot(o,o); if(q<d){ d2=d; d=q; best=o; id=i+g; } else d2=min(d2,q); } edge=sqrt(d2)-sqrt(d); return best; }
float oilH(vec2 p, float mask){ return fbm(p*0.27)*0.72+noise(p*0.9+4.0)*0.2+mask*0.42; }
G oil(vec2 p, vec3 base, float mask, float seed, float px){ G g; vec2 q=p+seed*31.0; float h=oilH(q,mask), e=0.05, hx=oilH(q+vec2(e,0),mask)-h, hy=oilH(q+vec2(0,e),mask)-h;
  float w=fwidth(h)+0.004, pool=smoothstep(0.80-w,0.80+w,h), soak=smoothstep(0.56,0.70,h), tide=smoothstep(0.045,0.0,abs(h-0.665))*(1.0-pool), rim=smoothstep(0.06,0.0,h-0.80)*pool;
  g.c=base; vec3 stain=base*vec3(0.42,0.34,0.27); g.c=mix(g.c,stain*(0.85+0.3*noise(q*1.7)),soak*0.9); g.c=mix(g.c,base*vec3(0.30,0.22,0.16),tide*0.75);
  float film=noise(q*0.55+uTime*uMotion*0.03); vec3 sheen=0.5+0.5*cos(6.2832*(film*1.8+vec3(0.0,0.33,0.67))); vec3 black=vec3(0.0082,0.0062,0.0052)+(0.35+0.65*sheen)*vec3(0.024,0.021,0.014)*smoothstep(0.13,0.0,h-0.80)*uDetail;
  g.c=mix(g.c,black,pool); g.s=-vec2(hx,hy)/e*rim*1.2+(1.0-pool)*vec2(0); g.rough=mix(mix(0.95,0.6,soak),mix(0.34,0.08,uDetail),pool); g.metal=0.0; g.on=max(pool,soak); return g; }
G wheat(vec2 p, vec3 base, float mask, float seed, float px){ G g; float a=seed*3.1; mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a)); vec2 q=R*p, size=vec2(5.4,3.3); q.x+=floor(q.y/size.y)*1.7; vec2 id=floor(q/size), f=(fract(q/size)-0.5)*size; float r=hash(id+seed), edge=min(size.x*0.5-abs(f.x),size.y*0.5-abs(f.y));
  float field=smoothstep(0.10,0.20,edge), turn=step(0.5,fract(r*7.0)); float along=mix(f.y,f.x,turn), row=sin(along*13.0), fine=1.0-smoothstep(0.05,0.22,px);
  float gust=smoothstep(0.35,0.8,noise(p*0.16-vec2(1.0,0.5)*uTime*uMotion*0.55)); vec3 ripe=mix(vec3(0.55,0.37,0.13),vec3(0.64,0.47,0.20),fract(r*3.7)); if(r<0.16) ripe=vec3(0.30,0.21,0.125); else if(r>0.86) ripe=vec3(0.29,0.32,0.13);
  ripe*=0.92+0.24*gust*step(0.16,r)+0.16*row*fine; g.c=mix(vec3(0.40,0.27,0.14),ripe,field); g.on=smoothstep(0.30,0.42,mask+0.12*(noise(id*3.0)-0.5)); g.c=mix(base,g.c,g.on); vec2 dir=turn>0.5?vec2(cos(a),-sin(a)):vec2(sin(a),cos(a)); g.s=dir*cos(along*13.0)*0.35*fine*field*g.on; g.rough=0.95; g.metal=0.0; return g; }
G coal(vec2 p, vec3 base, float mask, float seed, float px){ G g; vec2 id,id2; float e,e2; vec2 q=p*mat2(0.82,0.57,-0.57,0.82)*vec2(0.62,1.25)+seed*17.0; cellF(q,id,e); cellF(q*2.7+5.0,id2,e2); float seam=fbm(p*0.2+seed*9.0)*0.8+mask*0.62, on=smoothstep(0.735,0.755,seam+hash(id)*0.14-0.04), fine=1.0-smoothstep(0.06,0.25,px);
  vec2 tilt=(hash2(id)-0.5)*1.5+(hash2(id2)-0.5)*0.8*fine; vec3 k=vec3(0.024,0.023,0.027)*(0.7+1.3*hash(id+3.0)); k=mix(k,vec3(0.006),smoothstep(0.07,0.0,e)*fine); float dust=smoothstep(0.50,0.74,seam); g.c=mix(base,base*vec3(0.36,0.34,0.35),dust*0.85); g.c=mix(g.c,k,on); g.s=tilt*on; g.rough=mix(0.95,mix(0.6,0.26,uDetail),on); g.metal=0.25*on; g.on=max(on,dust); return g; }
G iron(vec2 p, vec2 c, vec3 base, float mask, float seed, float px){ G g; vec2 d=p-c; float a=atan(d.y,d.x), wob=noise(vec2(cos(a),sin(a))*1.7+seed*7.0)*0.34+fbm(p*0.35+seed)*0.16, h=(mask-wob*0.55)*8.5, k=floor(h), f=fract(h); g.on=smoothstep(1.4,1.5,h); vec3 red=mix(vec3(0.30,0.125,0.075),vec3(0.46,0.215,0.125),hash(vec2(k,seed))); red*=0.86+0.3*noise(p*vec2(2.4,2.4)+k*5.0);
  float w=fwidth(h), face=1.0-smoothstep(0.16,0.16+w,f), lip=smoothstep(0.16,0.2,f)*(1.0-smoothstep(0.26,0.32+w,f)); vec2 out2=normalize(d+0.001); red*=1.0-0.42*face; red+=vec3(0.2,0.09,0.04)*lip*0.5; g.c=mix(base,base*vec3(0.92,0.72,0.60),smoothstep(0.6,1.4,h)); g.c=mix(g.c,red,g.on); g.s=-out2*face*1.1*g.on; g.rough=0.9; g.metal=0.0; return g; }
G cotton(vec2 p, vec3 base, float mask, float seed, float px){ G g; float a=seed*2.3+0.4; mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a)); vec2 q=R*p, id=vec2(floor(q.x/0.5),0.0); float fine=1.0-smoothstep(0.04,0.2,px), row=abs(fract(q.x/0.5)-0.5)*2.0, lane=smoothstep(0.0,0.05,abs(fract(q.y/6.5)-0.5)-0.035); vec3 leaf=mix(vec3(0.105,0.17,0.055),vec3(0.17,0.24,0.08),noise(q*1.6)); vec3 c=mix(leaf,vec3(0.36,0.24,0.14),smoothstep(0.62,0.9,row)*mix(0.35,1.0,fine)*0.8);
  vec2 cq=vec2(q.x/0.5,q.y/0.42), ci=floor(cq), cf=fract(cq)-0.5-(hash2(ci)-0.5)*0.45; float boll=1.0-smoothstep(0.16,0.27+px,length(cf)); boll*=step(0.22,hash(ci+7.0)); c=mix(c,vec3(0.86,0.84,0.78),max(boll*mix(0.4,1.0,fine),(1.0-fine)*(0.30+0.34*smoothstep(0.25,0.75,abs(fract(q.x/2.0)-0.5)*2.0)*(0.8+0.4*noise(q*0.4))))); c=mix(vec3(0.38,0.26,0.15),c,lane); g.on=smoothstep(0.30,0.40,mask+0.1*(noise(p*0.6)-0.5)); g.c=mix(base,c,g.on); vec2 dir=vec2(cos(a),-sin(a)); g.s=dir*sin(q.x/0.5*6.2832)*0.4*fine*g.on; g.rough=0.95; g.metal=0.0; return g; }
G town(vec2 p, vec3 base, float mask, float seed, float px){ G g; float a=seed*1.7; mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a)); vec2 q=R*p/2.6; vec2 f=abs(fract(q)-0.5); float st=1.0-smoothstep(0.40,0.42+px*0.3,max(f.x,f.y)); vec3 yard=mix(base,vec3(0.50,0.43,0.33),0.55)*(0.86+0.24*hash(floor(q))); g.c=mix(vec3(0.30,0.28,0.25),yard,st); g.on=smoothstep(0.26,0.34,mask+0.16*(noise(p*0.5+seed)-0.5)); g.c=mix(base,g.c,g.on); g.s=vec2(0); g.rough=0.9; vec2 lp=(0.5-f)*2.6; g.metal=-g.on*((1.0-st)*0.35+exp(-dot(lp,lp)*2.2)*1.3); return g; }
`;
const VERT = /* glsl */ `
attribute vec4 aZone; attribute vec4 aAt; attribute vec3 aTone; attribute float aTop;
varying vec3 vP, vN; flat varying vec4 vZone, vAt; flat varying vec3 vTone; varying float vTop;
void main(){ vP=position; vN=normal; vZone=aZone; vAt=aAt; vTone=aTone; vTop=aTop; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }`;
const FRAG = /* glsl */ `
${COMMON}
${OUT}
uniform highp sampler2D tEdge; uniform vec3 uSides[4];
varying vec3 vP, vN; flat varying vec4 vZone, vAt; flat varying vec3 vTone; varying float vTop; // vZone: first edge, how many, what lies in it, seed. vAt: centre, radius, height of the zone
${RES}
void main(){
  vec3 N=normalize(vN), c=vTone; float px=length(fwidth(vP.xz)), rough=0.95, metal=0.0, wet=0.0; vec2 p=vP.xz; vec3 glow=vec3(0);
  if(vTop>0.5){
    float d=1e9, river=1e9, other=1e9, land=1e9, drop=1e9, sea=1e9, front=1e9, mine=0.0; vec2 away=vec2(0); float low=0.0;
    for(int i=0;i<int(vZone.y);i++){ ivec2 at=ivec2((int(vZone.x)+i)*2%2048,(int(vZone.x)+i)*2/2048); vec4 e=texelFetch(tEdge,at,0), k=texelFetch(tEdge,at+ivec2(1,0),0); vec2 ab=e.zw-e.xy, ap=p-e.xy; float t=clamp(dot(ap,ab)/dot(ab,ab),0.0,1.0); vec2 o=ap-ab*t; float q=length(o);
      if(q<d){ d=q; away=-o/max(q,1e-4); low=k.y; } if(k.x>2.5&&k.x<3.5) river=min(river,q); if(k.x>0.5&&k.x<2.5) other=min(other,q); if(k.x>1.5&&k.x<2.5) land=min(land,q); if(k.x>3.5) sea=min(sea,q); mine=k.w; if(abs(k.z-k.w)>0.5&&k.z+k.w>0.5) front=min(front,q); if(k.y<vAt.w) drop=min(drop,q); }
    float seed=vZone.w, reach=vAt.z, mask=clamp(1.0-length(p-vAt.xy)/(reach*1.75),0.0,1.0); mask=min(mask*1.25,clamp(d/(reach*0.42),0.0,1.0)*0.75+0.12); mask*=smoothstep(0.25,0.7,d);
    vec4 S=sheet(p,px); c*=0.965+0.07*hash(vec2(seed,3.0)); c*=1.0+S.a*0.10; float dry=fbm(p*0.13+seed*5.0); c=mix(c,c*mix(vec3(0.84,0.80,0.74),vec3(1.10,1.07,1.0),dry),uDetail*0.75);
    // fine stones and scrub in the real ground
    { float near=1.0-smoothstep(0.02,0.09,px); vec2 cq=p*2.3+seed*40.0, ci=floor(cq), h2=hash2(ci); vec2 o2=fract(cq)-0.25-0.5*h2; float r0=0.05+0.10*hash(ci+9.0)*hash(ci+4.0), st=(1.0-smoothstep(r0*0.7,r0,length(o2*vec2(1.0,1.25))))*step(0.62,hash(ci+2.0)); c=mix(c,c*mix(vec3(0.66,0.64,0.62),vec3(1.12,1.10,1.06),step(0.0,-o2.x-o2.y)),st*uDetail*near*0.8); vec2 wq=vec2(p.x*0.9+p.y*0.45,p.y*0.9-p.x*0.45); float rip=sin(wq.y*9.0+fbm(wq*vec2(0.5,1.1))*9.0); c*=1.0+rip*0.028*uDetail*near*smoothstep(0.35,0.7,fbm(p*0.21+seed*3.0)); }
    // the banks: damp ground and green
    float bank=min(river,sea+0.6); c=mix(c,mix(c,vec3(0.185,0.215,0.105),0.62),smoothstep(3.4,0.5,bank+1.4*(noise(p*0.7)-0.5))*0.7); c=mix(c,c*vec3(0.60,0.56,0.50),smoothstep(0.75,0.12,bank)*0.8);
    vec2 slope=vec2(0); G g; g.on=0.0; g.c=c; g.s=vec2(0); g.rough=0.95; g.metal=0.0; int kind=int(vZone.z+0.5);
    if(kind==1) g=oil(p,c,mask,seed,px); else if(kind==2) g=wheat(p,c,mask,seed,px); else if(kind==3) g=coal(p,c,mask,seed,px); else if(kind==4) g=iron(p,vAt.xy,c,mask,seed,px); else if(kind==5) g=cotton(p,c,mask,seed,px); else if(kind==6) g=town(p,c,mask,seed,px);
    c=g.c; slope+=g.s; rough=g.rough; metal=g.metal; if(metal<0.0){ glow=vec3(1.0,0.60,0.26)*uNight*0.42*-metal; metal=0.0; } float smoothOil=(kind==1)?1.0-smoothstep(0.5,0.2,rough):1.0;
    // the paper: tone and fibres; the real ground: soft unevenness
    float show=mix(1.0,0.12,1.0-smoothOil); c*=1.0+S.r*uGrain*0.19*show; slope+=S.gb*uRelief*0.72*show; slope+=(vec2(fbm(p*0.55+9.0),fbm(p*0.55+31.0))-0.5)*0.34*uDetail*show;
    // where two sheets meet: a cut, its edge rounded a little, and lit
    float w=0.055+px*0.55, fade=1.0-smoothstep(0.25,0.9,px); float lip=smoothstep(0.30+px,0.05,d); slope-=away*lip*0.62*fade; float cut2=smoothstep(w,w*0.35,d); float down=step(low+0.5,vAt.w);
    c=mix(c,c*1.22+0.03,smoothstep(0.17+px,0.06,d)*uCut*0.8*down); c*=1.0-cut2*mix(0.42,0.16,down)*mix(0.75,1.0,uCut); 
    c*=1.0-0.30*smoothstep(0.10+px*1.1,0.03,other)*(1.0-down*0.5);
    // whose land: along a border with another side, a strip of card in its colour
    if(front<9.0){ float wide=max(0.34,px*3.2), on=1.0-smoothstep(wide-px*0.6-0.012,wide+px*0.6+0.012,front); vec3 sc=uSides[int(mine+0.5)]*(1.0+S.r*uGrain*0.16); c=mix(c,c*0.72,(1.0-smoothstep(wide,wide+0.10+px,front))*0.55); c=mix(c,sc,on*0.88*step(0.5,mine)); c*=1.0-0.45*cut2; }
    N=normalize(vec3(slope.x,1.0,slope.y));
  } else {
    // the side: the edges of the stacked sheets
    float y=vP.y, along=dot(p,vec2(N.z,-N.x)); float lay=y*9.0+noise(vec2(along*0.5,y*3.0))*mix(0.3,1.6,uDetail), f=fract(lay), fine=1.0-smoothstep(0.04,0.16,px); vec4 S=sheet(vec2(along,y),px); c*=mix(0.90,1.10,hash(vec2(floor(lay),vZone.w)))*mix(1.0,0.76+0.24*smoothstep(0.0,0.3,f),fine); c=mix(c,c*vec3(0.86,0.76,0.66),0.75*uDetail+0.25);
    c*=1.0+S.r*uGrain*0.12; N=normalize(N+vec3(0,(f-0.5)*0.5*fine,0)+vec3(-N.z,0,N.x)*S.g*0.5*uRelief+vec3(-N.z,0,N.x)*(noise(vec2(along*1.3,floor(lay)))-0.5)*uDetail*0.7);
  }
  float s=sunlight(vP,normalize(vN)); vec3 o=lit(c,N,vP,rough,metal,s)+glow;
  oCol=vec4(o,1.0); oNor=vec4(normalize((viewMatrix*vec4(N,0.0)).xyz)*0.5+0.5,0.1);
}`;

export function makeLand(shared: Shared, holds: Map<number, ResourceId>, side: (z: Zone) => Side = () => 0) {
  const pos: number[] = [], nor: number[] = [], zn: number[] = [], at: number[] = [], tone: number[] = [], top: number[] = [], idx: number[] = [], edges: number[] = [];
  const seedOf = (id: number) => ((id * 2654435761) >>> 0) / 4294967296;
  const other = (a: XZ, b: XZ, z: Zone) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n: XZ = [((b[1] - a[1]) / l) * 0.3, (-(b[0] - a[0]) / l) * 0.3], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, q = zoneAt(x + n[0], y + n[1]), o = q && q !== z ? q : zoneAt(x - n[0], y - n[1]); return o && o !== z ? side(o) : side(z); };
  for (const z of ZONES) {
    const n = z.ring.length, first = edges.length / 8, y = z.y, col = lin(GROUND[z.t] ?? GROUND.STEPPE), hold = RESOURCES[holds.get(z.id) ?? 'none'], base = pos.length / 3;
    z.ring.forEach((a, i) => { const b = z.ring[(i + 1) % n]; edges.push(a[0], a[1], b[0], b[1], z.kinds[i * 2], z.kinds[i * 2 + 1], other(a, b, z), side(z)); });
    const put = (x: number, h: number, w: number, nx: number, ny: number, nz: number, t: number) => { pos.push(x, h, w); nor.push(nx, ny, nz); zn.push(first, n, hold, seedOf(z.id)); at.push(z.c[0], z.c[1], z.r, z.step); tone.push(col.r, col.g, col.b); top.push(t); };
    for (const [x, w] of z.ring) put(x, y, w, 0, 1, 0, 1);
    const pts = z.ring.map(([x, w]) => new THREE.Vector2(x, w)); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, [])) { const cr = (pts[b].x - pts[a].x) * (pts[c].y - pts[a].y) - (pts[b].y - pts[a].y) * (pts[c].x - pts[a].x); idx.push(base + a, base + (cr > 0 ? c : b), base + (cr > 0 ? b : c)); }
    z.ring.forEach((a, i) => { const b = z.ring[(i + 1) % n], kind = z.kinds[i * 2], lower = z.kinds[i * 2 + 1]; if (kind < 3 && lower >= z.step) return; const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, o = pos.length / 3, foot = kind >= 3 ? WATER_Y - 0.5 : lower * STEP - 0.05; put(a[0], y, a[1], nx, 0, nz, 0); put(b[0], y, b[1], nx, 0, nz, 0); put(b[0], foot, b[1], nx, 0, nz, 0); put(a[0], foot, a[1], nx, 0, nz, 0); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); });
  }
  const g = new THREE.BufferGeometry(), f = (name: string, v: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(v, n)); f('position', pos, 3); f('normal', nor, 3); f('aZone', zn, 4); f('aAt', at, 4); f('aTone', tone, 3); f('aTop', top, 1); g.setIndex(idx);
  const W = 2048, H = Math.ceil(edges.length / 4 / W), data = new Float32Array(W * H * 4); data.set(edges); const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...shared, tEdge: { value: t }, uSides: { value: SIDES } }, vertexShader: VERT, fragmentShader: FRAG });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false;
  mesh.userData.shadow = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float vZ; void main(){ gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); vZ=gl_Position.z*0.5+0.5; }', fragmentShader: 'varying float vZ; void main(){ gl_FragColor=vec4(vZ,0,0,1); }' });
  return mesh;
}

/** The water: the river inside its banks, and the sea. As paper: strips of blue card, cut in the corners of the river. As water: it runs, glitters and shows the sky. */
export function makeWater(shared: Shared) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], kind: number[] = [];
  for (const r of RIVERS) { let run = 0; const n = r.line.length, o = pos.length / 3; for (let i = 0; i < n; i++) { if (i) run += Math.hypot(r.line[i][0] - r.line[i - 1][0], r.line[i][1] - r.line[i - 1][1]); for (const [s, a] of [[-1, r.l], [1, r.r]] as const) { pos.push(a[i * 2], WATER_Y, a[i * 2 + 1]); uv.push(s * r.w, run); kind.push(r.w); } if (i) { const b = o + i * 2; idx.push(b - 2, b, b - 1, b - 1, b, b + 1); } } }
  { const o = pos.length / 3; for (const [x, z] of [[-900, -900], [900, -900], [900, 900], [-900, 900]]) { pos.push(x, WATER_Y - 0.03, z); uv.push(0, 0); kind.push(0); } idx.push(o, o + 2, o + 1, o, o + 3, o + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRun', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aWide', new THREE.Float32BufferAttribute(kind, 1)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...shared }, vertexShader: 'attribute vec2 aRun; attribute float aWide; varying vec3 vP; varying vec2 vRun; varying float vWide; void main(){ vP=position; vRun=aRun; vWide=aWide; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }', fragmentShader: /* glsl */ `${COMMON}${OUT}
    varying vec3 vP; varying vec2 vRun; varying float vWide;
    float waveH(vec2 q, float t){ return noise(q*vec2(1.5,0.55)-vec2(0,t*0.8))*0.5+noise(q*vec2(3.4,1.5)+vec2(t*0.12,-t*1.25)+7.0)*0.32+noise(q*vec2(7.5,4.0)-vec2(t*0.2,t*1.9))*0.18; }
    void main(){ float px=length(fwidth(vP.xz)), t=uTime*uMotion, river=step(0.01,vWide); vec2 q=mix(vP.xz*0.55,vRun,river); float edge=mix(9.0,vWide-abs(vRun.x),river); vec4 S=sheet(vP.xz,px);
      // paper: three strips of card, the lighter the nearer to the bank, with a cut wave that travels
      float saw=abs(fract(q.y*0.22-t*0.09)-0.5)*2.0, a=edge+(saw-0.5)*0.34; vec3 deep=vec3(0.135,0.255,0.275), mid=vec3(0.195,0.340,0.355), pale=vec3(0.31,0.47,0.485); float w=px*0.7+0.004; vec3 card=mix(pale,mid,smoothstep(0.30-w,0.30+w,a)); card=mix(card,deep,smoothstep(0.78-w,0.78+w,a+(saw-0.5)*0.2)); float cutl=smoothstep(0.05+w,0.0,abs(a-0.30))+smoothstep(0.05+w,0.0,abs(a+(saw-0.5)*0.2-0.78)); card*=1.0+S.r*uGrain*0.14; card+=0.10*cutl*uCut; if(river<0.5){ float b=sin((vP.x*0.5+vP.z)*0.35+noise(vP.xz*0.07)*4.0-t*0.25); card=mix(deep*1.15,mid,smoothstep(0.55-px*0.2,0.55+px*0.2,b)*0.6); card*=1.0+S.r*uGrain*0.1; }
      // water
      float e=0.06, fine=1.0-smoothstep(0.12,0.8,px), h=waveH(q,t), hx=waveH(q+vec2(e,0),t)-h, hy=waveH(q+vec2(0,e),t)-h; vec2 sl=vec2(hx,hy)/e*0.13*fine; vec3 silt=vec3(0.135,0.185,0.155), body=mix(vec3(0.20,0.225,0.165),mix(vec3(0.05,0.115,0.125),silt,0.35),smoothstep(0.0,0.95,edge)); float foam=smoothstep(0.62,0.80,noise(vec2(q.x*5.0,q.y*1.3-t*0.6))+0.45*smoothstep(0.30,0.0,edge)-0.1); body=mix(body,vec3(0.62,0.64,0.56),foam*0.5*smoothstep(0.55,0.05,edge)*fine);
      vec3 c=mix(card,body,uWater); vec3 N=normalize(vec3(S.g*uRelief*0.4*(1.0-uWater)+sl.x*uWater,1.0,S.b*uRelief*0.4*(1.0-uWater)+sl.y*uWater)); float s=sunlight(vP,vec3(0,1,0)); vec3 o=lit(c,N,vP,mix(0.9,0.12,uWater),0.0,s);
      oCol=vec4(o,1.0); oNor=vec4(normalize((viewMatrix*vec4(N,0.0)).xyz)*0.5+0.5,0.3); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}
