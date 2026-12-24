// The blast of the opening film, and what it does to a city. film-scenes.cjs puts this file beside the branding film's scenes and loop.js reads it in place of their wreck.js.
// A town does not crumble where it stands: the shock runs out from the middle and each house answers by how near it is. Near: torn off its feet and carried outward, the top first.
// Farther: a tower is pushed over, breaks across, and falls away from the blast. Farthest: it bends, swings back, and loses its glass and the edge of its roof.
import { THREE, V, C, TAU, rng } from './engine.js';
import { patch, mesh } from './parts.js';
import { FACADE } from './wreck.js';
export { FACADE };
const H1 = 'float h1(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }';
const TURN = 'mat3 turn(vec3 a,float t){ float c=cos(t),s=sin(t),k=1.0-c; return mat3(c+a.x*a.x*k,a.x*a.y*k+a.z*s,a.x*a.z*k-a.y*s,a.y*a.x*k-a.z*s,c+a.y*a.y*k,a.y*a.z*k+a.x*s,a.z*a.x*k+a.y*s,a.z*a.y*k-a.x*s,c+a.z*a.z*k); }';
/** list: [x, z, w, d, h, y0, colour, kind]. hit(x, z) -> [time the shock is there, blast x, blast z, power 0..1]. uT is the film's time. */
export function wreck(list, hit, uT, { cell = [10, 6.6, 10], q = rng(31) } = {}) {
  const P = [], col = []; for (const [x, z, w, d, h, y0, c, kind] of list) { const [t0, ox, oz, pw] = hit(x, z), thin = pw < 0.2 ? 1.5 : 1, nx = Math.max(1, Math.round(w / cell[0] / thin)), ny = Math.max(1, Math.round(h / cell[1] / thin)), nz = Math.max(1, Math.round(d / cell[2] / thin)), sd = kind + 0.02 + ((((x * 0.137 + z * 0.311) % 1) + 1) % 1) * 0.95, rb = q(), k = C(c).multiplyScalar(0.8 + q() * 0.3);
    const cut = (n, L) => { const e = [0]; for (let i = 1; i < n; i++) e.push(((i + (q() - 0.5) * 0.55) / n) * L); e.push(L); return e; }, X = cut(nx, w), Y = cut(ny, h), Z = cut(nz, d);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let m = 0; m < nz; m++) { P.push([X[i + 1] - X[i], Y[j + 1] - Y[j], Z[m + 1] - Z[m], rb, (X[i] + X[i + 1]) / 2 - w / 2, (Y[j] + Y[j + 1]) / 2, (Z[m] + Z[m + 1]) / 2 - d / 2, q(), x, y0, z, 0, t0, ox, oz, pw, w, h, d, sd]); col.push(k); } }
  const n = P.length, g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), at = (o) => { const a = new Float32Array(n * 4); P.forEach((p, i) => a.set(p.slice(o, o + 4), i * 4)); return new THREE.InstancedBufferAttribute(a, 4); }; ['aD', 'aL', 'aO', 'aH', 'aS'].forEach((k, i) => g.setAttribute(k, at(i * 4)));
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 0.85 }), { u: { uT },
    vHead: `attribute vec4 aD,aL,aO,aH,aS; uniform float uT; varying vec3 vQ,vL; varying vec4 vS; varying float vD,vHot,vIn;
      float hh(float n){ return fract(sin(n*91.345+aL.w*413.7)*47453.5453); } float hb(float n){ return fract(sin(dot(floor(aO.xz*0.5),vec2(12.9898,78.233))+n*37.7)*43758.5453); } ${TURN}
      mat3 gR; vec3 gP; float gB,gT;
      void breakUp(){ vec3 c=aO.xyz+aL.xyz; float P=aH.w, e=uT-aH.x, hN=aL.y/max(aS.y,1.0), y=c.y; vec2 b=normalize(aO.xz-aH.yz+0.001); gR=mat3(1.0); gP=c; gB=0.0; gT=0.0; if(P<=0.0||e<=0.0) return;
        vec3 B=vec3(b.x,0.0,b.y), ax=vec3(b.y,0.0,-b.x), rv=vec3(hh(4.0),hh(5.0),hh(6.0))*2.0-1.0; float along=dot(aL.xz,b), rest=1.0+hh(3.0)*5.0;
        // it bends away from the shock, and swings
        float sw=(1.0-exp(-e*9.0))*exp(-e*0.85)*cos(e*(2.6-min(y,160.0)*0.006)), am=11.0*P*pow(y/100.0,1.6), lean=sw*am*1.6/max(y,8.0); gP=c+B*sw*am; gR=turn(ax,lean);
        vec2 edge=abs(aL.xz)-(aS.xz*0.5-aD.xz*0.75); float shell=step(0.0,max(edge.x,edge.y)), roof=step(aS.y-aD.y*1.1,aL.y);
        float near=smoothstep(0.6,0.82,P+0.12*(hb(1.0)-0.5)), brk=22.0+hb(2.0)*34.0; bool mast=aS.x<2.0; if(mast){ near=0.0; brk=aO.y; } bool falls=mast||near<0.5&&P>0.2&&hb(3.0)<0.86&&y>brk;
        float loose=mix(P*(0.12+0.5*shell+0.55*roof+0.45*hN*hN),0.62+0.45*smoothstep(4.0,24.0,y),near);
        if(!mast&&hh(1.0)<loose&&!(falls&&hh(2.0)<0.78)){ // torn off, and carried on the wind of the blast: the side it hits first and the top go first
          float s=e-(0.02+(along+aS.x*0.5)*0.004+hh(7.0)*mix(0.5,0.22,near)+(1.0-smoothstep(0.0,70.0,y))*0.3*near); if(s<=0.0) return; gT=1.0;
          float v=(26.0+150.0*P*P)*(0.3+0.95*hh(9.0))*(0.55+0.45*smoothstep(0.0,60.0,y)), up=(5.0+44.0*P*hh(8.0)*hh(12.0))*(0.4+0.6*hN), G=30.0, tl=(up+sqrt(up*up+2.0*G*max(gP.y-rest,0.1)))/G, f=min(s,tl);
          vec3 o=B*v*(1.0-exp(-f*0.7))/0.7; o+=vec3(rv.x,0.0,rv.z)*v*0.2*(1.0-exp(-f*0.7))/0.7; o.y=up*f-0.5*G*f*f; float roll=max(s-tl,0.0); o+=B*v*0.16*(1.0-exp(-roll*2.0)); gP+=o; gP.y=max(gP.y,rest*0.7); gR=turn(normalize(ax+rv*0.8),lean+f*(1.2+5.0*hh(10.0))+roll*0.0); gB=min(1.0,s*3.0); return; }
        if(falls){ // pushed over: it turns about the edge it stands on, cracks across, and the pieces of it go down one after another
          float A=0.2+0.62*P, e1=max(e-0.15-0.45*hb(4.0),0.0), part=floor((y-brk)/(20.0+14.0*hb(5.0))), th=0.5*A*e1*e1*(1.0+0.13*part*(0.4+hb(6.0+part))); th=min(th,1.72+0.25*hb(7.0)); float e2=max(e1-sqrt(1.1/A),0.0);
          if(mast) th=min(0.9*e*e,1.7); vec3 hinge=vec3(aO.x,brk,aO.z)+B*(mast?0.0:19.0); mat3 R=turn(ax,th+lean*exp(-e1)); vec3 r=R*(c-hinge); vec3 p=hinge+r+B*sw*am*exp(-e1*2.0); p+=B*min(e2*20.0,46.0); p.y-=0.5*24.0*e2*e2+part*0.0;
          float crack=smoothstep(0.35,1.35,th+0.35*(hh(11.0)-0.5)+0.3*shell*hh(13.0)), down=smoothstep(26.0,2.0,p.y); p+=rv*vec3(9.0,4.0,9.0)*crack*(0.5+hh(9.0))+vec3(rv.x,0.0,rv.z)*14.0*down*crack+B*down*crack*16.0*hh(8.0); gR=turn(normalize(rv+0.01),crack*(0.35+1.5*hh(10.0))*(0.6+e2))*R; gB=crack*(0.25+0.75*down); gP=p; gP.y=max(gP.y,rest); return; }
        gB=near*0.7*smoothstep(0.0,0.5,e); if(near>0.5) gP.y-=(1.0-aL.w)*3.0*gB; }`,
    vNormal: 'vL=normal; breakUp(); objectNormal=gR*normal;',
    vBody: `{ breakUp(); vS=aS; vec3 v=position*aD.xyz; vQ=aL.xyz+v; vec3 nn=normal; float ex=abs(nn.x)>0.5?step(aS.x*0.5-0.06,abs(vQ.x)):abs(nn.z)>0.5?step(aS.z*0.5-0.06,abs(vQ.z)):nn.y>0.5?step(aS.y-0.06,vQ.y):0.0; vIn=1.0-ex; vD=max(gB,aH.w>0.0?(0.06+0.5*aH.w*fract(aL.w*7.3))*smoothstep(0.0,0.12,uT-aH.x):0.0); vHot=gB>0.0?exp(-(uT-aH.x)*1.5)*smoothstep(0.6,1.0,aH.w):0.0;
      vec3 ck=floor(position*2.0+1.5); float r1=fract(sin(dot(ck,vec3(17.1,31.7,57.3))+aL.w*311.0)*43758.5), r2=fract(sin(dot(ck,vec3(41.1,11.7,23.3))+aL.w*771.0)*43758.5); float sh=mix(0.7,1.0,aL.w)*mix(1.0,0.22+0.5*aL.w*aL.w,gT); v*=mix(vec3(1.0),vec3(0.45+0.7*r1,0.45+0.7*r2,0.45+0.7*fract(r1*7.0+r2))*sh,gB); transformed=gR*v+gP; }`,
    fHead: `varying vec3 vQ,vL; varying vec4 vS; varying float vD,vHot,vIn; float gWin=0.0; ${H1}`,
    fColor: `if(vIn>0.5){ float g=h1(floor(vQ.xz*1.3)+floor(vQ.y*1.3)*7.0); float slab=smoothstep(0.32,0.22,abs(fract(vQ.y/3.6)-0.5)); diffuseColor.rgb=mix(vec3(0.17,0.155,0.14),vec3(0.36,0.33,0.3),1.0-slab)*(0.7+0.5*g)*mix(1.0,0.72,vD); } else ${FACADE.color.replace('diffuseColor.rgb*0.25,vD', 'diffuseColor.rgb*0.5+vec3(0.035,0.03,0.026),vD')}`,
    fRough: FACADE.rough, fEmit: `${FACADE.emit} totalEmissiveRadiance+=vec3(1.0,0.28,0.05)*vHot*vHot*(0.3+vIn)*2.2;` });
  const o = mesh(g, m, n), I = new THREE.Matrix4(); for (let i = 0; i < n; i++) { o.setMatrixAt(i, I); o.setColorAt(i, col[i]); } o.userData.count = n; o.castShadow = o.receiveShadow = true; return o;
}
/** Glass, panels and bricks: they burst out of the walls when the shock is there, and fly on with it. */
export function shards(list, hit, uT, n = 15000) {
  const q = rng(83), g = new THREE.BoxGeometry(1, 1, 1), A = new Float32Array(n * 4), B = new Float32Array(n * 4), R = new Float32Array(n * 4), o = mesh(g, patch(new THREE.MeshStandardMaterial({ roughness: 0.6 }), { u: { uT }, vHead: `attribute vec4 aA,aB,aR; uniform float uT; ${TURN}`, vNormal: '{ float e=max(uT-aA.w,0.0); objectNormal=turn(normalize(aR.xyz),e*aR.w)*normal; }',
    vBody: '{ float e=uT-aA.w; float f=(aB.y+sqrt(aB.y*aB.y+44.0*aA.y))/22.0, s=min(e,f); vec3 p=aA.xyz+vec3(aB.x,0.0,aB.z)*(1.0-exp(-s*0.9))/0.9; p.y+=aB.y*s-11.0*s*s; transformed=e>0.0?turn(normalize(aR.xyz),s*aR.w)*(position*vec3(aB.w,aB.w*1.6,aB.w*0.25))+p:vec3(0.0,-999.0,0.0); }' }), n), I = new THREE.Matrix4();
  const tall = list.filter((b) => b[4] > 9), sum = tall.map((b) => b[4] * (b[2] + b[3])), all = sum.reduce((a, b) => a + b, 0); let k = 0, acc = sum[0];
  for (let i = 0; i < n; i++) { while (acc < ((i + 0.5) / n) * all && k < tall.length - 1) acc += sum[++k]; const [x, z, w, d, h, y0] = tall[k], [t0, ox, oz, P] = hit(x, z), r = Math.hypot(x - ox, z - oz) || 1, bx = (x - ox) / r, bz = (z - oz) / r, side = q() < 0.5, px = side ? (q() < 0.5 ? -1 : 1) * w * 0.5 : (q() - 0.5) * w, pz = side ? (q() - 0.5) * d : (q() < 0.5 ? -1 : 1) * d * 0.5, v = (18 + 95 * P) * (0.25 + q()), out = 5 + q() * 16;
    A.set([x + px, y0 + q() * h, z + pz, t0 + q() * q() * 0.5], i * 4); B.set([bx * v + (side ? Math.sign(px) * out : (q() - 0.5) * 9), (q() - 0.25) * 15, bz * v + (side ? (q() - 0.5) * 9 : Math.sign(pz) * out), 0.35 + q() * q() * 1.9], i * 4); R.set([q() - 0.5, q() - 0.5, q() - 0.5, 3 + q() * 11], i * 4); o.setMatrixAt(i, I); o.setColorAt(i, C(q() < 0.4 ? '#b9c4c6' : '#6e6358').multiplyScalar(0.6 + q() * 0.6)); }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(R, 4)); o.castShadow = false; o.receiveShadow = true; return o;
}

