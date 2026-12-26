/**
 * Our own wonder (docs/SPEC_REALISM.md 18.7). Its work is a national project (store/projects); here is where it may stand and what it will be. Once the
 * last stone is laid it is one of the landmarks of the world (store/ownLandmarks): from then on it gives what a landmark of its kind gives, to whoever holds the city.
 */
import { landmarksIn, wonderOn, LANDMARK_GIVES } from '@/config/landmarks';
import { OUR_WONDER, WONDER_FORMS, type WonderForm } from '@/config/ourWonder';
import type { Way } from '@/config/projects';
import { provinceGdp } from '@/sim/economy';
import { cityPeople, zonesOf } from '@/sim/zones';
import { playerActor } from '@/store/diplomacyStore';
import { citiesIn } from '@/store/ownNames';
import { startProject, useProjects } from '@/store/projects';
import { controllerOf } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

const kindOf = (form: WonderForm) => WONDER_FORMS[form].kind;

export interface WonderCity { pid: number; /** As its zone is called. */ zone: string; /** As we call it. */ name: string; people: number }
/** The cities of ours that can carry one, the largest first: on our own land, in our hands, and with a zone of their own. */
export function wonderCities(n: string): WonderCity[] {
  const w = useWorldStore.getState().provinces, out: WonderCity[] = [];
  for (const pid of provincesOf(n)) {
    if (controllerOf(pid) !== n) continue;
    const z = zonesOf(pid).filter((q) => q.g.includes('urban') && !wonderOn(q.id)).sort((a, b) => cityPeople(b) - cityPeople(a) || a.id - b.id)[0];
    if (z && w.get(pid)!.data.population >= OUR_WONDER.people) out.push({ pid, zone: z.n ?? '', name: citiesIn(pid)[0]?.name ?? w.get(pid)!.name, people: w.get(pid)!.data.population });
  }
  // a country of small towns has its capital at least
  if (!out.length) { const p = [...provincesOf(n)].filter((q) => controllerOf(q) === n && zonesOf(q).length).sort((a, b) => w.get(b)!.data.population - w.get(a)!.data.population)[0]; if (p !== undefined) { const z = zonesOf(p).find((q) => q.g.includes('urban')) ?? zonesOf(p)[0]; out.push({ pid: p, zone: z.n ?? '', name: citiesIn(p)[0]?.name ?? w.get(p)!.name, people: w.get(p)!.data.population }); } }
  return out.sort((a, b) => b.people - a.people || a.pid - b.pid);
}
/** One of each: a country has no use for a second tower of the same drawing. */
export const formTaken = (form: WonderForm): boolean => { const s = useProjects.getState(); return s.wonders.some((w) => w.form === form) || s.runs.some((r) => r.own?.form === form); };
/** What it would bring in a year from that city, before anything keeps visitors away. */
export function wonderBrings(form: WonderForm, pid: number) {
  const p = useWorldStore.getState().provinces.get(pid)!, g = LANDMARK_GIVES[kindOf(form)], out = provinceGdp(p.nationId ?? '', p.data.population, p.data.economy.resourceOutput, 1);
  return { trade: out * g.trade, output: out * g.output, living: g.living, trust: g.trust, calm: g.calm };
}
export const wonderName = (city: string, form: WonderForm, faith: number): string => { const { noun } = WONDER_FORMS[form].shape(faith); return `${city} ${noun}`; };
export function beginWonder(form: WonderForm, city: WonderCity, name: string, faith: number, way: Way): { ok: boolean; reason?: string } {
  const me = playerActor(), clean = name.replace(/\s+/g, ' ').trim().slice(0, OUR_WONDER.nameLength) || wonderName(city.name, form, faith), { piece, says } = WONDER_FORMS[form].shape(faith);
  if (!me || !wonderCities(me).some((c) => c.pid === city.pid)) return { ok: false, reason: 'Only in a city that is ours' };
  if (formTaken(form)) return { ok: false, reason: 'We have one of these' };
  if (landmarksIn(city.pid).some((l) => l.name.toLowerCase() === clean.toLowerCase())) return { ok: false, reason: 'Something there is called so already' };
  return startProject('wonder', way, me, { form, piece, says, name: clean, city: city.zone, pid: city.pid });
}
