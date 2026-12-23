// Brings the map close to a province by name and says where it and its neighbours lie on the screen: node at.mjs Amritsar
import { execFileSync } from 'node:child_process';
const [, , name] = process.argv, d = (...a) => execFileSync('node', ['scripts/play/d.mjs', ...a]).toString();
const find = `(await import('/src/store/worldStore.ts')).useWorldStore.getState().provinces`;
d(`js (async()=>{const w=${find};const p=[...w.values()].find(q=>q.name===${JSON.stringify(name)});(await import('/src/map/mapControl.ts')).mapControl.focus(p.centroid[0],p.centroid[1],'close');return p.id})()`, 'wait 2500');
console.log(d(`js (async()=>{const w=${find};const p=[...w.values()].find(q=>q.name===${JSON.stringify(name)});const g=await import('/src/sim/graph.ts'),m=(await import('/src/map/mapControl.ts')).mapControl,U=(await import('/src/store/unitStore.ts')),u=U.useUnitStore.getState().units;return [p.id,...g.neighbours(p.id)].map(q=>{const o={x:0,y:0},c=w.get(q);m.project(c.centroid[0],c.centroid[1],o);return [c.name,U.controllerOf(q),Math.round(o.x),Math.round(o.y),u.filter(x=>x.location===q&&x.strength>0).length].join(' ')})})()`).split('\n').find((l) => l.startsWith('[')));
