/**
 * Smoke, dust, fire, flashes, tracers, scraps, and the marks a fight leaves on the ground. A puff is written once, with the moment it is
 * born; the graphics card does the rest. So a hundred fires cost the processor nothing, and any moment of a fight can be shown again.
 */
import * as THREE from 'three';
import { COMMON, type Shared } from './glsl';
import { lin } from './look';

export const PUFF = { smoke: 0, dust: 1, fire: 2, flash: 3, scrap: 4, tracer: 5, ember: 6 } as const;
export type PuffKind = keyof typeof PUFF;
export const MARK = { scorch: 0, crater: 1, side: 2, tracks: 3 } as const;
export type P3 = [number, number, number];
export interface Puff { at: P3; born: number; vel?: P3; life: number; size: [number, number]; kind: PuffKind; seed?: number; colour?: string; /** Comes again after so many seconds (0: once in a round). */ every?: number }
export interface Mark { at: P3; r: number; born: number; life: number; kind: keyof typeof MARK; colour?: string; turn?: number }

const HEAD = /* glsl */ `attribute vec4 iA, iB, iC, iD; uniform float uTime, uRound, uMotion; uniform vec3 uWind; varying vec2 vUv; varying vec3 vP; varying float vAge, vSize; flat varying vec4 vC, vD;
bool gone(){ float every=iD.w>0.0?iD.w:uRound, age=mod(uTime-iA.w,every); vAge=age/iB.w; vUv=position.xy; vC=iC; vD=iD; if(iB.w<=0.0||vAge>=1.0){ gl_Position=vec4(2,2,2,1); return true; } return false; }
vec3 where(float age, float a){ int k=int(iC.z+0.5); vec3 v=iB.xyz; if(k==4||k==6) return vec3(iA.xyz+v*age+vec3(0,-4.6*age*age,0)+uWind*age*0.15); if(k==5||k==3) return iA.xyz+v*age; float d=k==1?2.2:1.0; vec3 p=iA.xyz+v*(1.0-exp(-d*age))/d; p+=uWind*(k==1?0.35:1.0)*age*smoothstep(0.0,0.6,a); float s=iC.w*40.0; p.x+=sin(age*1.3+s)*0.10*a*iC.y; p.z+=cos(age*1.1+s*1.7)*0.10*a*iC.y; return p; }`;
const SHAPE = /* glsl */ `
/** How thick the puff is here, and how it bulges. */
float puff(vec2 uv, float seed, float a, float soft, out vec3 n){ float r=length(uv); vec2 q=uv*1.35+seed*vec2(37.0,71.0); float torn=fbm(q*1.5+a*0.7)*0.62+noise(q*4.6-a)*0.16; float ang=atan(uv.y,uv.x), cutw=0.10*noise(vec2(floor(ang*2.2+seed*20.0),seed*9.0)); float body=1.0-r-(torn-0.32)*mix(0.62,0.85,soft)-cutw*(1.0-soft);
  float e=0.08, tx=fbm((q+vec2(e,0))*1.5+a*0.7)*0.62-fbm(q*1.5+a*0.7)*0.62, ty=fbm((q+vec2(0,e))*1.5+a*0.7)*0.62-fbm(q*1.5+a*0.7)*0.62; n=normalize(vec3(uv*0.95-vec2(tx,ty)/e*0.55,sqrt(max(0.05,1.0-r*r)))); return body; }`;
