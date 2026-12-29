/* The map of the drawings: real land, in the colours of the game (config/mapLook.ts). */
const KIND={GRASSLAND:'#a3b47b',STEPPE:'#c5b786',SAVANNA:'#bbae6e',DESERT:'#e0c68c',FOREST:'#6b9560',RAINFOREST:'#4c8456',TAIGA:'#668d7d',TUNDRA:'#aab199',POLAR:'#e2e8e6',WETLAND:'#86ab93',SWAMP:'#77956f',MANGROVE:'#649577',HILLS:'#ab9d6a',HIGHLANDS:'#9d8763',MOUNTAINS:'#93877b',ALPINE:'#cdd2d3',COAST:'#c5b786'};
const LINE={PAK:'#2c7a4b',IND:'#e07b33',AFG:'#7f6aa8',IRN:'#8aa05a',CHN:'#c0504a'};
const pt=r=>r.map(p=>p[0]+' '+p[1]).join('L'),ring=r=>'M'+pt(r)+'Z',open=r=>'M'+pt(r);
const len=r=>{let s=0;for(let i=1;i<r.length;i++)s+=Math.hypot(r[i][0]-r[i-1][0],r[i][1]-r[i-1][1]);return s};
const mid=r=>{let a=0,x=0,y=0;for(let i=0,j=r.length-1;i<r.length;j=i++){const f=r[j][0]*r[i][1]-r[i][0]*r[j][1];a+=f;x+=(r[j][0]+r[i][0])*f;y+=(r[j][1]+r[i][1])*f}return[x/(3*a),y/(3*a)]};
const I=(k,s=24,c='')=>`<svg class="ic ${c}" viewBox="0 0 32 32" width="${s}" height="${s}">${ICON[k]||''}</svg>`;
const G=(k,x,y,s,c='#2b2622')=>`<g transform="translate(${x-s/2} ${y-s/2})scale(${s/32})" color="${c}">${ICON[k]||''}</g>`;
/** o: {d:'punjab'|'pak', box:[x,y,w,h], old, lines (thickness), over(svg, D), names} */
function map(o){const D=LAND[o.d],[x,y,w,h]=o.box||[0,0,D.W,D.H],u=w/(o.px||1200),has=r=>{let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const p of r){a=Math.min(a,p[0]);b=Math.max(b,p[0]);c=Math.min(c,p[1]);d=Math.max(d,p[1])}return b>x&&a<x+w&&d>y&&c<y+h};
 let s=`<svg class="map" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="xMidYMid slice"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#7ba6a8"/>`;
 for(const z of D.foreign)if(has(z.r))s+=`<path d="${ring(z.r)}" fill="${KIND[z.t]||'#c5b786'}" stroke="${KIND[z.t]||'#c5b786'}" stroke-width="${u}"/>`;
 s+=`<g opacity=".45">`;for(const z of D.foreign)if(has(z.r))s+=`<path d="${ring(z.r)}" fill="#d8ccb0"/>`;s+=`</g>`;
 for(const z of o.old?D.old:D.zones)if(z.r&&has(z.r))s+=`<path d="${ring(z.r)}" fill="${KIND[z.t]||'#c5b786'}" stroke="${KIND[z.t]||'#c5b786'}" stroke-width="${u}"/>`;
 s+=`<image href="${o.d}-shade.png" x="0" y="0" width="${D.W}" height="${D.H}" opacity=".55"/>`;
 if(o.under)s+=o.under(D,u,has);
 if(o.old){s+=`<g fill="none" stroke="#2b2622" stroke-opacity=".38" stroke-width="${1.1*u}">`;for(const z of D.old)if(has(z.r))s+=`<path d="${ring(z.r)}"/>`;s+=`</g>`;
  s+=outline(D,u,has)}
 for(const l of D.rivers)if(l.w>=(o.riv??.2)&&has(l.p)){const t=(1.2+5.5*l.w)*u*(o.rw||1);s+=`<path d="${open(l.p)}" fill="none" stroke="#2b2622" stroke-opacity=".7" stroke-width="${t+1.4*u}" stroke-linejoin="round"/><path d="${open(l.p)}" fill="none" stroke="#5f97a3" stroke-width="${t}" stroke-linejoin="round"/>`}
 if(!o.old){const g={zone:[1,.4],prov:[2.6,.9]};for(const k of['zone','prov']){s+=`<g fill="none" stroke="#2b2622" stroke-opacity="${g[k][1]}" stroke-width="${g[k][0]*u}" stroke-linejoin="miter">`;for(const a of D.arcs)if(a.k===k&&has(a.s))s+=`<path d="${open(a.s)}"/>`;s+=`</g>`}
  for(const a of D.arcs)if(a.k==='state'&&has(a.s)&&a.s.length>1&&len(a.s)>14&&(a.l>=0||o.d==='pak'))s+=`<path d="${open(a.s)}" fill="none" stroke="#241f18" stroke-width="${6*u}"/><path d="${open(a.s)}" fill="none" stroke="#2c7a4b" stroke-width="${3.4*u}"/>`}
 if(o.over)s+=o.over(D,u,has);
 if(o.names!==false)for(const c of D.towns)if(c.pop>=(o.least??250000)&&c.x>x&&c.x<x+w&&c.y>y&&c.y<y+h)s+=`<g font-size="${13*u}" font-weight="600"><rect x="${c.x-4*u}" y="${c.y-4*u}" width="${8*u}" height="${8*u}" fill="#2b2622" stroke="#f6f0e1" stroke-width="${1.4*u}"/><text x="${c.x+8*u}" y="${c.y+4.5*u}" fill="#2b2622" stroke="#f6f0e1" stroke-width="${3*u}" paint-order="stroke">${c.n}</text></g>`;
 return s+(o.top?o.top(D,u,has):'')+`</svg>`}
/** Old provinces: every edge that two zones of different provinces share, or none shares. */
function outline(D,u,has){const m=new Map();for(const z of D.old)for(let i=0;i<z.r.length;i++){const a=z.r[i],b=z.r[(i+1)%z.r.length],k=[a.join(),b.join()].sort().join('|');const v=m.get(k);v?v.push(z.p):m.set(k,[z.p])}let s=`<path fill="none" stroke="#2b2622" stroke-opacity=".9" stroke-width="${2.6*u}" d="`;for(const[k,v]of m)if(v.length===1||v[0]!==v[1]){const[a,b]=k.split('|');s+=`M${a.replace(',',' ')}L${b.replace(',',' ')}`}return s+`"/>`}
