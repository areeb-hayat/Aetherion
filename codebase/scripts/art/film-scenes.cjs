// The opening film of the game (public/film), made from the branding film's scenes: docs/branding/films on the branch claude/branding-13eb5c. In a copy of that folder, with ../boards beside it:
//   node <here>/film-scenes.cjs && node render.mjs film loop loop.mp4 1096 48 60 && node render.mjs film end rest.mp4 1096 64 60 && node render.mjs still end 2.8 home.jpg 192 1462
// (a few dots too large, and cut to 1920 x 1080 and 2560 x 1440 from the middle: the edge of a picture is dark).
//   loop.js  one round of 32.6 seconds without a seam. The daisy stands in the wind; after 7.5 s the wind tears off one petal, then a second, then all; the last becomes the missile; the blast
//            (film-blast.js: many bursts, no cap on a stem; the town answers the shock, each house by how near it is); the wind of the blast sweeps the camera over the dust behind one petal, the dust
//            sinks, the daisies stand up out of it, and the camera slows down before the first of them (film-way.js: there city and meadow are joined, again with no cut to see).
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
const LOOP = `
/** The wind: the blast's, then a breeze that plays with the flower, then the storm that takes the petals. */
const gust = (t) => { const breeze = 0.2 + 0.07 * Math.sin(t * 1.9) + 0.035 * Math.sin(t * 4.3 + 1), g = breeze + 0.62 * (1 - smooth(-9.8, -6.3, t)) + 0.3 * smooth(-1.2, 0.7, t); return lerp(g, 1, smooth(2.2, 3.2, t)); };
/** The way made under a speed that grows, or dies down, softly from a to b. */
const area = (a, b, t) => { const u = inv(a, b, t); return (b - a) * (u * u * u - (u * u * u * u) / 2) + Math.max(t - b, 0); };
/** How high the wind has lifted the last petal, in lengths of the petal. PETAL is that length in the meadow; over the clouds it is LEN. */
const PETAL = 1.72, lift = (t) => 17 * (area(4.5, 5.7, t) - area(6.1, 7.5, t)), MEET = 2.3, met = (t) => smooth(CUT.sky, CUT.sky + MEET, t);
/** Thin clouds the petal rises past: they stand still in the air, left and right of its way and well behind it, never between it and the camera. The same in both places. */
const WISP = \`uniform vec3 uAt; uniform float uPet,uLift,uThin;
void wisp(vec3 ro,vec3 rd,float tm,float j,inout vec3 L,inout float T){ if(uLift<=0.0||uThin<=0.0) return; vec3 o=(ro-uAt)/uPet, A=vec3(0); float B=1.0, far=min(tm/uPet,48.0), st=far/18.0; for(int i=0;i<18;i++){ vec3 u=o+rd*(float(i)+j)*st; float h=u.y+uLift; vec3 w=vec3(u.x,h,u.z); float k=smoothstep(3.0,15.0,abs(u.x+1.5))*smoothstep(9.0,20.0,h)*(1.0-smoothstep(32.0,48.0,h)); if(k<=0.001) continue; float n=n3(w*vec3(0.019,0.028,0.019)).r*0.62+n3(w*vec3(0.05,0.066,0.05)+0.3).g*0.38, d=smoothstep(0.5,0.72,n)*k*uThin; if(d>0.004){ float s=n3((w+uSun*3.0)*vec3(0.019,0.028,0.019)).r; float al=1.0-exp(-d*st*0.05); A+=B*al*(uSunCol*(0.35+1.1*(1.0-s))+uHor*0.35); B*=1.0-al; } } L=A+B*L; T*=B; }\`;
const DUST = WISP + SEA + \`
vec4 march(vec3 ro,vec3 rd,float tm,float j){ vec3 L=vec3(0); float T=1.0; wisp(ro,rd,tm,j,L,T); sea(ro,rd,tm,j,L,T); return vec4(L,T); }\`;`;
const SCRAPS = `
  const road = [];
  // the meadow under that way: grass, and daisies that stand up out of the dust. From the camera's place before the flower none of it is in the picture.
  const unseen = (x, z) => x < -5 - 0.64 * (9.3 - z);
  { const n = 52000, g = blade.clone(), o = mesh(g, gm, n), w = new Float32Array(n * 4), qq = rng(57); for (let i = 0; i < n; ) { const z = -34 + qq() * 46, x = -52 + qq() * 48; if (!unseen(x, z)) continue; m.makeRotationY(qq() * TAU).setPosition(x, 0, z); o.setMatrixAt(i, m); w.set([qq() * TAU, 3 + qq() * 2.9, (qq() - 0.35) * 0.42, qq()], i * 4); i++; } g.setAttribute('aB', new THREE.InstancedBufferAttribute(w, 4)); o.frustumCulled = false; scene.add(shade(o)); road.push(o); }
  const dust = { uAt: { value: V() }, uPet: { value: PETAL }, uLift: { value: 0 }, uThin: { value: 1 }, ...seaOf(V(), 1) }, wind = flock(petalSkin(tex)); scene.add(wind.g);
  { const qq = rng(23), n = 90, st = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.07, 1, 6).translate(0, -0.5, 0), green, n), hd = mesh(kinds[0].geometry, om, n); for (let i = 0; i < n; ) { const z = -32 + qq() * 38, x = -46 + qq() * 40; if (!unseen(x + 1.6, z) || (z > -3 && x < -8)) continue; const y = 4.3 + qq() * 1.5, k = 0.7 + qq() * 0.45; m.compose(V(x, y, z), new Q4().setFromUnitVectors(V(0, 0, 1), V((qq() - 0.5) * 0.9, 0.6 + qq() * 0.8, 0.6).normalize()), V(k, k, k)); hd.setMatrixAt(i, m); m.compose(V(x, y - 0.1, z), new Q4(), V(1, y, 1)); st.setMatrixAt(i, m); i++; } hd.frustumCulled = st.frustumCulled = false; scene.add(shade(hd), shade(st)); road.push(hd, st); }
  const blow = (t) => { road.forEach((o) => (o.visible = t < -CALM)); wind.update(t); dust.uSeaT.value = t; dust.uSeaTop.value = 8.6 - 10.5 * smooth(IN + 0.5, IN + 5.3, t); dust.uSeaD.value = 1 - smooth(IN + 2.6, IN + 6, t); dust.uHide.value = 1 - smooth(IN + 0.8, IN + 3.8, t); };
`;
for (const f of ['film-blast.js', 'film-way.js']) fs.copyFileSync(require('path').join(__dirname, f), f);
make('loop.js', [
  ["import { wreck, FACADE, BOOM } from './wreck.js';", "import { wreck, shards, FACADE, BOOM } from './film-blast.js';\nimport { CALM, BACK, IN, TURN, K, STAND, ORIGIN, way, turned, leader, petalSkin, flock, seaOf, SEA } from './film-way.js';"],
  ['NEAR = 480', 'NEAR = 640'],
  ['CUT = { sky: 5.2', 'CUT = { sky: 5.6'],
  [GUST, LOOP],
  ['  const base = new Q4().setFromUnitVectors(V(0, 0, 1), FACE)', SCRAPS + '\n  const base = new Q4().setFromUnitVectors(V(0, 0, 1), FACE)'],
  ['hero.L = 1.72; hero.ang = 1.02;', 'hero.L = 1.72; hero.ang = 1.02; hero.ax = V(0.1, -0.45, 0.9).normalize();\n  Object.assign(petals[7], { off: 1.1, v: V(2.7, 1.5, 1.5), sp: 4 }); Object.assign(petals[21], { off: 1.95, v: V(4.5, 2.4, 0.8), sp: 5 });'],
  ['const t = tt > CUT.dust ? tt - T : tt; a.uTime.value = t;', 'const t = tt; blow(t); a.uTime.value = t;'],
  ['const d = tt > CUT.dust ? 1 - smooth(CUT.dust + 0.05, T - 0.1, tt) : 0;', 'const d = 0;'],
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
  [AIM, 'eye.x += gust(t) * 0.4 * (1 - f); aim.x += gust(t) * 0.62; if (t < -CALM) { eye.add(way(t).sub(STAND)); const d = turned(aim.clone().sub(eye), t); aim.copy(eye).add(d); } const sharp = smooth(-9.7, -7.6, t), flower = eye.distanceTo(V(0, 6.1, 0.25)), near = t < -CALM ? eye.distanceTo(leader(Math.min(t, IN + 3.4))) : flower; ' + AIM],
  ['focus: lerp(eye.distanceTo(V(0, 6.1, 0.25)), eye.distanceTo(heroAt), f), lens: 0.13', 'focus: lerp(lerp(near, flower, sharp), eye.distanceTo(heroAt), f), lens: 0.13'],
  ['mat: develop(a), center: V(0, 3.4, -2)', 'mat: develop({ ...a, ...dust }, DUST), center: mid'],
  ['const d = 0;', 'mid.copy(mid0).lerp(heroAt, smooth(4.9, 5.6, t)); dust.uAt.value.copy(heroAt); dust.uLift.value = lift(t); mid.lerp(leader(t), t < -CALM ? 1 - smooth(IN + 0.5, IN + 2.2, t) : 0); const d = 0;'],
  ['0.6 * (1 - smooth(CUT.sky, CUT.sky + 0.5, t))', '0'],
  // over the clouds: everything begins as the meadow left it
  ['function world() {', 'function world(ride, was, back) {'],
  ["scene.add(dome(a, '{ vec2 p=d.xz/(d.y+0.1);", "const uMet = { value: 1 }, sky = dome({ ...a, uMet }, 'vec3 c0=c; { vec2 p=d.xz/(d.y+0.1);"],
  ["smoothstep(0.03,0.3,d.y)*0.6); }'));", "smoothstep(0.03,0.3,d.y)*0.6); } vec3 c1=c; c=c0; { vec2 p=d.xz/(d.y+0.12); float f=fbm(vec3(p*0.16,0.4))*0.7+fbm(vec3(p*0.42+3.0,0.2))*0.3; c=mix(c,uHor*1.25+uSunCol*0.25,smoothstep(0.5,0.78,f)*smoothstep(0.02,0.25,d.y)*0.75); } c=mix(c,c1,uMet);'); sky.material.fragmentShader = 'uniform float uMet; ' + sky.material.fragmentShader; scene.add(sky);\n  const is = { sun: a.uSun.value.clone(), sunCol: a.uSunCol.value.clone(), zen: a.uZen.value.clone(), hor: a.uHor.value.clone(), light: L.sun.color.clone() }, soil = L.hemi.groundColor.clone(), grassy = C('#7a7434');\n  const gone = (t) => smooth(TURN - 3.4, TURN, t), tone = (t) => { const w = t > CUT.hit ? 1 - gone(t) : met(t); uMet.value = w; a.uSun.value.copy(was.sun).lerp(is.sun, w).normalize(); a.uSunCol.value.copy(was.sunCol).lerp(is.sunCol, w); a.uZen.value.copy(was.zen).lerp(is.zen, w); a.uHor.value.copy(was.hor).lerp(is.hor, w); L.sun.color.copy(was.light).lerp(is.light, w); L.sun.intensity = lerp(6.5, 6.2, w); L.hemi.groundColor.copy(grassy).lerp(soil, w); L.hemi.intensity = lerp(1.1, 0.8, w); L.sun.shadow.normalBias = L.sky.shadow.normalBias = lerp(t > CUT.hit ? 0.24 : 0.1, 1.2, w); a.uFog.value = lerp(t > CUT.hit ? 0.00027 : 0.0019, 0.00014, w); };"],
  ['const pt = canvas(512, 2048, petalPaint)', 'const pt = canvas(256, 1024, petalPaint)'],
  ['P = (t) => V(...path(Math.min(t, CUT.hit))),', 'TOP = lift(9), P = (t) => V(...path(Math.min(t, CUT.hit))).add(V(0, (lift(t) - TOP) * LEN * 0.8, 0)),'],
  ['tum = Math.pow(1 - smooth(4.6, 7.9, s), 1.5)', 'tum = o === hero ? 0 : Math.pow(1 - smooth(4.6, 7.9, s), 1.5)'],
  ['uT.value = 1 - smooth(6.1, 7.6, t); };', `const w = met(t); uT.value = (1 - smooth(6.1, 7.6, t)) * lerp(1.15 / 1.1, 1, w); skin.sheen = 0.4 * (1 - w); skin.sheenRoughness = 0.5; skin.bumpMap = pt; skin.bumpScale = 0.5 * (1 - w); skin.envMapIntensity = w; };
  /** The last petal as the meadow has it, for as long as it takes to become the one that turns into the missile. Its turning never takes a shorter way round. */
  let R = null; const goOn = (t) => { const w = met(t); R = w < 1 ? ride(t) : null; if (!R) return; const k = smooth(6.0, 8.5, t), q0 = R.q, q1 = hero.g.quaternion.clone(), c = clamp(q0.dot(q1), -0.9999, 0.9999), an = Math.acos(c), A = Math.sin((1 - w) * an) / Math.sin(an), B = Math.sin(w * an) / Math.sin(an); hero.g.quaternion.set(q0.x * A + q1.x * B, q0.y * A + q1.y * B, q0.z * A + q1.z * B, q0.w * A + q1.w * B).normalize(); hero.s.userData.shape(k, { L: LEN, bend: lerp(R.bend, 0.1, w), cup: lerp(R.cup, 0.55, w), wave: lerp(R.wave, 0.9, w) * (1 - k), ph: R.ph - 15 * area(CUT.sky, CUT.sky + MEET, t), wide: 0.135 }); hero.k = -1; };`],
  ['const flyUpdate = (t) => { prep(t); uB.value = -1;', 'const flyUpdate = (t) => { prep(t); tone(t); uB.value = -1; extra.uAt.value.copy(P(t)); extra.uLift.value = lift(t); extra.uThin.value = 1 - smooth(6.2, 8.1, t); fly.sunSize = lerp(0.03, 0.02, met(t)); fly.shutter = lerp(0.8, 0.6, met(t));'],
  ['place(hero, t); wing.forEach', 'place(hero, t); goOn(t); wing.forEach'],
  ['const eye = V(...rel(t)).add(p), h = V(...aim(t)).add(p)', 'const w = met(t), eye = V(...rel(t)), h = V(...aim(t)); if (R && w < 1) { eye.lerp(R.eye.clone().multiplyScalar(LEN), 1 - w); h.lerp(R.at.clone().multiplyScalar(LEN), 1 - w); } eye.add(p); h.add(p)'],
  ['fov: lerp(34, 58, smooth(9.4, 12, t))', 'fov: lerp(lerp(30, 34, w), 58, smooth(9.4, 12, t))'],
  ['lens: 0.16 * (1 - smooth(9.5, 10.5, t))', 'lens: lerp((0.13 * LEN) / PETAL, 0.16, w) * (1 - smooth(9.5, 10.5, t))'],
  // the blast: a town that answers the shock
  ['1 - smooth(50, NEAR + 20, r)]; }, a.uTime); pieces.visible = false; scene.add(pieces);', 'Math.max(0.05, 1 - smooth(60, 570, r))]; }, a.uTime); pieces.visible = false; scene.add(pieces); const glass = shards(list.filter(([x, z]) => Math.hypot(x, z) < 900), (x, z) => { const r = Math.hypot(x, z); return [CUT.hit + 0.04 + r / 310, 0, 0, Math.max(0.05, 1 - smooth(60, 700, r))]; }, a.uTime); pieces.add(glass);'],
  ['al=min(0.07/max(abs(dot(rd,n)),0.07),1.0)*0.5*exp(-uBlast*1.7)', 'al=min(0.05/max(abs(dot(rd,n)),0.05),1.0)*0.2*exp(-uBlast*3.2)*smoothstep(0.42,0.6,n3(n*1.7).r)'],
  ['const fallUpdate = (t) => {', "const wind = flock(petalSkin(pt)); wind.g.position.copy(ORIGIN); wind.g.scale.setScalar(K); scene.add(wind.g);\n  /** The meadow's clock, from the city's. */\n  const over = (t) => t - TURN + IN;\n  const fallUpdate = (t) => { tone(t); extra.uThin.value = 0; const o = over(t), g = smooth(TURN - 1.3, TURN - 0.1, t); wind.update(o); extra.uSeaT.value = o; extra.uSeaD.value = smooth(TURN - 4.2, TURN - 2.8, t); extra.uSeaTop.value = 8.6 * smooth(TURN - 4.2, TURN - 0.9, t); extra.uSeaR.value = 15 * Math.pow(t - CUT.hit, 0.62) + 280 * Math.pow(smooth(TURN - 3, TURN - 0.4, t), 2); fall.radius = lerp(1000, 11 * K, g); fall.center = V(0, 60, 150).lerp(leader(o).multiplyScalar(K).add(ORIGIN), g); fall.sunSize = lerp(0.02, 0.03, g);"],
  ['print: { ex: lerp(1.08, 0.88, smooth(5.4, 8.5, t)), left: 0.34, sat: 1.12 }', 'print: { ex: lerp(lerp(0.98, 1.05, w), 0.88, smooth(6.2, 8.7, t)), left: lerp(0.3, 0.34, w), sat: lerp(1.16, 1.12, w) }'],
  ['print: { ex: 0.86, left: 0.34, sat: 1.12 }', 'print: { ex: lerp(0.86, 0.98, smooth(TURN - 1.6, TURN - 0.1, t)), left: lerp(0.34, 0.3, smooth(TURN - 1.6, TURN - 0.1, t)), sat: lerp(1.12, 1.16, smooth(TURN - 1.6, TURN - 0.1, t)) }'],
  ['uniform float uTrail;', 'uniform float uTrail; ${WISP} ${SEA}'],
  ['return vec4(L,T); }`;\n\nfunction world', 'wisp(ro,rd,tm,j,L,T); sea(ro,rd,tm,j,L,T); return vec4(L,T); }`;\n\nfunction world'],
  ['uTrail: { value: 0 } };', 'uTrail: { value: 0 }, uAt: { value: V() }, uPet: { value: LEN }, uLift: { value: 0 }, uThin: { value: 0 }, ...seaOf(ORIGIN, K) };'],
  ['uB.value = Math.max(0.001, e); extra.uCover.value = 0;', 'uB.value = Math.max(0.001, e); extra.uCover.value = 0;'],
  ['const d = smooth(CUT.dust - 1.5, CUT.dust - 0.05, t), w', 'const d = 0, w'],
  ['eye = V(-395 - e * 9, 128 + e * 5, 545 + e * 13)', 'eye = V(110 + e * 5, 158 + e * 6, 650 + e * 11)'],
  ['return { eye, at: V(-150 + k(51, 0), 118 + 105 * smooth(0.2, 4.2, e) + k(63, 1), 0), fov: 50, focus: 600, lens: 0.3,', 'const at = V(-95 + k(51, 0), 112 + 105 * smooth(0.2, 4.2, e) + k(63, 1), 0), g = gone(t); let focus = 600, lens = 0.3; if (g > 0) { const to = back(over(t)), d = at.clone().sub(eye).normalize().lerp(to.at.clone().sub(to.eye).normalize(), g); eye.lerp(to.eye.multiplyScalar(K).add(ORIGIN), g); at.copy(eye).add(d.multiplyScalar(100)); focus = lerp(focus, to.focus * K, g); lens = lerp(lens, to.lens * K, g); } return { eye, at, fov: lerp(50, 30, g), focus, lens,'],
], `const A = meadow(), W = world(A.ride, A.tone, A.look);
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