/** Where smoke and marks are written to. */
export interface Air { puff(...p: Puff[]): void; mark(...m: Mark[]): void }
export class Fx {
  readonly puffs: THREE.Mesh; readonly shade: THREE.Mesh; readonly marks: THREE.Mesh; count = 0;
  private list: Puff[] = []; private spots: Mark[] = [];
  private u: Record<string, THREE.IUniform>;
  constructor(shared: Shared, own: { tDepth: THREE.IUniform; uInv: THREE.IUniform; uSize: THREE.IUniform; tNormal: THREE.IUniform }, round: number) {
    this.u = { ...shared, ...own, uRound: { value: round }, uWind: { value: new THREE.Vector3(0.42, 0.1, 0.16) }, uSmoke: { value: 1 } };
    const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      vertexShader: `${HEAD} void main(){ if(gone()) return; float age=vAge*iB.w; int k=int(iC.z+0.5); vec3 c=(modelMatrix*vec4(where(age,vAge),1.0)).xyz; float grow=k==4||k==5||k==6?1.0:k==3?(0.5+0.5*sqrt(vAge)):sqrt(vAge); float s=mix(iC.x,iC.y,grow); vSize=s; vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]), Z=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
        if(k==5||k==6){ vec3 v=k==5?normalize(iB.xyz):normalize(iB.xyz+vec3(0,-9.2*age,0)+0.001), w=normalize(cross(v,Z)); float l=k==5?iC.y:iC.y*(1.0-vAge*0.6); vP=c+v*position.y*l+w*position.x*iC.x; }
        else if(k==4){ vec3 ax=normalize(fract(iC.w*vec3(17.3,91.7,53.1))-0.5); float an=age*(6.0+iC.w*9.0)+iC.w*30.0, cs=cos(an), sn=sin(an); vec3 q=vec3(position.x*iC.x,position.y*iC.y,0.0); q=q*cs+cross(ax,q)*sn+ax*dot(ax,q)*(1.0-cs); vP=c+q; }
        else { float an=iC.w*6.283+(k==0?vAge*0.5*(iC.w-0.5):0.0), cs=cos(an), sn=sin(an); vP=c+(X*position.x+Y*position.y)*s; vUv=mat2(cs,sn,-sn,cs)*position.xy; }
        if(k==4||k==5||k==6) vP=c+mat3(modelMatrix)*(vP-c);
        gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }`,
      fragmentShader: `${COMMON}${SHAPE} out vec4 o; uniform sampler2D tDepth; uniform mat4 uInv; uniform vec2 uSize; uniform float uSmoke; varying vec2 vUv; varying vec3 vP; varying float vAge, vSize; flat varying vec4 vC, vD;
        void main(){ int k=int(vC.z+0.5); vec2 sc=gl_FragCoord.xy/uSize; float z=texture(tDepth,sc).r; vec4 h=uInv*vec4(sc*2.0-1.0,z*2.0-1.0,1.0); float room=length(h.xyz/h.w-uEye)-length(vP-uEye); float in2=smoothstep(0.0,mix(0.10,0.55,uSmoke)*min(vSize,1.6),room+0.05); if(room<-0.03&&k>2&&!(k==3&&vSize>3.0)) discard;
          if(k==3){ float r=length(vUv), a=atan(vUv.y,vUv.x), star=pow(max(0.0,1.0-r),2.0)+0.55*pow(max(0.0,1.0-r*(1.4+1.1*abs(sin(a*3.0+vC.w*20.0)))),1.5); float f=star*(1.0-vAge)*(1.0-vAge); o=vec4(mix(vec3(4.2,2.0,0.42),vec3(9.0,7.6,4.6),smoothstep(0.42,0.0,r))*f,f*0.5); return; }
          if(k==5){ float f=(1.0-abs(vUv.x))*smoothstep(-1.0,0.9,vUv.y); o=vec4(vec3(9.0,4.6,1.5)*f,0.0); return; } if(k==6){ float f=(1.0-length(vUv))*(1.0-vAge); o=vec4(vec3(7.0,2.2,0.4)*max(f,0.0),0.0); return; }
          if(k==4){ vec3 N=normalize(cross(dFdx(vP),dFdy(vP))); if(dot(N,uEye-vP)<0.0) N=-N; o=vec4(lit(vD.rgb,N,vP,0.9,0.0,1.0),1.0); return; }
          vec3 n; float soft=k==2?max(uSmoke,0.35):uSmoke, b=puff(vUv,vC.w,vAge,soft,n); vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]), Z=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); vec3 N=normalize(X*n.x+Y*n.y+Z*n.z); 
          if(k==2){ float hot=smoothstep(0.02,0.75,b)*(1.0-vAge*0.75), al=smoothstep(0.0,mix(0.05,0.35,soft),b)*(1.0-smoothstep(0.45,1.0,vAge)); vec3 f=mix(vec3(0.95,0.21,0.012),vec3(1.75,1.12,0.20),hot); o=vec4(f*al,al*0.75)*in2; return; }
          float thin=k==1?0.62:1.0, al=smoothstep(0.0,mix(0.03,0.62,soft),b); float fade=mix(1.0-smoothstep(0.72,1.0,vAge),pow(1.0-vAge,1.25),soft)*smoothstep(0.0,0.06,vAge); al*=fade*mix(0.95,0.72,soft)*thin; if(al<0.004) discard;
          float s=sunlight(vP,vec3(0,1,0)), nl=dot(N,uSun)*0.5+0.5; float tone=mix(0.42+0.42*step(0.62,nl),nl*nl*1.15+0.06,smoothstep(0.0,0.5,soft)); vec3 c=mix(vD.rgb*0.72+vec3(0.10,0.093,0.083),vD.rgb,smoothstep(0.0,0.5,soft)); vec3 col=c*(uSunCol*tone*1.02*mix(0.35,1.0,s)+mix(uHor,uUp,0.5+0.5*N.y)*1.15); vec4 S=sheet(vUv*vSize*0.7+vC.w*9.0,0.004*vSize); col*=1.0+S.r*uGrain*0.14*(1.0-soft*0.7); col+=vec3(0.10)*(1.0-soft)*smoothstep(0.07,0.03,b)*uSunCol*c; for(int i=0;i<uLamps;i++){ vec3 l=uLampP[i].xyz-vP; float q=clamp(1.0-length(l)/uLampP[i].w,0.0,1.0); col+=c*uLampC[i].rgb*q*q*0.7; } o=vec4(col*al,al)*in2; }` });
    this.puffs = new THREE.Mesh(new THREE.InstancedBufferGeometry(), mat); this.puffs.frustumCulled = false;
    const sm = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: this.u, vertexShader: `${HEAD} varying float vZ; void main(){ if(gone()) return; int k=int(iC.z+0.5); if(k==2||k==3||k>4||k==4){ gl_Position=vec4(2,2,2,1); return; } vec3 c=(modelMatrix*vec4(where(vAge*iB.w,vAge),1.0)).xyz; float s=mix(iC.x,iC.y,sqrt(vAge)); vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vP=c+(X*position.x+Y*position.y)*s; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); vZ=gl_Position.z*0.5+0.5; }`,
      fragmentShader: `precision highp float; float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); } layout(location=0) out vec4 o; varying float vZ,vAge; varying vec2 vUv; flat varying vec4 vC; void main(){ float d=(1.0-length(vUv)-0.4*noise(vUv*2.6+vC.w*50.0))*1.5*(1.0-vAge)*(vC.z>0.5?0.35:0.62); if(d<hash(gl_FragCoord.xy+vC.w*91.0)) discard; o=vec4(vZ,0,0,1); }` });
    this.shade = new THREE.Mesh(this.puffs.geometry, sm); this.shade.frustumCulled = false;
    // marks lie on whatever ground is there: they are laid over the finished picture by its depth
    const mm = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendEquation: THREE.AddEquation,
      vertexShader: 'attribute vec4 iA,iB,iD; uniform float uTime,uRound; varying float vShow; flat varying vec4 vA,vB,vD; void main(){ float age=iB.y>=uRound?uRound*0.5:mod(uTime-iA.w,uRound); vShow=smoothstep(0.0,0.12,age)*(1.0-smoothstep(iB.y*0.7,iB.y,age)); vA=vec4((modelMatrix*vec4(iA.xyz,1.0)).xyz,iA.w); vB=iB; vD=iD; vec3 p=vA.xyz+vec3(position.x,0.0,position.y)*iB.x*1.25; gl_Position=vShow<=0.0?vec4(2,2,2,1):projectionMatrix*viewMatrix*vec4(p,1.0); }',
      fragmentShader: `${COMMON} out vec4 o; uniform sampler2D tDepth, tNormal; uniform mat4 uInv; uniform vec2 uSize; varying float vShow; flat varying vec4 vA,vB,vD;
        void main(){ vec2 sc=gl_FragCoord.xy/uSize; float z=texture(tDepth,sc).r, id=texture(tNormal,sc).a; vec4 h=uInv*vec4(sc*2.0-1.0,z*2.0-1.0,1.0); vec3 P=h.xyz/h.w; vec2 q=(P.xz-vA.xz)/vB.x; float r=length(q), k=vB.z; if(r>1.25||abs(P.y-vA.y)>0.55||id>0.27) discard; float sd=fract(vA.w*3.7+vB.x*1.9), t=fbm(q*2.6+sd*50.0), a=atan(q.y,q.x); vec3 m=vec3(1);
          if(k<1.5){ float ray=noise(vec2(a*5.0+sd*40.0,r*1.2)); float burn=smoothstep(1.02,0.15,r+(t-0.5)*0.75+(ray-0.5)*0.35); m=mix(vec3(1),vec3(0.13,0.105,0.09),burn*0.93); float ash=smoothstep(0.62,0.95,noise(q*9.0+sd*9.0))*burn; m=mix(m,vec3(0.42,0.39,0.36),ash*0.45); if(k>0.5){ float cr=0.40, w=(t-0.5)*0.10, d=r-cr+w, lip=smoothstep(0.16,0.0,abs(d)); vec2 n=normalize(q+1e-4); float face=dot(n,normalize(uSun.xz)); m*=1.0+lip*face*(d>0.0?0.9:-0.9)*0.8; m*=mix(0.45,1.0,smoothstep(-0.30,0.02,d)); m+=vec3(0.30,0.24,0.17)*lip*max(face,0.0)*0.5; } }
          else if(k<2.5){ vec2 s=abs(q); float box=max(s.x,s.y), px=fwidth(box); float line=smoothstep(0.80-px,0.80,box)*(1.0-smoothstep(0.88,0.88+px,box)); vec2 cn=smoothstep(vec2(0.42),vec2(0.45),s); line*=max(cn.x*cn.y,0.0)+0.0; m=mix(vec3(1),vD.rgb*1.7,line*0.9); }
          else { float c=cos(vB.w), s=sin(vB.w); vec2 p=vec2(q.x*c+q.y*s,-q.x*s+q.y*c); float l=smoothstep(0.045,0.02,abs(abs(p.x)-0.10))*(1.0-smoothstep(0.8,1.0,abs(p.y))); m=mix(vec3(1),vec3(0.66,0.60,0.54),l*(0.6+0.4*step(0.5,fract(p.y*22.0)))); }
          o=vec4(mix(vec3(1),m,vShow),1.0); }` });
    this.marks = new THREE.Mesh(new THREE.InstancedBufferGeometry(), mm); this.marks.frustumCulled = false;
  }
  set(smoke: number) { this.u.uSmoke.value = smoke; }
  /** The meshes follow the piece of ground they were made on. */
  follow(m: THREE.Matrix4) { for (const o of [this.puffs, this.shade, this.marks]) { o.matrixAutoUpdate = false; o.matrix.copy(m); o.matrixWorldNeedsUpdate = true; } }
  dispose() { for (const o of [this.puffs, this.shade, this.marks]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }
  /** Lay everything on a curved ground: `fall` says how far it lies below the flat one. */
  bend(fall: (x: number, z: number) => number) { for (const p of [...this.list, ...this.spots]) p.at = [p.at[0], p.at[1] - fall(p.at[0], p.at[2]), p.at[2]]; }
  puff(...p: Puff[]) { this.list.push(...p); }
  mark(...m: Mark[]) { this.spots.push(...m); }
  clear() { this.list = []; this.spots = []; }
  /** Write everything to the graphics card, far things first (we always look from the south). */
  seal() {
    const l = [...this.list].sort((a, b) => a.at[2] - b.at[2]), n = l.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4), Cc = new Float32Array(n * 4), D = new Float32Array(n * 4); this.count = n;
    l.forEach((p, i) => { const c = lin(p.colour ?? '#8a8580'); A.set([...p.at, p.born], i * 4); B.set([...(p.vel ?? [0, 0, 0]), p.life], i * 4); Cc.set([p.size[0], p.size[1], PUFF[p.kind], p.seed ?? (i * 0.61803) % 1], i * 4); D.set([c.r, c.g, c.b, p.every ?? 0], i * 4); });
    const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; }, at = (g: THREE.InstancedBufferGeometry, k: string, v: Float32Array) => g.setAttribute(k, new THREE.InstancedBufferAttribute(v, 4));
    const g = quad(); at(g, 'iA', A); at(g, 'iB', B); at(g, 'iC', Cc); at(g, 'iD', D); g.instanceCount = n; this.puffs.geometry.dispose(); this.puffs.geometry = this.shade.geometry = g; this.puffs.visible = this.shade.visible = n > 0;
    const s = this.spots, m = s.length, a = new Float32Array(m * 4), b = new Float32Array(m * 4), d = new Float32Array(m * 4); s.forEach((k, i) => { const c = lin(k.colour ?? '#ffffff'); a.set([...k.at, k.born], i * 4); b.set([k.r, k.life, MARK[k.kind], k.turn ?? 0], i * 4); d.set([c.r, c.g, c.b, 0], i * 4); }); const h = quad(); at(h, 'iA', a); at(h, 'iB', b); at(h, 'iD', d); h.instanceCount = m; this.marks.geometry.dispose(); this.marks.geometry = h; this.marks.visible = m > 0;
  }
}

