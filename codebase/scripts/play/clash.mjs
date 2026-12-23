import fs from 'node:fs';
const src=fs.readFileSync('src/config/mapArt.ts','utf8');const list=[...src.slice(src.indexOf('countries:')).split(']')[0].matchAll(/#[0-9a-f]{6}/gi)].map(m=>m[0]);
const lab=h=>{let c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);let[x,y,z]=[.4124*c[0]+.3576*c[1]+.1805*c[2],.2126*c[0]+.7152*c[1]+.0722*c[2],.0193*c[0]+.1192*c[1]+.9505*c[2]].map((v,i)=>v/[.9505,1,1.089][i]).map(v=>v>.008856?Math.cbrt(v):7.787*v+16/116);return[116*y-16,500*(x-y),200*(y-z)]};
const d=(a,b)=>Math.hypot(...lab(a).map((v,i)=>v-lab(b)[i]));
let pairs=[];for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)pairs.push([d(list[i],list[j]).toFixed(1),list[i],list[j]]);pairs.sort((a,b)=>a[0]-b[0]);
console.log(list.length,'pastels for 276 countries; closest pairs',pairs.slice(0,8), 'under 20:',pairs.filter(p=>p[0]<20).length,'of',pairs.length);