/** The bursts it is made of: way, size; when, how far, how fast it rises. No two alike, none in the middle of another: the outline is torn, never round, and there is no cap on a stem. */
const q = rng(12), BURSTS = [[[0, 0.35, 0], 62, 0, 46, 30], [[-0.75, 0.6, 0.3], 44, 0.03, 92, 24], [[0.85, 0.42, 0.1], 40, 0.05, 104, 14], [[0.3, 1.1, -0.2], 40, 0.04, 112, 50], [[-0.25, 0.95, 0.35], 34, 0.1, 128, 34], [[0.5, 0.85, 0.4], 30, 0.16, 140, 30], [[-1, 0.16, -0.2], 36, 0.1, 120, 5], [[1, 0.1, 0.35], 38, 0.12, 132, 4], [[-1.25, 0.12, 0.5], 27, 0.85, 150, 20], [[1.2, 0.12, -0.3], 32, 1.25, 150, 24], [[0.1, 0.7, 0.2], 46, 0.55, 90, 58]];
const JETS = Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * TAU + (q() - 0.5) * 0.7, y = 0.3 + q() * 1.1, l = Math.hypot(1, y); return [[Math.cos(a) / l, y / l, Math.sin(a) / l], 300 + q() * 260, 5 + q() * 6]; });
const f = (x) => x.toFixed(3), v3 = (a) => `vec3(${a.map(f).join(',')})`;
/** boom(p) = how deep p lies in the smoke (below zero: outside), heat, share of dust. `uBlast` is its age, uSd a seed. */
export const BOOM = /* glsl */ `
float bil(vec3 w){ return n3(uSd+w/215.0).g*0.42+n3(uSd+w/92.0).g*0.29+n3(uSd+w/38.0).g*0.18+n3(uSd+w/15.0).b*0.11; }
float gA,gAge; void burst(vec3 p,float e,vec3 way,float size,float at,float far,float rise){ float d=e-at; if(d<=0.0) return; float g=1.0-exp(-d*3.4); vec3 c=way*far*g; c.y+=rise*pow(d,0.82); c.x+=c.y*0.16*smoothstep(0.8,4.0,e); float R=size*(0.2+0.8*(1.0-exp(-d*7.0)))+size*0.3*pow(d,0.7); float v=R-length((p-c)*vec3(1.0,p.y<c.y?0.86:1.08,1.0)); float h=max(26.0-abs(v-gA),0.0); if(v>gA) gAge=d; gA=max(v,gA)+h*h/104.0; }
float gJ; void jet(vec3 p,float e,vec3 d,float V,float r){ float L=V*(1.0-exp(-e*1.7))/1.7, s=clamp(dot(p,d),0.0,L), u=s/V; vec3 c=d*s; c.y-=max(e-0.2,0.0)*u*34.0; gJ=max(gJ,(r+e*6.5)*(1.15-0.75*s/max(L,1.0))-length(p-c)); }
vec3 boom(vec3 p){ float e=max(uBlast,0.001), rr=length(p.xz); vec2 dr=p.xz/max(rr,0.01);
  vec3 w=p+(n3(uSd+p/300.0-vec3(0.0,e*0.05,0.0)).rar-0.5)*vec3(80.0,58.0,80.0)*min(1.0,0.35+e); gA=-400.0; gAge=e;
  ${BURSTS.map(([d, s, t, fa, r]) => `burst(w,e,${v3(d)},${f(s * 1.16)},${f(t)},${f(fa * 1.22)},${f(r * 1.3)});`).join(' ')}
  vec3 fl=p-vec3(e*7.0,e*(58.0-6.0*e),0.0); float n=bil(fl*1.1); float fire=gA+(n-0.47)*(64.0+58.0*min(e,2.2));
  // earth and stone thrown out, each with its own tail
  gJ=-400.0; ${JETS.map(([d, V, r]) => `jet(p,e,${v3(d)},${f(V)},${f(r)});`).join(' ')} float jt=gJ+(n-0.5)*46.0-max(e-1.6,0.0)*8.0+2.0;
  // dust along the streets: a torn edge that runs ahead with the shock, and the heap rolling after it
  float Rg=330.0*pow(e,0.62)*(0.84+0.32*n3(uSd+vec3(dr*0.55,0.2)).r), hg=(16.0+25.0*pow(e,0.85))*(0.72+0.28*smoothstep(Rg*0.45,Rg*0.85,rr))*smoothstep(Rg+26.0,Rg-24.0,rr); vec3 gw=vec3(p.x-dr.x*e*64.0,p.y*1.25-e*8.0,p.z-dr.y*e*64.0); float gn=n3(uSd+gw/190.0).g*0.55+n3(uSd+gw/72.0).g*0.3+n3(uSd+gw/29.0).b*0.15; float dust=(gn-0.47)*(100.0+26.0*e)*smoothstep(Rg+30.0,Rg-30.0,rr)+hg*0.75-max(p.y,0.0)*1.05-max(rr-Rg,0.0);
  float skirt=(gn-0.36)*60.0*exp(-e*0.7)-abs(rr-312.0*e)*0.5-max(p.y,0.0)*0.8; dust=max(dust,skirt);
  float s=max(max(fire,jt),dust), c=n3(uSd+fl/70.0+0.37).r*0.45+n3(uSd+fl/31.0+0.2).g*0.35+n3(uSd+fl/13.0).b*0.2, a=gAge;
  float hot=1.9*exp(-max(a-0.25,0.0)*0.34)-(1.0-c)*(0.45+1.75*min(1.0,a*0.75))-max(0.0,22.0-fire)*0.009*min(a,3.0); hot*=smoothstep(-2.0,10.0,fire); hot=max(hot,smoothstep(0.0,9.0,jt)*exp(-e*2.6)*1.15);
  return vec3(s,clamp(hot,0.0,1.4),s==dust?1.0:s==jt?0.55:smoothstep(70.0,0.0,p.y)*0.6); }
vec3 glow(float h){ return h<=0.0?vec3(0):vec3(1.0,0.2,0.03)*pow(h,1.5)*7.0+vec3(1.0,0.5,0.14)*pow(h,3.2)*20.0+vec3(1.0,0.82,0.55)*pow(h,7.0)*34.0; }
/** Marches the blast at the origin; light in L, what passes through in T. */
void blast(vec3 ro,vec3 rd,float tm,float j,inout vec3 L,inout float T){ float R=min(170.0+300.0*uBlast,1100.0); vec3 oc=ro-vec3(0,min(60.0*uBlast,170.0),0); float b=dot(oc,rd), h=b*b-dot(oc,oc)+R*R; if(h<=0.0) return; h=sqrt(h); float t=max(-b-h,0.0), z=min(-b+h,tm); if(rd.y<0.0) z=min(z,-ro.y/rd.y); t+=j*9.0; float glowUp=2.6*exp(-uBlast*0.6);
  for(int i=0;i<84;i++){ if(t>z||T<0.012) break; vec3 p=ro+rd*t; if(p.y>520.0&&rd.y>0.0) break; vec3 s=boom(p); if(s.x<0.0){ t+=clamp(-s.x*0.55,3.5,55.0); continue; } float st=5.0+min(s.x,60.0)*0.12, dens=smoothstep(0.0,8.0,s.x)*(s.z>0.95?0.5:s.z==0.55?0.7:1.0);
    float o1=boom(p+uSun*(13.0+8.0*j)).x, o2=boom(p+uSun*(44.0+22.0*j)).x; float sh=exp(-clamp(o1/11.0,0.0,1.8)-clamp(o2/26.0,0.0,1.7)); float ao=0.22+0.78*exp(-max(s.x,0.0)*0.05); float up=clamp(0.55+p.y/500.0,0.0,1.0);
    vec3 alb=mix(vec3(0.085,0.073,0.066),vec3(0.24,0.2,0.16),s.z); vec3 c=alb*(uSunCol*4.6*sh+(uZen*0.75+uHor*0.35)*ao*up+vec3(1.0,0.36,0.1)*glowUp*exp(-length(p-vec3(0,60,0))*0.006)*2.2)+glow(s.y);
    float al=1.0-exp(-dens*st*0.17); L+=T*al*c; T*=1.0-al; t+=st; } }
`;
