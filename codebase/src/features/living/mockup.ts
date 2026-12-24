/**
 * The page where the owner looks at every piece and says yes or what to change. Controls on the left, the card of the piece on the right, in the
 * game's paper and ink. The answers stay in this browser and can be copied as plain text.
 */
import { NATIONS } from './look';
import type { PieceId } from './pieces';
import { SH, signSheet, SIGNS, SW } from './signs';
import { GROUPS, type Group } from './sites';
import type { Show } from './show';

export type Scene = 'board' | 'hills' | 'attacks' | 'fight';
interface Answer { ok: boolean; note: string }
interface Host { scene: Scene; show: Show | null; go: (x: number, z: number, far: number) => void; night: () => boolean; setNight: (on: boolean) => void; side: () => number; setSide: (n: number) => void; markers: () => boolean; setMarkers: (on: boolean) => void; again: () => void }
const KEY = 'daisy-living-answers', NAMES: Record<string, string> = { PAK: 'Pakistan', IRN: 'Iran', IND: 'India', USA: 'United States', CHN: 'China', RUS: 'Russia', GBR: 'United Kingdom', FRA: 'France', TUR: 'Turkey', SAU: 'Saudi Arabia', JPN: 'Japan', EGY: 'Egypt' };
const FACE: Record<string, PieceId> = { rifles: 'soldier', paras: 'canopy', swarm: 'quad' };
const CSS = `
.mk{--p:#f6f0e1;--q:#e9dfc8;--i:#2b2622;--a:#d9a23b;--g:#4a7045;--r:#a8382b;position:fixed;inset:0;pointer-events:none;font:500 14px/1.4 Inter,system-ui,sans-serif;color:var(--i)}
.mk.n{--p:#2a2723;--q:#38342e;--i:#efe6d2;--a:#b9862a;--g:#6d9a66;--r:#cf6250}
.mk *{box-sizing:border-box}.mk button,.mk textarea,.mk select{font:inherit;color:inherit}
.mk .box{position:absolute;pointer-events:auto;background:var(--p);border:2px solid var(--i);box-shadow:4px 4px 0 #1b1815cc}
.mk .left{left:16px;top:16px;bottom:16px;width:268px;display:flex;flex-direction:column}.mk .right{right:16px;top:16px;width:320px;padding:16px;max-height:calc(100vh - 32px);overflow:auto}
.mk button{background:var(--p) none;box-shadow:none;min-width:0;margin:0;display:block;transform:none;border:2px solid var(--i);min-height:40px;padding:0 12px;cursor:pointer;font-weight:600}.mk button:hover{background:var(--q)}.mk button[aria-pressed=true]{background:var(--a);color:#1f1b17}
.mk button:focus-visible,.mk textarea:focus-visible,.mk select:focus-visible{outline:3px solid var(--a);outline-offset:2px}
.mk .row{display:flex}.mk .row>*{flex:1;margin-left:-2px}.mk .row>*:first-child{margin-left:0}
.mk .tabs{border-bottom:2px solid var(--i)}.mk .tabs button{border-width:0 0 0 2px;margin:0}.mk .tabs button:first-child{border-left:0}
.mk .list{flex:1;overflow:auto;scrollbar-width:thin;scrollbar-color:var(--i) transparent}.mk .list h3{margin:0;position:sticky;top:0;z-index:1}
.mk .list h3 button{width:100%;padding:0 12px;text-align:left;border-width:0 0 1px;display:flex;justify-content:space-between;align-items:center;background:var(--q)}.mk .list h3 span{font-weight:500;opacity:.75;font-variant-numeric:tabular-nums}
.mk .list .it{width:100%;text-align:left;border:0;min-height:32px;padding:0 12px 0 16px;font-weight:500;display:flex;justify-content:space-between;align-items:center}.mk .it b{font-weight:700}.mk .it .y{color:var(--g)}.mk .it .c{color:var(--r)}.mk .it[aria-pressed=true] b{color:inherit}
.mk .foot{border-top:2px solid var(--i);padding:12px;display:grid;gap:8px}.mk select{width:100%;height:40px;background:var(--p);border:2px solid var(--i);padding:0 8px;font-weight:600}
.mk h2{margin:0 0 4px;font:700 22px/1.2 Inter,system-ui,sans-serif}.mk p{margin:0 0 12px;text-wrap:pretty}.mk .group{font-weight:600;opacity:.75;margin:0 0 2px}.mk canvas{display:block;margin:0 0 8px}
.mk textarea{width:100%;height:84px;background:var(--p);border:2px solid var(--i);padding:8px;resize:vertical;margin:8px 0;display:block}.mk textarea::placeholder{color:var(--i);opacity:.6}
.mk .yes[aria-pressed=true]{background:var(--g);color:#fff}.mk .no[aria-pressed=true]{background:var(--r);color:#fff}
@media (max-width:900px){.mk .left{width:200px}.mk .right{width:240px}}`;

