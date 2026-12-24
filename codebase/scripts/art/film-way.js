// The way from the burning city back to the daisy, in one flight. film-scenes.cjs puts this file beside the branding film's scenes; loop.js reads it.
// City and meadow are two places, and once they were joined by a picture of nothing but dust. Now the camera is swept over the rolling dust with one white petal before it, and the dust, the petal, the
// scraps on the wind and the sky are the same thing in both: the meadow's measures, laid over the city K times as large from ORIGIN. While there is only dust below, the city gives way to the meadow (TURN);
// then the dust sinks and the daisies stand up out of it.
import { THREE, V, TAU, clamp, smooth, rng, track } from './engine.js';
import { mesh, patch, through, sheet } from './parts.js';
/** CALM: the round begins that long before the petals go. BACK: the flight over the meadow. TURN: when the city gives way (the city's clock). IN: the same moment on the meadow's clock. */
export const CALM = 6.4, BACK = 6.4, IN = -CALM - BACK, TURN = 19.8, K = 20, DOWN = 5.9, STAND = V(-2.0, 6.45, 9.3);
/** Where the camera is over the meadow: swept along from the left, slower and slower, down to its place before the flower. Before IN it goes on as fast as it was then. */
export const way = (t) => { const u = Math.min((t - IN) / DOWN, 1), k = 1 - Math.max(u, 0), b = Math.min(u, 0); return V(STAND.x - 16.7 * k * k * k + 50.1 * b, STAND.y + 4.55 * Math.pow(k, 2.2) - 10 * b, STAND.z + 3.5 * k * k - 7 * b); };
/** It looks ahead of its way first, and comes round to the flower: how far left of it, how far above. */
export const aside = (t) => Math.pow(1 - Math.min((t - IN) / DOWN, 1), 1.6);
export const turned = (d, t) => { const l = Math.hypot(d.x, d.z), y = d.y + aside(t) * 0.2 * l; d.y = 0; d.applyAxisAngle(V(0, 1, 0), 0.68 * aside(t)); d.y = y; return d; };
export const ORIGIN = V(640, 0, 690).sub(way(IN).multiplyScalar(K).setY(0));
const see = (t) => { const e = way(t), f = turned(V(-1.6, 6.05, 0).sub(e), t).normalize(), r = V().crossVectors(f, V(0, 1, 0)).normalize(); return { e, f, r, u: V().crossVectors(r, f) }; };
const LEAD = track([[-3, -8, 3.4, 3.4], [-2.1, -4.4, 1.9, 5], [-1.1, 0.5, 1.0, 6.6], [0, 1.8, 0.4, 7], [1.6, 2.0, 0.45, 7.4], [2.8, 2.5, 1.2, 8], [3.8, 4.2, 2.7, 9.6], [4.8, 8.6, 5.6, 12], [5.8, 15, 9, 16]]);
/** The petal that leads the way. */
export const leader = (t) => { const s = see(t), [x, y, d] = LEAD(clamp(t - IN, -3, 5.8)); return s.e.addScaledVector(s.f, d).addScaledVector(s.r, x + 0.25 * Math.sin(t * 2.3)).addScaledVector(s.u, y + 0.2 * Math.sin(t * 3.1 + 1)); };
export const petalSkin = (tex) => patch(new THREE.MeshPhysicalMaterial({ map: tex, bumpMap: tex, bumpScale: 0.5, roughness: 0.62, sheen: 0.4, sheenRoughness: 0.5, side: THREE.DoubleSide }), { fLight: through(1.15) });
/** The petal, and what else the wind of the blast carries: scraps, splinters, blades of grass, more petals. The last is gone before the round begins again. */
export function flock(skin) {
  const g = new THREE.Group(), body = sheet(16, 28), petal = mesh(body, skin), rs = rng(91), q = new THREE.Quaternion(), m = new THREE.Matrix4(); petal.castShadow = petal.receiveShadow = true; petal.frustumCulled = false; g.add(petal);
  const bits = [[new THREE.BoxGeometry(1, 0.7, 0.12), 170, '#3a332c', 0.04, 0.2], [new THREE.BoxGeometry(0.1, 1, 0.1), 90, '#4d3f2f', 0.1, 0.36], [new THREE.PlaneGeometry(0.09, 1, 1, 3), 150, '#8a8f3c', 0.2, 0.5], [new THREE.CircleGeometry(0.5, 10).scale(0.32, 1, 1), 60, '#f4eee0', 0.4, 0.9]].map(([geo, n, col, lo, hi], kind) => {
    const o = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, side: THREE.DoubleSide, emissive: col, emissiveIntensity: kind === 3 ? 0.3 : 0 }), n); o.frustumCulled = false; g.add(o);
    // `at`: when it goes past the middle of the picture; the grass and the petals join in only over the meadow
    return { o, l: Array.from({ length: n }, () => { const at = IN + (kind > 1 ? 0.4 : -2.8) + rs() * (kind > 1 ? 4.4 : 7), s = see(at), d = 3.2 + rs() * rs() * 20, slow = 1 - 0.45 * smooth(IN + 1, IN + 5, at); return { at, p: s.e.addScaledVector(s.f, d).addScaledVector(s.u, (rs() - 0.45) * d * 0.62), v: V(1, (rs() - 0.45) * 0.14, 0.12 + (rs() - 0.5) * 0.25).multiplyScalar((14 + rs() * 13) * slow), w: 0.2 + rs() * 0.7, f: 2 + rs() * 4, s: lo + rs() * rs() * (hi - lo), ax: V(rs() - 0.5, rs() - 0.5, rs() - 0.5).normalize(), sp: 4 + rs() * 13, ph: rs() * TAU }; }) };
  });
  return { g, update: (t) => {
    g.visible = t > IN - 3.2 && t < -CALM; if (!g.visible) return; const e = t - IN, gone = 1 - smooth(-7.7, -6.8, t);
    petal.visible = e < 5.7; body.userData.shape(0, { L: 1.72, bend: 0.14, cup: 0.5, wave: 0.7, ph: t * 7, wide: 0.135 }); petal.quaternion.setFromEuler(new THREE.Euler(-0.35 + 0.35 * Math.sin(e * 1.3), 0.55 * Math.sin(e * 1.1 + 1), 1.9 + e * 1.05)); petal.position.copy(leader(t)).sub(V(0, 0.86, 0).applyQuaternion(petal.quaternion));
    for (const { o, l } of bits) { l.forEach((b, i) => { const s = t - b.at; m.compose(b.p.clone().addScaledVector(b.v, s).add(V(0, Math.sin(s * b.f + b.ph) * b.w * 0.4 - Math.sin(b.ph) * b.w * 0.4, 0)), q.setFromAxisAngle(b.ax, b.ph + s * b.sp), V(1, 1, 1).multiplyScalar(b.s * gone)); o.setMatrixAt(i, m); }); o.instanceMatrix.needsUpdate = true; }
  } };
}
/** The dust as a sea: its waves roll with the wind, the sun stands on them, and far away it is one with the haze. `uHide` keeps the meadow's hills behind the haze until the camera is near. */
export const seaOf = (o, k) => ({ uSeaO: { value: o }, uSeaK: { value: k }, uSeaT: { value: 0 }, uSeaTop: { value: 0 }, uSeaD: { value: 0 }, uSeaR: { value: 1e6 }, uHide: { value: 0 } });
export const SEA = `uniform vec3 uSeaO; uniform float uSeaK,uSeaT,uSeaTop,uSeaD,uSeaR,uHide;
float sdens(vec3 m){ vec3 w=m-vec3(5.5,0.15,0.7)*uSeaT; float a=n3(w*vec3(0.017,0.02,0.017)).r, b=n3(w*vec3(0.05,0.06,0.05)+0.3).g, c=n3(w*0.14+0.7).b, e=n3(w*0.4).g; float top=uSeaTop+(a-0.5)*8.0+(b-0.5)*5.4+(c-0.5)*2.4+(e-0.5)*0.9; if(uSeaR<9e5) top-=14.0*smoothstep(uSeaR-14.0,uSeaR,length(m.xz+uSeaO.xz/uSeaK)); return clamp((top-m.y)*0.75,0.0,1.0); }
void sea(vec3 ro,vec3 rd,float tm,float j,inout vec3 L,inout float T){ if(uSeaD<=0.001&&uHide<=0.001) return; vec3 o=(ro-uSeaO)/uSeaK, A=vec3(0); float B=1.0, far=min(tm/uSeaK,170.0), y1=uSeaTop+3.6, t0=0.0, t1=far, mu=max(dot(rd,uSun),0.0);
  if(uSeaD>0.001){ if(o.y>y1){ if(rd.y>=0.0) t1=-1.0; else t0=(y1-o.y)/rd.y; } else if(rd.y>0.0) t1=min(t1,(y1-o.y)/rd.y); if(rd.y<0.0) t1=min(t1,o.y/-rd.y);
    if(t1>t0){ vec3 sky=skyBase(normalize(vec3(rd.x,0.035,rd.z))); float len=t1-t0; for(int i=0;i<30;i++){ float a=(float(i)+j)/30.0, t=t0+len*a*a, st=len*2.0*a/30.0; vec3 p=o+rd*t; float d=sdens(p); if(d<=0.004) continue; float s1=sdens(p+uSun*1.1), s2=sdens(p+uSun*3.2); float li=exp(-(s1*1.5+s2*1.7)); vec3 c=vec3(0.62,0.485,0.355)*(uSunCol*1.55*li+(uZen*0.16+uHor*0.13)*(0.45+0.55*clamp((p.y-uSeaTop+4.0)/6.0,0.0,1.0)))+uSunCol*0.16*li*pow(mu,3.0); c=mix(c,sky,1.0-exp(-t*0.0075)); float al=1.0-exp(-d*st*0.62*uSeaD); A+=B*al*c; B*=1.0-al; if(B<0.01) break; } } }
  if(uHide>0.001&&tm/uSeaK>150.0&&tm<9e5){ vec3 c=skyFull(rd); vec2 p=rd.xz/(rd.y+0.12); float f=fbm(vec3(p*0.16,0.4))*0.7+fbm(vec3(p*0.42+3.0,0.2))*0.3; c=mix(c,uHor*1.25+uSunCol*0.25,smoothstep(0.5,0.78,f)*smoothstep(0.02,0.25,rd.y)*0.75); L=mix(L,c,uHide); T*=1.0-uHide; }
  L=A+B*L; T*=B; }`;
