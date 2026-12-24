// The opening film of the game (public/film), made from the branding film's scenes: docs/branding/films on the branch claude/branding-13eb5c. In a copy of that folder, with ../boards beside it:
//   node <here>/film-scenes.cjs && node render.mjs film loop loop.mp4 1096 48 60 && node render.mjs film end rest.mp4 1096 64 60 && node render.mjs still end 2.8 home.jpg 192 1462
// (a few dots too large, and cut to 1920 x 1080 and 2560 x 1440 from the middle: the edge of a picture is dark).
//   loop.js  one round of 28.8 seconds without a seam. The daisy stands in the wind; after 7.5 s the wind tears off one petal, then a second, then all; the last becomes the missile; the blast;
//            the camera flees from it and turns, the dust overtakes it from behind, and it comes out low over the meadow with the wind of the blast, dust and scraps rushing past it, slows down
//            at the daisy, and the dust thins out.
//            From the petal to the missile there is no cut to see: the wind lifts the last petal, the camera goes up with it and looks up at it, and while there is nothing in the picture but the
//            petal and the sky, the meadow gives way to the sky over the clouds (CUT.sky). The petal, the camera, the light and the thin clouds beside it go on there exactly as they were
//            (`ride`), and only then turn into those of the missile. Both places know the height by one clock, `lift`.
//   end.js   the way to the home screen: the wind dies down, the complete daisy stands up, and the camera draws back until there is room for the name and the menu.
const fs = require('fs'), daisy = fs.readFileSync('daisy.js', 'utf8').replace(/\r\n/g, '\n');
const make = (file, pairs, tail) => {
  let s = daisy; for (const [a, b] of pairs) { if (s.split(a).length !== 2) throw new Error('not there once: ' + a.slice(0, 60)); s = s.replace(a, () => b); }
  fs.writeFileSync(file, s.replace(/const A = meadow\(\), W = world\(\);\n.*\n/, () => tail));
};
const GUST = 'const gust = (t) => smooth(2.3, 3.2, t) * (1 - smooth(5.4, 7, t));', AIM = 'const at2 = aim.clone()';
// The meadow's own clock: -10.8 the camera comes out of the dust, -6.4 the round begins, 0 to 5.2 the petals go (as in the branding film).
const LOOP = `const CALM = 6.4, BACK = 4.4, IN = -CALM - BACK, TURN = 18, FLEE = 3.6, SPIN = 0.84;
/** The wind: the blast's, then a breeze that plays with the flower, then the storm that takes the petals. */
const gust = (t) => { const breeze = 0.2 + 0.07 * Math.sin(t * 1.9) + 0.035 * Math.sin(t * 4.3 + 1), g = breeze + 0.62 * (1 - smooth(-9.2, -6.3, t)) + 0.3 * smooth(-1.2, 0.7, t); return lerp(g, 1, smooth(2.2, 3.2, t)); };
/** The way made under a speed that grows, or dies down, softly from a to b. */
const area = (a, b, t) => { const u = inv(a, b, t); return (b - a) * (u * u * u - (u * u * u * u) / 2) + Math.max(t - b, 0); };
/** How high the wind has lifted the last petal, in lengths of the petal. PETAL is that length in the meadow; over the clouds it is LEN. */
const PETAL = 1.72, lift = (t) => 17 * (area(4.5, 5.7, t) - area(6.1, 7.5, t)), MEET = 2.3, met = (t) => smooth(CUT.sky, CUT.sky + MEET, t);
/** Thin clouds the petal rises past: they stand still in the air, left and right of its way and well behind it, never between it and the camera. The same in both places. */
const WISP = \`uniform vec3 uAt; uniform float uPet,uLift,uThin;
void wisp(vec3 ro,vec3 rd,float tm,float j,inout vec3 L,inout float T){ if(uLift<=0.0||uThin<=0.0) return; vec3 o=(ro-uAt)/uPet, A=vec3(0); float B=1.0, far=min(tm/uPet,48.0), st=far/18.0; for(int i=0;i<18;i++){ vec3 u=o+rd*(float(i)+j)*st; float h=u.y+uLift; vec3 w=vec3(u.x,h,u.z); float k=smoothstep(3.0,15.0,abs(u.x+1.5))*smoothstep(9.0,20.0,h)*(1.0-smoothstep(32.0,48.0,h)); if(k<=0.001) continue; float n=n3(w*vec3(0.019,0.028,0.019)).r*0.62+n3(w*vec3(0.05,0.066,0.05)+0.3).g*0.38, d=smoothstep(0.5,0.72,n)*k*uThin; if(d>0.004){ float s=n3((w+uSun*3.0)*vec3(0.019,0.028,0.019)).r; float al=1.0-exp(-d*st*0.05); A+=B*al*(uSunCol*(0.35+1.1*(1.0-s))+uHor*0.35); B*=1.0-al; } } L=A+B*L; T*=B; }\`;
/** Dust that rolls by with the wind, in the meadow. */
const DUST = WISP + \`\nuniform float uDust;
float ddens(vec3 p){ vec3 w=p-vec3(11.0,0.7,-17.0)*uTime; float a=n3(w*vec3(0.022,0.034,0.03)).r*0.62+n3(w*vec3(0.06,0.085,0.075)+0.3).g*0.38; return smoothstep(0.6-0.2*uDust,0.8-0.14*uDust,a)*exp(-max(p.y-2.0,0.0)*0.03); }
vec4 march(vec3 ro,vec3 rd,float tm,float j){ vec3 L=vec3(0); float T=1.0; if(uDust>0.001){ float far=min(tm,62.0), mu=max(dot(rd,uSun),0.0); for(int i=0;i<18;i++){ float a=(float(i)+j)/18.0, t=far*a*a, st=far*2.0*a/18.0; vec3 p=ro+rd*t; float d=ddens(p); if(d>0.01){ float o=ddens(p+uSun*2.5); vec3 c=vec3(0.92,0.74,0.56)*(0.4+0.72*exp(-o*2.6))+uSunCol*0.22*pow(mu,4.0); float al=1.0-exp(-d*st*0.17*uDust); L+=T*al*c; T*=1.0-al; if(T<0.02) break; } } } wisp(ro,rd,tm,j,L,T); return vec4(L,T); }\`;`;
const SCRAPS = `
  const road = [];
  /** The way of the camera over the meadow: in fast from behind on the left, slower and slower, to where it stands before the flower. */
  const flight = (t) => { const u = clamp((t - IN) / 3.9, 0, 1), k = Math.pow(1 - u, 3); return V(-2.0 - 9.5 * k, 6.45 + 1.5 * k - 0.9 * Math.sin(u * Math.PI) * (1 - u), 9.3 + 19 * k); };
  // the meadow under that way: grass, and daisies to pass. From the camera's place before the flower none of it is in the picture.
  { const n = 46000, g = blade.clone(), o = mesh(g, gm, n), w = new Float32Array(n * 4), qq = rng(57); for (let i = 0; i < n; i++) { const z = 7 + qq() * 32, x = -40 + qq() * 58; m.makeRotationY(qq() * TAU).setPosition(x, 0, z); o.setMatrixAt(i, m); w.set([qq() * TAU, (3 + qq() * 2.9) * 0.78, (qq() - 0.35) * 0.42, qq()], i * 4); } g.setAttribute('aB', new THREE.InstancedBufferAttribute(w, 4)); o.frustumCulled = false; scene.add(shade(o)); road.push(o); }
  // what the wind of the blast carries by: scraps, splinters, blades of grass, a few petals. The last is gone before the round begins again.
  const dust = { uDust: { value: 0 }, uAt: { value: V() }, uPet: { value: PETAL }, uLift: { value: 0 }, uThin: { value: 1 } }, rs = rng(91), bits = [[new THREE.BoxGeometry(1, 0.7, 0.12), 150, '#3a332c', 0.05, 0.2], [new THREE.BoxGeometry(0.1, 1, 0.1), 100, '#4d3f2f', 0.12, 0.4], [new THREE.PlaneGeometry(0.09, 1, 1, 3), 170, '#8a8f3c', 0.2, 0.55], [new THREE.CircleGeometry(0.5, 10).scale(0.32, 1, 1), 44, '#f4eee0', 0.5, 0.95]].map(([g, n, col, lo, hi]) => {
    const o = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, side: THREE.DoubleSide, emissive: col, emissiveIntensity: col === '#f4eee0' ? 0.45 : 0 }), n); o.frustumCulled = false; scene.add(shade(o, true, true));
    return { o, l: Array.from({ length: n }, () => ({ at: IN - 0.5 + Math.pow(rs(), 1.2) * 3.3, v: 15 + rs() * 13, side: (rs() - 0.5) * 13, y: (rs() - 0.6) * 5, up: (rs() - 0.5) * 1.6, w: 0.3 + rs() * 0.9, f: 2 + rs() * 4, s: lo + rs() * rs() * (hi - lo), ax: V(rs() - 0.5, rs() - 0.5, rs() - 0.5).normalize(), sp: 5 + rs() * 16, ph: rs() * TAU })) };
  });
  { const qq = rng(23), n = 60, st = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.07, 1, 6).translate(0, -0.5, 0), green, n), hd = mesh(kinds[0].geometry, om, n); for (let i = 0; i < n; i++) { const z = 10.5 + qq() * 24, c = -2 - (9.5 * (z - 9.3)) / 19, side = qq() < 0.5 ? -1 : 1, x = c + side * (1.6 + qq() * 11), y = 4.1 + qq() * 1.5, k = 0.7 + qq() * 0.4; m.compose(V(x, y, z), new Q4().setFromUnitVectors(V(0, 0, 1), V((qq() - 0.5) * 0.9, 0.7 + qq() * 0.8, 0.6).normalize()), V(k, k, k)); hd.setMatrixAt(i, m); m.compose(V(x, y - 0.1, z), new Q4(), V(1, y, 1)); st.setMatrixAt(i, m); } hd.frustumCulled = st.frustumCulled = false; scene.add(shade(hd), shade(st)); road.push(hd, st); }
  const blow = (t) => { const on = t < -6.4; road.forEach((o) => (o.visible = on)); bits.forEach(({ o, l }) => { o.visible = on; if (!on) return; const q1 = new Q4(), m1 = new M4(); l.forEach((b, i) => { const s = t - b.at, e = flight(b.at), k = b.s * (1 - smooth(-7.3, -6.5, t)); m1.compose(V(e.x + b.side * 0.84 + s * b.v * 0.54, e.y + b.y + s * b.up + Math.sin(s * b.f + b.ph) * b.w * 0.5, e.z + b.side * 0.54 - s * b.v * 0.84), q1.setFromAxisAngle(b.ax, b.ph + s * b.sp), V(k, k, k)); o.setMatrixAt(i, m1); }); o.instanceMatrix.needsUpdate = true; }); };
`;
make('loop.js', [
  ['CUT = { sky: 5.2', 'CUT = { sky: 5.6'],
  [GUST, LOOP],
  ['  const base = new Q4().setFromUnitVectors(V(0, 0, 1), FACE)', SCRAPS + '\n  const base = new Q4().setFromUnitVectors(V(0, 0, 1), FACE)'],
  ['hero.L = 1.72; hero.ang = 1.02;', 'hero.L = 1.72; hero.ang = 1.02; hero.ax = V(0.1, -0.45, 0.9).normalize();\n  Object.assign(petals[7], { off: 1.1, v: V(2.7, 1.5, 1.5), sp: 4 }); Object.assign(petals[21], { off: 1.95, v: V(4.5, 2.4, 0.8), sp: 5 });'],
  ['const t = tt > CUT.dust ? tt - T : tt; a.uTime.value = t;', 'const t = tt; blow(t); dust.uDust.value = 1 - smooth(IN + 0.9, -6.7, t); a.uTime.value = t;'],
  ['const d = tt > CUT.dust ? 1 - smooth(CUT.dust + 0.05, T - 0.1, tt) : 0;', 'const d = Math.pow(1 - smooth(IN - 0.02, IN + 0.8, t), 1.6);'],
  ['0.6 * smooth(4.85, CUT.sky, tt)', '0'],
  // up: the wind takes the last petal, more than the others, and the camera goes with it, lower and lower beside it, until it looks up at it
  ['root.y += p.v.y * (s - k * 0.3)', 'root.y += (p === hero ? 1 : 0.4) * PETAL * lift(t) + p.v.y * (s - k * 0.3)'],
  ['qb.setFromAxisAngle(p.ax, p.sp * (s - k * 0.3))', 'qb.setFromAxisAngle(p.ax, p.sp * (s - k * 0.3 - (p === hero ? area(6, 7.7, t) : 0)))'],
  ['let last = null;', 'let last = null; const mid0 = V(0, 3.4, -2), mid = mid0.clone();'],
  ['return { eye, at: at2, fov: 30', 'const up = smooth(4.4, 5.8, t); eye.lerp(heroAt.clone().add(V(0.2, -3.6, 6.4)), up); at2.lerp(heroAt.clone().add(V(-1.5, 0.15, 0)), up); return { eye, at: at2, fov: 30'],
  ['return { from: 0, to: CUT.sky, scene', `const ride = (t) => { update(t); const l = look(t), of = (v) => v.clone().sub(heroAt).divideScalar(PETAL); return { q: hero.o.quaternion.clone(), eye: of(l.eye), at: of(l.at), bend: hero.bend + gust(t) * 0.1, cup: hero.cup, wave: 0.25 + gust(t) * 1.5, ph: t * 24 + hero.ph }; };
  return { ride, tone: { sun: a.uSun.value.clone(), sunCol: a.uSunCol.value.clone(), zen: a.uZen.value.clone(), hor: a.uHor.value.clone(), light: L.sun.color.clone() }, from: 0, to: CUT.sky, scene`],
  // out of the turn: the camera still swings at the speed it had in the city, comes to rest on the flower, and only then finds the focus
  ['const t = tt > CUT.dust ? tt - T : tt, push = smooth(-1.5, 4, t)', 'const t = tt, push = lerp(smooth(-9, 5, t), 1, smooth(0, 4, t))'],
  [AIM, 'eye.x += gust(t) * 0.4 * (1 - f); aim.x += gust(t) * 0.62; const w = flight(t); eye.add(w.sub(V(-2.0, 6.45, 9.3))); const u = clamp((t - IN) / 2.7, 0, 1), left = ((SPIN * 2.7) / 3) * Math.pow(1 - u, 3); if (left > 0) { const d = aim.clone().sub(eye).applyAxisAngle(V(0, 1, 0), left); aim.copy(eye).add(d); } const sharp = smooth(-9.7, -7.7, t); ' + AIM],
  ['focus: lerp(eye.distanceTo(V(0, 6.1, 0.25)), eye.distanceTo(heroAt), f), lens: 0.13', 'focus: lerp(lerp(3.2, eye.distanceTo(V(0, 6.1, 0.25)), sharp), eye.distanceTo(heroAt), f), lens: 0.13'],
  ['mat: develop(a), center: V(0, 3.4, -2)', 'mat: develop({ ...a, ...dust }, DUST), center: mid'],
  ['const d = Math.pow(1 - smooth(IN - 0.02,', 'mid.copy(mid0).lerp(heroAt, smooth(4.9, 5.6, t)); dust.uAt.value.copy(heroAt); dust.uLift.value = lift(t); const d = Math.pow(1 - smooth(IN - 0.02,'],
  ['0.6 * (1 - smooth(CUT.sky, CUT.sky + 0.5, t))', '0'],
  // over the clouds: everything begins as the meadow left it
  ['function world() {', 'function world(ride, was) {'],
  ["scene.add(dome(a, '{ vec2 p=d.xz/(d.y+0.1);", "const uMet = { value: 1 }, sky = dome({ ...a, uMet }, 'vec3 c0=c; { vec2 p=d.xz/(d.y+0.1);"],
  ["smoothstep(0.03,0.3,d.y)*0.6); }'));", "smoothstep(0.03,0.3,d.y)*0.6); } vec3 c1=c; c=c0; { vec2 p=d.xz/(d.y+0.12); float f=fbm(vec3(p*0.16,0.4))*0.7+fbm(vec3(p*0.42+3.0,0.2))*0.3; c=mix(c,uHor*1.25+uSunCol*0.25,smoothstep(0.5,0.78,f)*smoothstep(0.02,0.25,d.y)*0.75); } c=mix(c,c1,uMet);'); sky.material.fragmentShader = 'uniform float uMet; ' + sky.material.fragmentShader; scene.add(sky);\n  const is = { sun: a.uSun.value.clone(), sunCol: a.uSunCol.value.clone(), zen: a.uZen.value.clone(), hor: a.uHor.value.clone(), light: L.sun.color.clone() }, soil = L.hemi.groundColor.clone(), grassy = C('#7a7434');\n  const tone = (t) => { const w = met(t); uMet.value = w; a.uSun.value.copy(was.sun).lerp(is.sun, w).normalize(); a.uSunCol.value.copy(was.sunCol).lerp(is.sunCol, w); a.uZen.value.copy(was.zen).lerp(is.zen, w); a.uHor.value.copy(was.hor).lerp(is.hor, w); L.sun.color.copy(was.light).lerp(is.light, w); L.sun.intensity = lerp(6.5, 6.2, w); L.hemi.groundColor.copy(grassy).lerp(soil, w); L.hemi.intensity = lerp(1.1, 0.8, w); L.sun.shadow.normalBias = L.sky.shadow.normalBias = lerp(0.1, 1.2, w); a.uFog.value = lerp(0.0019, 0.00014, w); };"],
  ['const pt = canvas(512, 2048, petalPaint)', 'const pt = canvas(256, 1024, petalPaint)'],
  ['P = (t) => V(...path(Math.min(t, CUT.hit))),', 'TOP = lift(9), P = (t) => V(...path(Math.min(t, CUT.hit))).add(V(0, (lift(t) - TOP) * LEN * 0.8, 0)),'],
  ['tum = Math.pow(1 - smooth(4.6, 7.9, s), 1.5)', 'tum = o === hero ? 0 : Math.pow(1 - smooth(4.6, 7.9, s), 1.5)'],
  ['uT.value = 1 - smooth(6.1, 7.6, t); };', `const w = met(t); uT.value = (1 - smooth(6.1, 7.6, t)) * lerp(1.15 / 1.1, 1, w); skin.sheen = 0.4 * (1 - w); skin.sheenRoughness = 0.5; skin.bumpMap = pt; skin.bumpScale = 0.5 * (LEN / PETAL) * (1 - w); skin.envMapIntensity = w; };
  /** The last petal as the meadow has it, for as long as it takes to become the one that turns into the missile. Its turning never takes a shorter way round. */
  let R = null; const goOn = (t) => { const w = met(t); R = w < 1 ? ride(t) : null; if (!R) return; const k = smooth(6.0, 8.5, t), q0 = R.q, q1 = hero.g.quaternion.clone(), c = clamp(q0.dot(q1), -0.9999, 0.9999), an = Math.acos(c), A = Math.sin((1 - w) * an) / Math.sin(an), B = Math.sin(w * an) / Math.sin(an); hero.g.quaternion.set(q0.x * A + q1.x * B, q0.y * A + q1.y * B, q0.z * A + q1.z * B, q0.w * A + q1.w * B).normalize(); hero.s.userData.shape(k, { L: LEN, bend: lerp(R.bend, 0.1, w), cup: lerp(R.cup, 0.55, w), wave: lerp(R.wave, 0.9, w) * (1 - k), ph: R.ph - 15 * area(CUT.sky, CUT.sky + MEET, t), wide: 0.135 }); hero.k = -1; };`],
  ['const flyUpdate = (t) => { prep(t); uB.value = -1;', 'const flyUpdate = (t) => { prep(t); tone(t); uB.value = -1; extra.uAt.value.copy(P(t)); extra.uLift.value = lift(t); extra.uThin.value = 1 - smooth(6.2, 8.1, t); fly.sunSize = lerp(0.03, 0.02, met(t)); fly.shutter = lerp(0.8, 0.6, met(t));'],
  ['place(hero, t); wing.forEach', 'place(hero, t); goOn(t); wing.forEach'],
  ['const eye = V(...rel(t)).add(p), h = V(...aim(t)).add(p)', 'const w = met(t), eye = V(...rel(t)), h = V(...aim(t)); if (R && w < 1) { eye.lerp(R.eye.clone().multiplyScalar(LEN), 1 - w); h.lerp(R.at.clone().multiplyScalar(LEN), 1 - w); } eye.add(p); h.add(p)'],
  ['fov: lerp(34, 58, smooth(9.4, 12, t))', 'fov: lerp(lerp(30, 34, w), 58, smooth(9.4, 12, t))'],
  ['lens: 0.16 * (1 - smooth(9.5, 10.5, t))', 'lens: lerp((0.13 * LEN) / PETAL, 0.16, w) * (1 - smooth(9.5, 10.5, t))'],
  ['const fallUpdate = (t) => {', 'const fallUpdate = (t) => { tone(t); extra.uThin.value = 0;'],
  ['print: { ex: lerp(1.08, 0.88, smooth(5.4, 8.5, t)), left: 0.34, sat: 1.12 }', 'print: { ex: lerp(lerp(0.98, 1.05, w), 0.88, smooth(6.2, 8.7, t)), left: lerp(0.3, 0.34, w), sat: lerp(1.16, 1.12, w) }'],
  ['print: { ex: 0.86, left: 0.34, sat: 1.12 }', 'print: { ex: lerp(0.86, 0.98, smooth(TURN - 1.6, TURN - 0.1, t)), left: lerp(0.34, 0.3, smooth(TURN - 1.6, TURN - 0.1, t)), sat: lerp(1.12, 1.16, smooth(TURN - 1.6, TURN - 0.1, t)) }'],
  // the flight from the blast: its dust, near by, comes from behind and goes past
  ['uniform float uTrail;', 'uniform float uTrail; uniform float uRush; ${WISP}'],
  ['return vec4(L,T); }`;\n\nfunction world', 'if(uRush>0.001){ vec3 A=vec3(0); float B=1.0, fr=min(tm,1500.0); for(int i=0;i<16;i++){ float a=(float(i)+j)/16.0, t=fr*a*a, st=fr*2.0*a/16.0; vec3 p=ro+rd*t, w=p-vec3(-0.59,0.02,0.81)*460.0*uTime; float n=n3(w*vec3(0.0011,0.0017,0.0011)).r*0.6+n3(w*vec3(0.0029,0.004,0.0029)+0.3).g*0.4, d=smoothstep(0.78-0.36*uRush,0.96-0.3*uRush,n)*exp(-max(p.y-60.0,0.0)*0.0035); if(d>0.01){ float o=n3((w+uSun*90.0)*vec3(0.0011,0.0017,0.0011)).r; vec3 c=vec3(0.92,0.74,0.56)*(0.45+0.95*(1.0-o)); float al=1.0-exp(-d*st*0.009*uRush); A+=B*al*c; B*=1.0-al; if(B<0.02) break; } } L=A+B*L; T*=B; }\n  wisp(ro,rd,tm,j,L,T); return vec4(L,T); }`;\n\nfunction world'],
  ['uTrail: { value: 0 } };', 'uTrail: { value: 0 }, uRush: { value: 0 }, uAt: { value: V() }, uPet: { value: LEN }, uLift: { value: 0 }, uThin: { value: 0 } };'],
  ['uB.value = Math.max(0.001, e); extra.uCover.value = 0;', 'uB.value = Math.max(0.001, e); extra.uRush.value = smooth(TURN - 2.7, TURN - 0.4, t); extra.uCover.value = 0;'],
  ['const d = smooth(CUT.dust - 1.5, CUT.dust - 0.05, t), w', 'const d = Math.pow(smooth(TURN - 1, TURN - 0.03, t), 2.2), w'],
  ['return { eye, at: V(-150 + k(51, 0), 118 + 105 * smooth(0.2, 4.2, e) + k(63, 1), 0), fov: 50', 'const u = clamp((t - (TURN - FLEE)) / FLEE, 0, 1); eye.add(V(-0.59, -0.1, 0.81).multiplyScalar(420 * u * u * u)); const at = V(-150 + k(51, 0), 118 + 105 * smooth(0.2, 4.2, e) + k(63, 1), 0); if (u > 0) { const d = at.clone().sub(eye).applyAxisAngle(V(0, 1, 0), ((-SPIN * FLEE) / 2.4) * Math.pow(u, 2.4)); d.y -= 60 * u * u; at.copy(eye).add(d); } return { eye, at, fov: 50 - 8 * u * u'],
], `const A = meadow(), W = world(A.ride, A.tone);
  /** A piece of the round: from and to by the round's clock, \`off\` to the clock of the shot. */
  const cut = (shot, from, to, off, shutter) => Object.create(shot, { from: { value: from }, to: { value: to }, ...(shutter && { shutter: { value: shutter } }), lit: { value: shot.lit, writable: true }, update: { value: (t) => shot.update(t + off) }, look: { value: (t) => shot.look(t + off) } });
  const a = CALM + CUT.sky, b = CALM + CUT.hit, c = CALM + TURN, all = c + BACK;
  return { T: all, shots: [cut(A, 0, a, -CALM, 0.8), cut(W.fly, a, b, -CALM), cut(W.fall, b, c, -CALM, 0.8), cut(A, c, all + 1, -CALM - all, 0.8)] };
`);
make('end.js', [ // the way home
  [GUST, 'const LONG = 2.8, gust = (t) => 0.3 * (1 - smooth(0, 1.15, t)), back = (e) => { const x = clamp(e / 2.7, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };'],
  ['const t = tt > CUT.dust ? tt - T : tt; a.uTime.value = t;', "const e = tt, t = e * (1 - e / (2 * LONG)), k = back(e); a.uSun.value.set(-0.8, 0.4 + 0.02 * k, -0.06 + 0.4 * k).normalize(); a.uZen.value.set('#5a9cc9').lerp(C('#3f86bd'), k).multiplyScalar(1.5 - 0.15 * k); a.uTime.value = t;"],
  ['const g = gust(t), loose = t - p.off', 'const g = gust(t), loose = -1'],
  ['tb = Math.min(t, p.off)', 'tb = t'],
  ['const d = tt > CUT.dust ? 1 - smooth(CUT.dust + 0.05, T - 0.1, tt) : 0;', 'const d = 0;'],
  ['0.6 * smooth(4.85, CUT.sky, tt)', '0'],
  ['const t = tt > CUT.dust ? tt - T : tt, push = smooth(-1.5, 4, t)', 'const t = tt * (1 - tt / (2 * LONG)), k = back(tt), push = 0.44'], // as near as in the middle of the calm: the two films melt into each other there
  ['if (t < 3.6) h.copy(aim);', 'h.copy(aim);'],
  ['f = smooth(3.7, 5.1, t); const eye', 'f = 0; const eye'],
  [AIM, 'eye.x += gust(t) * 0.4; aim.x += gust(t) * 0.62; eye.lerp(V(-3.0, 6.6, 12.7), k); aim.lerp(V(-2.45, 5.15, 0), k); ' + AIM],
  ['lens: 0.13', 'lens: 0.13 + 0.15 * k'],
  ['print: { ex: 0.98, sat: 1.16 }', 'print: { ex: 0.98 + 0.07 * k, sat: 1.16 }'],
], 'const A = meadow();\n  return { T: LONG, shots: [{ ...A, to: 99, shutter: 0.8 }] };\n');
