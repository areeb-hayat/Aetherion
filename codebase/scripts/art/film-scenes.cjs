// The opening film of the game (public/film), made from the branding film's scenes: docs/branding/films on the branch claude/branding-13eb5c. In a copy of that folder, with ../boards beside it:
//   node <here>/film-scenes.cjs && node render.mjs film loop loop.mp4 1096 48 60 && node render.mjs film end rest.mp4 1096 64 60 && node render.mjs still end 2.8 home.jpg 192 1462
// (a few dots too large, and cut to 1920 x 1080 and 2560 x 1440 from the middle: the edge of a picture is dark).
//   loop.js  one round of 28.8 seconds without a seam. The daisy stands in the wind; after 7.5 s the wind tears off one petal, then a second, then all; the last becomes the missile; the blast;
//            the camera flees from it and turns, the dust overtakes it from behind, and it comes out low over the meadow with the wind of the blast, dust and scraps rushing past it, slows down
//            at the daisy, and the dust thins out.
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
/** Dust that rolls by with the wind, in the meadow. */
const DUST = \`uniform float uDust;
float ddens(vec3 p){ vec3 w=p-vec3(11.0,0.7,-17.0)*uTime; float a=n3(w*vec3(0.022,0.034,0.03)).r*0.62+n3(w*vec3(0.06,0.085,0.075)+0.3).g*0.38; return smoothstep(0.6-0.2*uDust,0.8-0.14*uDust,a)*exp(-max(p.y-2.0,0.0)*0.03); }
vec4 march(vec3 ro,vec3 rd,float tm,float j){ vec3 L=vec3(0); float T=1.0; if(uDust<=0.001) return vec4(L,T); float far=min(tm,62.0), mu=max(dot(rd,uSun),0.0); for(int i=0;i<18;i++){ float a=(float(i)+j)/18.0, t=far*a*a, st=far*2.0*a/18.0; vec3 p=ro+rd*t; float d=ddens(p); if(d>0.01){ float o=ddens(p+uSun*2.5); vec3 c=vec3(0.92,0.74,0.56)*(0.4+0.72*exp(-o*2.6))+uSunCol*0.22*pow(mu,4.0); float al=1.0-exp(-d*st*0.17*uDust); L+=T*al*c; T*=1.0-al; if(T<0.02) break; } } return vec4(L,T); }\`;`;
const SCRAPS = `
  const road = [];
  /** The way of the camera over the meadow: in fast from behind on the left, slower and slower, to where it stands before the flower. */
  const flight = (t) => { const u = clamp((t - IN) / 3.9, 0, 1), k = Math.pow(1 - u, 3); return V(-2.0 - 9.5 * k, 6.45 + 1.5 * k - 0.9 * Math.sin(u * Math.PI) * (1 - u), 9.3 + 19 * k); };
  // the meadow under that way: grass, and daisies to pass. From the camera's place before the flower none of it is in the picture.
  { const n = 46000, g = blade.clone(), o = mesh(g, gm, n), w = new Float32Array(n * 4), qq = rng(57); for (let i = 0; i < n; i++) { const z = 7 + qq() * 32, x = -40 + qq() * 58; m.makeRotationY(qq() * TAU).setPosition(x, 0, z); o.setMatrixAt(i, m); w.set([qq() * TAU, (3 + qq() * 2.9) * 0.78, (qq() - 0.35) * 0.42, qq()], i * 4); } g.setAttribute('aB', new THREE.InstancedBufferAttribute(w, 4)); o.frustumCulled = false; scene.add(shade(o)); road.push(o); }
  // what the wind of the blast carries by: scraps, splinters, blades of grass, a few petals. The last is gone before the round begins again.
  const dust = { uDust: { value: 0 } }, rs = rng(91), bits = [[new THREE.BoxGeometry(1, 0.7, 0.12), 150, '#3a332c', 0.05, 0.2], [new THREE.BoxGeometry(0.1, 1, 0.1), 100, '#4d3f2f', 0.12, 0.4], [new THREE.PlaneGeometry(0.09, 1, 1, 3), 170, '#8a8f3c', 0.2, 0.55], [new THREE.CircleGeometry(0.5, 10).scale(0.32, 1, 1), 44, '#f4eee0', 0.5, 0.95]].map(([g, n, col, lo, hi]) => {
    const o = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, side: THREE.DoubleSide, emissive: col, emissiveIntensity: col === '#f4eee0' ? 0.45 : 0 }), n); o.frustumCulled = false; scene.add(shade(o, true, true));
    return { o, l: Array.from({ length: n }, () => ({ at: IN - 0.5 + Math.pow(rs(), 1.2) * 3.3, v: 15 + rs() * 13, side: (rs() - 0.5) * 13, y: (rs() - 0.6) * 5, up: (rs() - 0.5) * 1.6, w: 0.3 + rs() * 0.9, f: 2 + rs() * 4, s: lo + rs() * rs() * (hi - lo), ax: V(rs() - 0.5, rs() - 0.5, rs() - 0.5).normalize(), sp: 5 + rs() * 16, ph: rs() * TAU })) };
  });
  { const qq = rng(23), n = 60, st = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.07, 1, 6).translate(0, -0.5, 0), green, n), hd = mesh(kinds[0].geometry, om, n); for (let i = 0; i < n; i++) { const z = 10.5 + qq() * 24, c = -2 - (9.5 * (z - 9.3)) / 19, side = qq() < 0.5 ? -1 : 1, x = c + side * (1.6 + qq() * 11), y = 4.1 + qq() * 1.5, k = 0.7 + qq() * 0.4; m.compose(V(x, y, z), new Q4().setFromUnitVectors(V(0, 0, 1), V((qq() - 0.5) * 0.9, 0.7 + qq() * 0.8, 0.6).normalize()), V(k, k, k)); hd.setMatrixAt(i, m); m.compose(V(x, y - 0.1, z), new Q4(), V(1, y, 1)); st.setMatrixAt(i, m); } hd.frustumCulled = st.frustumCulled = false; scene.add(shade(hd), shade(st)); road.push(hd, st); }
  const blow = (t) => { const on = t < -6.4; road.forEach((o) => (o.visible = on)); bits.forEach(({ o, l }) => { o.visible = on; if (!on) return; const q1 = new Q4(), m1 = new M4(); l.forEach((b, i) => { const s = t - b.at, e = flight(b.at), k = b.s * (1 - smooth(-7.3, -6.5, t)); m1.compose(V(e.x + b.side * 0.84 + s * b.v * 0.54, e.y + b.y + s * b.up + Math.sin(s * b.f + b.ph) * b.w * 0.5, e.z + b.side * 0.54 - s * b.v * 0.84), q1.setFromAxisAngle(b.ax, b.ph + s * b.sp), V(k, k, k)); o.setMatrixAt(i, m1); }); o.instanceMatrix.needsUpdate = true; }); };
`;
make('loop.js', [
  [GUST, LOOP],
  ['  const base = new Q4().setFromUnitVectors(V(0, 0, 1), FACE)', SCRAPS + '\n  const base = new Q4().setFromUnitVectors(V(0, 0, 1), FACE)'],
  ['hero.L = 1.72; hero.ang = 1.02;', 'hero.L = 1.72; hero.ang = 1.02;\n  Object.assign(petals[7], { off: 1.1, v: V(2.7, 1.5, 1.5), sp: 4 }); Object.assign(petals[21], { off: 1.95, v: V(4.5, 2.4, 0.8), sp: 5 });'],
  ['const t = tt > CUT.dust ? tt - T : tt; a.uTime.value = t;', 'const t = tt; blow(t); dust.uDust.value = 1 - smooth(IN + 0.9, -6.7, t); a.uTime.value = t;'],
  ['const d = tt > CUT.dust ? 1 - smooth(CUT.dust + 0.05, T - 0.1, tt) : 0;', 'const d = Math.pow(1 - smooth(IN - 0.02, IN + 0.8, t), 1.6);'],
  ['0.6 * smooth(4.85, CUT.sky, tt)', 'smooth(4.75, CUT.sky - 0.02, t)'],
  // out of the turn: the camera still swings at the speed it had in the city, comes to rest on the flower, and only then finds the focus
  ['const t = tt > CUT.dust ? tt - T : tt, push = smooth(-1.5, 4, t)', 'const t = tt, push = lerp(smooth(-9, 5, t), 1, smooth(0, 4, t))'],
  [AIM, 'eye.x += gust(t) * 0.4 * (1 - f); aim.x += gust(t) * 0.62; const w = flight(t); eye.add(w.sub(V(-2.0, 6.45, 9.3))); const u = clamp((t - IN) / 2.7, 0, 1), left = ((SPIN * 2.7) / 3) * Math.pow(1 - u, 3); if (left > 0) { const d = aim.clone().sub(eye).applyAxisAngle(V(0, 1, 0), left); aim.copy(eye).add(d); } const sharp = smooth(-9.7, -7.7, t); ' + AIM],
  ['focus: lerp(eye.distanceTo(V(0, 6.1, 0.25)), eye.distanceTo(heroAt), f), lens: 0.13', 'focus: lerp(lerp(3.2, eye.distanceTo(V(0, 6.1, 0.25)), sharp), eye.distanceTo(heroAt), f), lens: 0.13'],
  ['mat: develop(a), center: V(0, 3.4, -2)', 'mat: develop({ ...a, ...dust }, DUST), center: V(0, 3.4, -2)'],
  ['0.6 * (1 - smooth(CUT.sky, CUT.sky + 0.5, t))', '1 - smooth(CUT.sky + 0.02, CUT.sky + 0.75, t)'],
  ['print: { ex: lerp(1.08, 0.88, smooth(5.4, 8.5, t)), left: 0.34, sat: 1.12 }', 'print: { ex: lerp(lerp(0.98, 1.08, smooth(5.2, 6, t)), 0.88, smooth(5.6, 8.5, t)), left: lerp(0.3, 0.34, smooth(5.2, 6.2, t)), sat: lerp(1.16, 1.12, smooth(5.2, 6.2, t)) }'],
  ['print: { ex: 0.86, left: 0.34, sat: 1.12 }', 'print: { ex: lerp(0.86, 0.98, smooth(TURN - 1.6, TURN - 0.1, t)), left: lerp(0.34, 0.3, smooth(TURN - 1.6, TURN - 0.1, t)), sat: lerp(1.12, 1.16, smooth(TURN - 1.6, TURN - 0.1, t)) }'],
  // the flight from the blast: its dust, near by, comes from behind and goes past
  ['uniform float uTrail;', 'uniform float uTrail; uniform float uRush;'],
  ['return vec4(L,T); }`;\n\nfunction world', 'if(uRush>0.001){ vec3 A=vec3(0); float B=1.0, fr=min(tm,1500.0); for(int i=0;i<16;i++){ float a=(float(i)+j)/16.0, t=fr*a*a, st=fr*2.0*a/16.0; vec3 p=ro+rd*t, w=p-vec3(-0.59,0.02,0.81)*460.0*uTime; float n=n3(w*vec3(0.0011,0.0017,0.0011)).r*0.6+n3(w*vec3(0.0029,0.004,0.0029)+0.3).g*0.4, d=smoothstep(0.78-0.36*uRush,0.96-0.3*uRush,n)*exp(-max(p.y-60.0,0.0)*0.0035); if(d>0.01){ float o=n3((w+uSun*90.0)*vec3(0.0011,0.0017,0.0011)).r; vec3 c=vec3(0.92,0.74,0.56)*(0.45+0.95*(1.0-o)); float al=1.0-exp(-d*st*0.009*uRush); A+=B*al*c; B*=1.0-al; if(B<0.02) break; } } L=A+B*L; T*=B; }\n  return vec4(L,T); }`;\n\nfunction world'],
  ['uTrail: { value: 0 } };', 'uTrail: { value: 0 }, uRush: { value: 0 } };'],
  ['uB.value = Math.max(0.001, e); extra.uCover.value = 0;', 'uB.value = Math.max(0.001, e); extra.uRush.value = smooth(TURN - 2.7, TURN - 0.4, t); extra.uCover.value = 0;'],
  ['const d = smooth(CUT.dust - 1.5, CUT.dust - 0.05, t), w', 'const d = Math.pow(smooth(TURN - 1, TURN - 0.03, t), 2.2), w'],
  ['return { eye, at: V(-150 + k(51, 0), 118 + 105 * smooth(0.2, 4.2, e) + k(63, 1), 0), fov: 50', 'const u = clamp((t - (TURN - FLEE)) / FLEE, 0, 1); eye.add(V(-0.59, -0.1, 0.81).multiplyScalar(420 * u * u * u)); const at = V(-150 + k(51, 0), 118 + 105 * smooth(0.2, 4.2, e) + k(63, 1), 0); if (u > 0) { const d = at.clone().sub(eye).applyAxisAngle(V(0, 1, 0), ((-SPIN * FLEE) / 2.4) * Math.pow(u, 2.4)); d.y -= 60 * u * u; at.copy(eye).add(d); } return { eye, at, fov: 50 - 8 * u * u'],
], `const A = meadow(), W = world();
  /** A piece of the round: from and to by the round's clock, \`off\` to the clock of the shot. */
  const cut = (shot, from, to, off, shutter) => Object.create(shot, { from: { value: from }, to: { value: to }, shutter: { value: shutter }, lit: { value: shot.lit, writable: true }, update: { value: (t) => shot.update(t + off) }, look: { value: (t) => shot.look(t + off) } });
  const a = CALM + CUT.sky, b = CALM + CUT.hit, c = CALM + TURN, all = c + BACK;
  return { T: all, shots: [cut(A, 0, a, -CALM, 0.8), cut(W.fly, a, b, -CALM, 0.6), cut(W.fall, b, c, -CALM, 0.8), cut(A, c, all + 1, -CALM - all, 0.8)] };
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
