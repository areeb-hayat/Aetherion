/**
 * Draws every piece of the living map: one material, one light, one call for all of a kind. What an instance does (drive, walk, turn its
 * turret, burn, be built) is a few numbers; the graphics card does the moving.
 */
import * as THREE from 'three';
import { COMMON, type Shared } from './glsl';
import { FLAGS, ROUNDS } from './flags';
import { COATS, SIDES, type Side } from './look';
import { PIECES, type PieceId } from './pieces';

/** One thing on the map. */
export interface Put {
  x: number; y: number; z: number; /** 1 is the size in the table. */ size?: number; /** Radians, 0 north, clockwise. */ heading?: number; pitch?: number; roll?: number; seed?: number;
  /** How far it has gone (turns wheels, tracks and legs). */ gone?: number; /** Turret, or how a soldier stands: 0 up, 1 kneeling. */ turn?: number; /** 0 to 1, just fired. */ kick?: number; /** 0 to 1: legs, rotors, machines at work. */ work?: number;
  /** 0 to 1. */ built?: number; /** 0 to 1. */ hurt?: number; side?: Side;
}
export const FLOATS = 16;
/** One thing as the numbers the graphics card reads. */
export function writePut(d: Float32Array, n: number, id: PieceId, p: Put) { const k = PIECES[id], o = n * FLOATS, s = k.scale * (p.size ?? 1); d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = s; d[o + 4] = p.heading ?? 0; d[o + 5] = p.pitch ?? 0; d[o + 6] = p.roll ?? 0; d[o + 7] = p.seed ?? 0; d[o + 8] = p.gone ?? 0; d[o + 9] = p.turn ?? 0; d[o + 10] = p.kick ?? 0; d[o + 11] = p.work ?? 1; d[o + 12] = p.built === undefined || p.built >= 1 ? 99 : p.built * k.height(); d[o + 13] = p.hurt ?? 0; d[o + 14] = p.side ?? 0; d[o + 15] = 0; }
/** The movement of one point, the same for the picture and for the shadow. */
const MOVE = /* glsl */ `
attribute vec4 aCol, aRig; attribute vec2 aAux; attribute vec4 i0, i1, i2, i3;
uniform float uTime, uMotion, uFlat; varying vec3 vP, vN, vL, vLN; varying vec4 vCol; flat varying vec4 vI, vJ; varying vec2 vAux;
mat3 rX(float a){ float c=cos(a), s=sin(a); return mat3(1,0,0, 0,c,s, 0,-s,c); } mat3 rY(float a){ float c=cos(a), s=sin(a); return mat3(c,0,-s, 0,1,0, s,0,c); } mat3 rZ(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0, -s,c,0, 0,0,1); }
float hsh(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
void place(){
  vec3 p=position, n=normal, o=aRig.yzw; int k=int(aRig.x+0.5); float seed=i1.w, t=uTime+seed*37.0, gone=i2.x, turn=i2.y, kick=i2.z, work=i2.w; vL=p; vLN=n;
  if(k==1){ mat3 m=rX(-gone/max(aAux.x,0.01)); p=m*(p-o)+o; n=m*n; }
  else if(k==2){ mat3 m=rY(t*aAux.x*work); p=m*(p-o)+o; n=m*n; }
  else if(k==3){ mat3 m=rY(-turn); p=m*(p-o)+o; n=m*n; }
  else if(k==4){ p.z+=kick*aAux.x; mat3 e=rX(aAux.y); vec3 h=vec3(o.x,p.y*0.0+o.y,o.z); p=e*(p-h)+h; n=e*n; mat3 m=rY(-turn); p=m*(p-vec3(o.x,0,o.z))+vec3(o.x,0,o.z); n=m*n; }
  else if(k==5){ mat3 m=rX(sin(t*1.5)*aAux.x*work); p=m*(p-o)+o; n=m*n; }
  else if(k==6){ mat3 m=rX(t*1.5*aAux.x*work+aAux.y); p=m*(p-o)+o; n=m*n; }
  else if(k==8||k==9){ float ph=gone*2.6+aAux.x*1.5708, a=sin(ph)*0.62*work*(1.0-turn), b=max(0.0,-cos(ph))*0.95*work*(1.0-turn); a=mix(a,aAux.x>0.0?1.45:-0.15,turn); b=mix(b,1.5,turn); if(k==9){ mat3 m=rX(-b); vec3 q=vec3(o.x,aAux.y,o.z); p=m*(p-q)+q; n=m*n; } mat3 m=rX(a); p=m*(p-o)+o; n=m*n; p.y-=turn*0.40; }
  else if(k==10){ float ph=gone*2.6; mat3 m=rX(-0.10*work-0.12*turn+kick*0.10); p=m*(p-o)+o; n=m*n; p.y+=abs(sin(ph))*0.045*work-turn*0.40; }
  else if(k==11){ p.y+=sin(t*1.5)*aAux.x*work; }
  else if(k==13){ mat3 m=rZ(t*aAux.x*work); p=m*(p-o)+o; n=m*n; }
  else if(k==14){ float d=length(p.xz-o.xz), a=sin(uTime*5.0*uMotion-d*3.2+seed*9.0)*0.16*d; p.z+=a; p.y-=d*0.10; n=normalize(n+vec3(cos(uTime*5.0*uMotion-d*3.2+seed*9.0)*0.35,0,0)); }
  else if(k==15){ mat3 m=rY(sin(t*0.23)*1.1*work+aAux.x); p=m*(p-o)+o; n=m*n; }
  float hurt=i3.y; if(hurt>0.0&&uFlat<0.5){ vec3 q=floor(position*1.7); p+=(vec3(hsh(q),hsh(q+3.0),hsh(q+7.0))-vec3(0.5,0.85,0.5))*hurt*vec3(0.22,0.38,0.22)*smoothstep(0.1,1.5,p.y); }
  mat3 M=rY(-i1.x)*rX(i1.y)*rZ(i1.z); vP=(modelMatrix*vec4(M*(p*i0.w)+i0.xyz,1.0)).xyz; vN=mat3(modelMatrix)*(M*n); vCol=aCol; vI=vec4(i3.xyz,i1.w); vJ=vec4(work,i0.w,i0.y,gone); vAux=aAux; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0);
}`;
/** Burnt away, or not built yet. */
const GONE = /* glsl */ `
float n3v(vec3 p){ return (noise(p.xy)+noise(p.yz+5.0)+noise(p.zx+9.0))/3.0; }
float burnt(vec3 l, float hurt){ return hurt>0.0?n3v(l*1.25+vI.w*19.0)+0.18*(n3v(l*5.0)-0.5)-(1.0-hurt*0.62):-1.0; }`;
const FRAG = /* glsl */ `
${COMMON}
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oNor;
uniform vec3 uSides[${SIDES.length}], uCoats[${COATS.length}]; uniform highp sampler2DArray tFlags, tRounds;
varying vec3 vP, vN, vL, vLN; varying vec4 vCol; flat varying vec4 vI, vJ; varying vec2 vAux;
${GONE}
void main(){
  if(vL.y>vI.x) discard; float hurt=vI.y, b=burnt(vL,hurt); if(b>0.0&&vCol.a!=2.0) discard;
  vec3 N=normalize(vN), F=normalize(cross(dFdx(vP),dFdy(vP))); if(dot(F,uEye-vP)<0.0) F=-F; if(dot(N,uEye-vP)<0.0) N=-N; int m=int(vCol.a+0.5); N=normalize(mix(N,F,m==11?0.0:uFacet)); vec3 c=vCol.rgb, glow=vec3(0); float px=length(fwidth(vL)), rough=0.82, metal=0.0, paper=1.0, h=vI.w;
  vec3 a=abs(vLN); vec2 q=a.y>a.x&&a.y>a.z?vL.xz:a.x>a.z?vL.zy:vL.xy; vec4 S=sheet(q*vJ.y*1.6+h*7.0,px*vJ.y*1.6); vec3 T=normalize(cross(N,abs(N.y)>0.9?vec3(1,0,0):vec3(0,1,0))), B=cross(N,T);
  if(m==6){ float f=abs(dot(normalize(vN),normalize(uEye-vP))); if(f<0.16+0.42*noise(vP.xz*7.0+vP.y*6.0+h*50.0)*(1.0-smoothstep(0.03,0.12,px*vJ.y))) discard; }
  if(m==0||m==8) c*=uCoats[int(vI.z+0.5)];
  if(m==5){ c=uSides[int(vI.z+0.5)]; } else if(m==12){ c=texture(tFlags,vec3(clamp(vCol.rg,0.01,0.99),floor(vI.z+0.5))).rgb*0.86; } else if(m==13){ vec4 r=texture(tRounds,vec3(vCol.rg,floor(vI.z+0.5))); if(r.a<0.5||vI.z<0.5) discard; c=r.rgb/max(r.a,0.01)*0.62+0.02; }
  else if(m==1){ metal=1.0; rough=0.42; paper=0.6; } else if(m==2){ rough=0.95; paper=0.7; } else if(m==3){ rough=0.12; metal=0.2; paper=0.25; }
  else if(m==4){ rough=0.4; paper=0.2; float on=step(0.30,hash(floor(vL.xz*0.7+vL.y*0.31)+h*31.0)); glow=vCol.rgb*uNight*on*1.9*(1.0-step(0.02,hurt)); c=mix(c*0.35,vec3(0.055,0.075,0.09),0.75-0.25*uNight); rough=0.18; metal=0.15; }
  // the glass of new towers: the sky in it by day, a pane here and there tilted to the light; windows lit by night
  else if(m==14){ vec2 w=vec2(dot(vL,normalize(vec3(vLN.z,0.0,-vLN.x)+1e-4)),vL.y)*vec2(0.95,0.36); float r=hash(floor(w)+h*17.0), up=clamp(vL.y/46.0,0.0,1.0); c*=(0.46+0.34*up+0.22*step(0.72,r)-0.12*step(r,0.25))*(1.0-0.62*uNight); glow=mix(vec3(1.0,0.72,0.36),vCol.rgb*1.5,step(0.62,hash(floor(w)+3.0)))*uNight*step(0.5,r)*0.72; rough=0.1; metal=0.25; paper=0.25; }
  else if(m==6){ rough=0.95; c*=0.82+0.36*hash(vec2(h*91.0,3.0)); c*=mix(0.62,1.12,smoothstep(0.0,2.6,vL.y))*(0.86+0.28*noise(vP.xz*5.0+vP.y*4.0)); } else if(m==11){ rough=0.9; c*=0.8+0.36*hash(vec2(h*91.0,3.0)); }
  else if(m==7){ glow=vCol.rgb*(1.2+2.2*uNight)*vJ.x*(0.8+0.2*sin(uTime*9.0+h*40.0)); }
  else if(m==9){ float run=vAux.x-vJ.w/max(vJ.y,0.01), f=abs(fract(run*3.6)-0.5); c=mix(vec3(0.028,0.026,0.024),vec3(0.16,0.145,0.12),smoothstep(0.30,0.36,f)*(1.0-smoothstep(0.03,0.12,px))); rough=0.6; metal=0.5; paper=0.4; }
  // wear: dust from below, streaks from above, scuffs on edges
  float low=smoothstep(1.3,0.0,vL.y)*(m==6||m==4||m==14||m==7||m==11?0.0:1.0); c=mix(c,vec3(0.40,0.31,0.20),low*(0.22+0.3*uDetail)*(0.6+0.8*noise(q*2.3+h*9.0))); if(m!=6&&m!=4&&m!=14&&m!=11) c*=mix(1.0,0.80+0.34*noise(q*vec2(3.1,0.8)+h*50.0),uDetail*0.75);
  c*=1.0+S.r*uGrain*0.17*paper; c*=1.0+S.a*0.05*uGrain; vec2 fib=S.gb*uRelief*0.45*paper; N=normalize(N+T*fib.x+B*fib.y);
  if(hurt>0.0){ float char0=smoothstep(-0.34,-0.05,b); c=mix(c,vec3(0.020,0.017,0.015),clamp(char0+hurt*0.35,0.0,0.96)); float rim=smoothstep(-0.05,-0.012,b); c=mix(c,vec3(0.16,0.07,0.03),rim*0.7); glow+=vec3(1.0,0.22,0.03)*rim*hurt*(0.35+0.9*uNight)*(0.6+0.4*sin(uTime*5.0+vL.x*9.0))*vJ.x; metal*=0.3; rough=0.95; }
  if(vI.x<90.0){ float e=vI.x-vL.y; c=mix(c,vec3(0.86,0.80,0.68)*(0.8+0.2*S.r),smoothstep(0.45,0.1,e)*0.85); }
  float s=sunlight(vP,normalize(vN)); vec3 o=lit(c,N,vP,rough,metal,s)+glow; 
  oCol=vec4(o,1.0); oNor=vec4(normalize((viewMatrix*vec4(N,0.0)).xyz)*0.5+0.5,m==6||m==11?0.5:0.62+0.36*fract(h*7.13));
}`;