export function mockup(root: HTMLElement, h: Host) {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (e instanceof HTMLButtonElement) e.dataset.plain = ''; return e; };
  let said: Record<string, Answer> = {}; try { said = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* a page of its own */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(said)); } catch { /* not kept */ } }, style = el('style'); style.textContent = CSS; const page = el('div', 'mk'), left = el('div', 'box left'), right = el('div', 'box right'); page.append(left, right); root.append(style, page);
  const items = h.show ? [...h.show.spots].map(([id, s]) => ({ id, ...s })) : [], order = GROUPS.flatMap((g) => items.filter((i) => i.item.group === g)), open = new Set<Group>([order[0]?.item.group]); const asks = h.scene === 'board' || h.scene === 'attacks'; let now = asks ? 0 : -1; const paints: (() => void)[] = [], paint = () => paints.forEach((f) => f());
  const button = (text: string, does: () => void, on?: () => boolean, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = () => { does(); paint(); }; if (on) paints.push(() => b.setAttribute('aria-pressed', String(on()))); return b; }, row = (...b: HTMLElement[]) => { const r = el('div', 'row'); r.append(...b); return r; };
  const tabs = row(...([['board', 'Pieces'], ['hills', 'Map'], ['attacks', 'Attacks'], ['fight', 'Fight']] as [Scene, string][]).map(([s, name]) => button(name, () => { if (s !== h.scene) { const q = new URLSearchParams(location.search); q.set('scene', s); location.search = q.toString().replace('living=', 'living'); } }, () => s === h.scene))); tabs.classList.add('tabs');
  const list = el('div', 'list'), foot = el('div', 'foot'); left.append(tabs); if (h.show) left.append(list); else left.style.bottom = 'auto'; left.append(foot);
  const show = (i: number) => { now = (Math.max(i, now < 0 ? 0 : i) + order.length) % order.length; const s = order[now]; open.add(s.item.group); h.go(s.x, s.z, s.far); draw(); paint(); list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); };
  const rows = () => { list.replaceChildren(); for (const g of GROUPS) { const l = order.filter((i) => i.item.group === g); if (!l.length) continue; const head = el('h3'), b = el('button'), done = l.filter((i) => said[i.id]).length; b.append(g, el('span', '', asks ? `${done} of ${l.length}` : String(l.length))); b.setAttribute('aria-expanded', String(open.has(g))); b.onclick = () => { if (open.has(g)) open.delete(g); else open.add(g); rows(); }; head.append(b); list.append(head); if (open.has(g)) for (const i of l) { const k = order.indexOf(i), r = el('button', 'it', i.item.name), a = said[i.id]; if (a) r.append(el('b', a.ok ? 'y' : 'c', a.ok ? 'Good' : 'Change')); r.setAttribute('aria-pressed', String(k === now)); r.onclick = () => show(k); list.append(r); } } }; paints.push(rows);
  const nations = el('select'); nations.setAttribute('aria-label', 'Whose units'); NATIONS.forEach((n, i) => { if (!i) return; const o = el('option', '', NAMES[n.id] ?? n.id); o.value = String(i); nations.append(o); }); nations.onchange = () => h.setSide(Number(nations.value)); paints.push(() => { nations.value = String(h.side()); });
  foot.append(row(button('Day', () => h.setNight(false), () => !h.night()), button('Night', () => h.setNight(true), h.night), button('Markers', () => h.setMarkers(!h.markers()), h.markers))); if (h.show) foot.append(nations); else foot.append(button('Fight again', h.again)); paints.push(() => page.classList.toggle('n', h.night()));
  const text = () => { const good = order.filter((i) => said[i.id]?.ok).map((i) => i.item.name), bad = order.filter((i) => said[i.id] && !said[i.id].ok).map((i) => `- ${i.item.name}: ${said[i.id].note || 'change it'}`), rest = order.length - good.length - bad.length; return [`Good (${good.length}): ${good.join(', ') || 'none'}`, `Change (${bad.length}):`, ...bad, `Not answered: ${rest}`].join('\n'); };
  if (asks) { const all = button('All the rest are good', () => { for (const i of order) said[i.id] ??= { ok: true, note: '' }; save(); draw(); }), copy = button('Copy my answers', () => { void navigator.clipboard.writeText(text()).then(() => { copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy my answers'; }, 1600); }, () => { copy.textContent = 'Could not copy'; }); }); foot.append(all, copy); }
  const draw = () => { right.replaceChildren(); const s = order[now]; right.style.display = s ? '' : 'none'; if (!s) return; const a = said[s.id], piece = FACE[s.id] ?? (s.id as PieceId), k = SIGNS.indexOf(piece); right.append(el('div', 'group', s.item.group), el('h2', '', s.item.name)); if (k >= 0) { const c = signSheet(k); c.style.width = `${SW * 0.8}px`; c.style.height = `${SH * 0.8}px`; right.append(el('div', 'group', 'Its marker, zoomed out'), c); } if (s.item.note && asks) right.append(el('p', '', s.item.note));
    if (asks) { const note = el('textarea'); note.placeholder = 'What should change?'; note.setAttribute('aria-label', 'What should change'); note.value = a?.note ?? ''; note.oninput = () => { said[s.id] = { ok: false, note: note.value }; save(); yes.setAttribute('aria-pressed', 'false'); no.setAttribute('aria-pressed', 'true'); }; note.onchange = rows; const yes = el('button', 'yes', 'Good'), no = el('button', 'no', 'Change'); yes.setAttribute('aria-pressed', String(!!a?.ok)); no.setAttribute('aria-pressed', String(!!a && !a.ok)); yes.onclick = () => { said[s.id] = { ok: true, note: '' }; save(); show(now + 1); }; no.onclick = () => { said[s.id] = { ok: false, note: note.value }; save(); yes.setAttribute('aria-pressed', 'false'); no.setAttribute('aria-pressed', 'true'); rows(); note.focus(); }; right.append(row(yes, no), note); }
    if (h.scene === 'attacks') { const again = button('Watch again', () => show(now)); again.style.width = '100%'; again.style.marginBottom = '8px'; right.append(again); } right.append(row(button('Back', () => show(now - 1)), button('Next', () => show(now + 1)))); };
  window.addEventListener('keydown', (e: KeyboardEvent) => { if (!order.length || (e.target as HTMLElement).closest?.('textarea,select')) return; if (e.key === 'ArrowRight') show(now + 1); else if (e.key === 'ArrowLeft') show(now - 1); });
  draw(); paint(); if (order.length && asks) show(0); return { paint };
}