/* -- what things give off: every fight and chimney is made of these ------------------------------------------------------------- */
const rnd = (() => { let s = 4711; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })(), R = (a: number, b: number) => a + rnd() * (b - a);
/** A chimney or a fire that goes on: puffs that come again and again. `from`/`to`: only between these moments of the round. */
export function plume(fx: Air, at: P3, o: { rate?: number; life?: number; size?: [number, number]; colour?: string; up?: number; from?: number; to?: number; round?: number; kind?: PuffKind; spread?: number } = {}) {
  const life = o.life ?? 5, rate = o.rate ?? 4, once = o.from !== undefined, span = once ? o.to! - o.from! : Math.max(life, 1) * 1.0, n = Math.round(span * rate), w = o.spread ?? 0.06;
  for (let i = 0; i < n; i++) fx.puff({ at: [at[0] + R(-w, w), at[1], at[2] + R(-w, w)], born: (once ? o.from! : 0) + (i / n) * span + R(0, 0.1), every: once ? 0 : span + 0.0001, vel: [R(-0.08, 0.08), (o.up ?? 1.1) * R(0.8, 1.2), R(-0.08, 0.08)], life: life * R(0.8, 1) * 0.999, size: [(o.size?.[0] ?? 0.16) * R(0.8, 1.2), (o.size?.[1] ?? 0.9) * R(0.8, 1.25)], kind: o.kind ?? 'smoke', colour: o.colour });
}
/** A gun fires: flash, smoke from the muzzle, dust kicked up below. */
export function shot(fx: Air, at: P3, heading: number, t: number, size = 1, ground = at[1] - 0.5) { const d: P3 = [Math.sin(heading), 0, -Math.cos(heading)]; fx.puff({ at, born: t, vel: [d[0], 0, d[2]], life: 0.11, size: [0.5 * size, 1 * size], kind: 'flash' }); for (let i = 0; i < 4; i++) fx.puff({ at: [at[0] + d[0] * i * 0.12, at[1], at[2] + d[2] * i * 0.12], born: t + 0.02, vel: [d[0] * R(1, 3) * size, R(0.1, 0.5), d[2] * R(1, 3) * size], life: R(0.8, 1.5), size: [0.12 * size, R(0.45, 0.7) * size], kind: 'smoke', colour: '#cfc6b4' }); for (let i = 0; i < 6; i++) { const a = heading + R(-1.3, 1.3); fx.puff({ at: [at[0] + d[0] * 0.2, ground + 0.08, at[2] + d[2] * 0.2], born: t + 0.03, vel: [Math.sin(a) * R(0.8, 2.2) * size, R(0.1, 0.4), -Math.cos(a) * R(0.8, 2.2) * size], life: R(0.9, 1.8), size: [0.15 * size, R(0.5, 0.9) * size], kind: 'dust', colour: '#c9ab7c' }); } }
/** A bright line from one place to another. */
export function tracer(fx: Air, a: P3, b: P3, t: number, speed = 26, size = 1) { const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); fx.puff({ at: a, born: t, vel: [((b[0] - a[0]) / d) * speed, ((b[1] - a[1]) / d) * speed, ((b[2] - a[2]) / d) * speed], life: d / speed, size: [0.026 * size, 0.42 * size], kind: 'tracer' }); return t + d / speed; }
/** Something bursts: flash, fire, a fountain of earth and scraps, dust that rolls out, smoke that stays, a mark on the ground. */
export function burst(fx: Air, at: P3, t: number, size = 1, o: { fire?: boolean; mark?: 'scorch' | 'crater' | null; stay?: number; dust?: string; scraps?: string[] } = {}) {
  const [x, y, z] = at, dust = o.dust ?? '#bfa071'; fx.puff({ at: [x, y + 0.3 * size, z], born: t, life: 0.16, size: [0.9 * size, 2.2 * size], kind: 'flash' });
  if (o.fire !== false) for (let i = 0; i < 9; i++) fx.puff({ at: [x + R(-0.2, 0.2) * size, y + 0.2 * size, z + R(-0.2, 0.2) * size], born: t + R(0, 0.08), vel: [R(-1.3, 1.3) * size, R(0.8, 3) * size, R(-1.3, 1.3) * size], life: R(0.35, 0.75), size: [0.25 * size, R(0.6, 1) * size], kind: 'fire' });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + R(0, 0.4); fx.puff({ at: [x, y + 0.12, z], born: t + 0.03, vel: [Math.cos(a) * R(1.6, 3.4) * size, R(0.15, 0.7) * size, Math.sin(a) * R(1.6, 3.4) * size], life: R(1.6, 3.2), size: [0.25 * size, R(0.8, 1.4) * size], kind: 'dust', colour: dust }); }
  for (let i = 0; i < 7; i++) fx.puff({ at: [x + R(-0.1, 0.1), y + 0.1, z + R(-0.1, 0.1)], born: t + 0.02, vel: [R(-0.5, 0.5) * size, R(2.2, 5) * size, R(-0.5, 0.5) * size], life: R(1.2, 2.2), size: [0.2 * size, R(0.5, 0.9) * size], kind: 'dust', colour: '#8f7450' });
  for (let i = 0; i < 9; i++) fx.puff({ at: [x + R(-0.2, 0.2) * size, y + 0.4 * size, z + R(-0.2, 0.2) * size], born: t + 0.12 + R(0, 0.3), vel: [R(-0.4, 0.4) * size, R(1, 2.4) * size, R(-0.4, 0.4) * size], life: R(2.4, 4.2), size: [0.35 * size, R(1, 1.7) * size], kind: 'smoke', colour: '#4c4742' });
  for (let i = 0; i < 22; i++) { const a = R(0, 6.28), v = R(1, 3.6) * Math.sqrt(size); fx.puff({ at: [x, y + 0.1, z], born: t, vel: [Math.cos(a) * v, R(2.4, 5.6) * Math.sqrt(size), Math.sin(a) * v], life: R(0.75, 1.25), size: [R(0.02, 0.075) * size, R(0.03, 0.10) * size], kind: 'scrap', colour: (o.scraps ?? ['#6b563c', '#3a332c', '#b59a6c'])[i % 3] }); }
  for (let i = 0; i < 12; i++) { const a = R(0, 6.28), v = R(1.5, 5) * Math.sqrt(size); fx.puff({ at: [x, y + 0.2, z], born: t, vel: [Math.cos(a) * v, R(2, 6) * Math.sqrt(size), Math.sin(a) * v], life: R(0.5, 1.1), size: [0.022, 0.09], kind: 'ember' }); }
  if (o.mark !== null) fx.mark({ at: [x, y, z], r: 1.25 * size, born: t, life: o.stay ?? 24, kind: o.mark ?? 'crater' });
}
/** A wreck burns: flames, then thick smoke, thinner and thinner. */
export function burn(fx: Air, at: P3, from: number, to: number, size = 1) { plume(fx, at, { from, to: from + (to - from) * 0.62, rate: 9, life: 0.7, size: [0.22 * size, 0.42 * size], up: 1.5, kind: 'fire', spread: 0.28 * size }); plume(fx, [at[0], at[1] + 0.3 * size, at[2]], { from, to: from + (to - from) * 0.7, rate: 6, life: 5, size: [0.26 * size, 1.5 * size], up: 1.25, colour: '#2f2b28', spread: 0.18 * size }); plume(fx, at, { from: from + (to - from) * 0.7, to, rate: 3, life: 4, size: [0.15 * size, 0.9 * size], up: 0.9, colour: '#6f6961', spread: 0.15 * size }); }