interface Bucket { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; data: Float32Array; buf: THREE.InstancedInterleavedBuffer; n: number; tris: number }
export class Crowd {
  readonly material: THREE.ShaderMaterial; readonly shadow: THREE.ShaderMaterial;
  private live = new Map<string, Bucket>(); private frustum = new THREE.Frustum(); private ball = new THREE.Sphere(); private far = 60; private plants: { b: Bucket; far: number; from: number; at: THREE.Vector3; r: number; home?: THREE.Object3D }[] = [];
  /** Set by the stage each frame: how near a thing must be to be drawn in full. */ near = 60;
  drawn = 0; tris = 0; /** Of what is drawn: things that belong to a side. */ units = 0;
  constructor(private scene: THREE.Scene, shared: Shared) {
    const uniforms = { ...shared, uSides: { value: SIDES }, uCoats: { value: COATS }, tFlags: { value: FLAGS }, tRounds: { value: ROUNDS }, uFlat: { value: 0 } };
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms, vertexShader: `${MOVE}\nvoid main(){ place(); }`, fragmentShader: FRAG });
    this.shadow = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms, vertexShader: `${MOVE}\nvarying float vZ; void main(){ place(); vZ=gl_Position.z*0.5+0.5; }`, fragmentShader: `precision highp float; float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); } layout(location=0) out vec4 o; varying float vZ; varying vec3 vL; varying vec4 vCol; flat varying vec4 vI; ${GONE} void main(){ if(vL.y>vI.x||burnt(vL,vI.y)>0.0&&vCol.a!=2.0) discard; o=vec4(vZ,0,0,1); }` });
  }
  private bucket(id: PieceId, lod: number, room: number, home: THREE.Object3D = this.scene): Bucket {
    const src = PIECES[id].geometry(lod), geo = new THREE.InstancedBufferGeometry(); geo.index = src.index; for (const k in src.attributes) geo.setAttribute(k, src.attributes[k]); const data = new Float32Array(room * FLOATS), buf = new THREE.InstancedInterleavedBuffer(data, FLOATS); buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 4; i++) geo.setAttribute(`i${i}`, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)); geo.instanceCount = 0;
    const mesh = new THREE.Mesh(geo, this.material); mesh.frustumCulled = false; if (!id.endsWith('Sat') && id !== 'wake') mesh.userData.shadow = this.shadow; home.add(mesh); return { mesh, geo, data, buf, n: 0, tris: src.attributes.position.count / 3 };
  }
  begin(camera: THREE.PerspectiveCamera, far: number) { this.far = far; this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); for (const b of this.live.values()) b.n = 0; this.drawn = this.tris = this.units = 0; }
  put(id: PieceId, p: Put) {
    const k = PIECES[id], r = k.reach() * k.scale * (p.size ?? 1); if ((p.size ?? 1) < 0.02) return; this.ball.center.set(p.x, p.y, p.z); this.ball.radius = r * 2.2 + 1.5; if (!this.frustum.intersectsSphere(this.ball)) return;
    const lod = this.far > this.near * (r / 1.4 + 0.3) ? 1 : 0, key = `${id}:${lod}`; let b = this.live.get(key); if (!b) this.live.set(key, (b = this.bucket(id, lod, 32)));
    if ((b.n + 1) * FLOATS > b.data.length) { const old = b; this.scene.remove(old.mesh); old.geo.dispose(); b = this.bucket(id, lod, (old.data.length / FLOATS) * 2); b.data.set(old.data); b.n = old.n; this.live.set(key, b); }
    writePut(b.data, b.n++, id, p); this.drawn++; if (p.side) this.units++; this.tris += b.tris;
  }
  end(far: number) {
    for (const b of this.live.values()) { b.geo.instanceCount = b.n; b.mesh.visible = b.n > 0; if (b.n) { b.buf.clearUpdateRanges(); b.buf.addUpdateRange(0, b.n * FLOATS); b.buf.needsUpdate = true; } }
    for (const p of this.plants) { this.ball.center.copy(p.at); if (p.home) { if (!p.home.visible) continue; this.ball.center.applyMatrix4(p.home.matrixWorld); } this.ball.radius = p.r; p.b.mesh.visible = far < p.far && far >= p.from && this.frustum.intersectsSphere(this.ball); if (p.b.mesh.visible) { this.drawn += p.b.n; this.tris += p.b.n * p.b.tris; } }
  }
  /** Things that never change (trees, stalks, houses): written once. Not drawn from farther than `far`. `home`: the piece of the world they stand on. */
  plant(id: PieceId, list: Put[], far = 1e9, lod = 0, from = 0, home?: THREE.Object3D) { if (!list.length) return; const b = this.bucket(id, lod, list.length, home); list.forEach((p, i) => writePut(b.data, i, id, p)); b.n = b.geo.instanceCount = list.length; b.buf.setUsage(THREE.StaticDrawUsage); const box = new THREE.Box3().setFromPoints(list.map((p) => new THREE.Vector3(p.x, p.y, p.z))), s = box.getBoundingSphere(new THREE.Sphere()); this.plants.push({ b, far, from, at: s.center, r: s.radius + 4, home }); }
  /** A piece of the world is let go. */
  uproot(home: THREE.Object3D) { this.plants = this.plants.filter((p) => { if (p.home !== home) return true; home.remove(p.b.mesh); p.b.geo.dispose(); return false; }); }
  clearPlants() { for (const p of this.plants) { this.scene.remove(p.b.mesh); p.b.geo.dispose(); } this.plants = []; }
}
