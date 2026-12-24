/** A picture before a word (docs/SPEC_SHIP.md 6 and 7): what can be done to a country has its own icon and its place, war stands apart, a list of countries shows their flags, and the war map carries no words. */
import { createElement, type ComponentType } from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { ACTIONS } from '@/config/diplomacy';
import { TOPICS, type TopicId } from '@/config/hud';
import { DiplomacyCard } from '@/features/diplomacy/DiplomacyCard';
import { DRAW, LOOK } from '@/features/fx/effects';
import { FX_TYPES } from '@/features/fx/fxStore';
import { Marker } from '@/features/fx/shapes';
import { TopicBody } from '@/features/hud/Topics';
import { Market } from '@/features/trade/Market';
import { actsOn, GROUP_ORDER, worthDoing, WORTH_SHOWN } from '@/store/countryActs';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { ART } from '@/ui/icons/art';
import { useSections } from '@/ui/kit/shell';

interface Kit { run: (name: string, fn: () => void) => void; ok: (cond: boolean, what: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void }
const html = (c: unknown, props: Record<string, unknown> = {}): string => renderToStaticMarkup(createElement(c as ComponentType<Record<string, unknown>>, props));
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : /\.tsx$/.test(f.name) ? [`${dir}/${f.name}`] : []));
const WEEK = 7 / 365;

export function pictureChecks({ run, ok, freshCampaign, play }: Kit) {
  const D = () => useDiplomacyStore.getState(), unfold = () => useSections.setState({ open: Object.fromEntries([...GROUP_ORDER.map((g) => `card.acts.${g}`), 'card.country'].map((k) => [k, true])) });
  const acts = (h: string) => [...h.matchAll(/data-act="([a-z_]+)"/g)].map((m) => m[1]);
  /** The part of the card between one group's head and the next. */
  const part = (h: string, g: string) => h.slice(h.indexOf(`data-acts="${g}"`)).split(/data-section="/)[0];

  run('pictures: 1. every act towards a country has an icon of its own, a group and a name in sentence case', () => {
    const icons = ACTIONS.map((a) => a.icon), twice = icons.filter((x, i) => icons.indexOf(x) !== i);
    ok(icons.every((i) => i in ART) && !twice.length, `${ACTIONS.length} acts, ${new Set(icons).size} icons${twice.length ? `; twice: ${twice.join(', ')}` : ''}`);
    ok(ACTIONS.every((a) => GROUP_ORDER.includes(a.group)) && GROUP_ORDER.every((g) => ACTIONS.some((a) => a.group === g)), GROUP_ORDER.map((g) => `${g} ${ACTIONS.filter((a) => a.group === g).length}`).join(', '));
    const loud = ACTIONS.filter((a) => /^[a-z]/.test(a.label) || / [A-Z]/.test(a.label)).map((a) => a.label); ok(!loud.length, `sentence case${loud.length ? `: not ${loud.join(', ')}` : ''}`);
    ok(ACTIONS.filter((a) => a.effect.war).every((a) => a.group === 'force'), 'what begins a war is under force');
  });

  run('pictures: 2. the card of a country: every act can be reached, few come first, and war is never among them', () => {
    freshCampaign('IND'); unfold();
    let seenWar = false;
    for (const them of ['PAK', 'RUS', 'BTN', 'USA']) {
      const all = actsOn(them), first = worthDoing(them, all), h = html(DiplomacyCard, { targetNationId: them });
      ok(ACTIONS.every((a) => GROUP_ORDER.some((g) => g === a.group && acts(part(h, g)).includes(a.id))), `${them}: all ${ACTIONS.length} acts are there, each in its group`);
      ok(first.length > 0 && first.length <= WORTH_SHOWN && first.every((a) => a.ok && a.def.group !== 'force'), `${them}: first ${first.map((a) => a.def.label).join(', ')}`);
      const box = h.indexOf('data-testid="acts-war"'), war = all.filter((a) => a.ok && a.def.effect.war);
      if (war.length) { seenWar = true; ok(box > h.indexOf('data-acts="force"') && war.every((a) => h.indexOf(`data-act="${a.def.id}"`) > box) && acts(h.slice(box)).slice(0, war.length).every((x) => ACTIONS.find((a) => a.id === x)!.effect.war), `${them}: ${war.map((a) => a.def.label).join(' and ')} in the red frame, nothing else beside them`); }
      const bare = [...h.matchAll(/<button[^>]*data-act="([a-z_]+)"[^>]*>([\s\S]*?)<\/button>/g)].filter((m) => !m[2].includes('<svg')); ok(!bare.length, `${them}: every one is a picture${bare.length ? `, but not ${bare[0][1]}` : ''}`);
      const shut = [...h.slice(h.indexOf('data-testid="acts-closed"')).matchAll(/<button[^>]*data-act="[a-z_]+"[^>]*aria-label="([^"]*)"/g)]; ok(shut.every((m) => /: .{4,}/.test(m[1])), `${them}: what we cannot do says why (${shut.length})`);
    }
    ok(seenWar, 'a war could be begun with one of them, and the frame was seen');
    D().aiAct('IND', 'PAK', 'declare_war', 'test'); play(WEEK);
    const h = html(DiplomacyCard, { targetNationId: 'PAK' }); ok(ACTIONS.every((a) => acts(h).includes(a.id)), 'at war too');
    useSections.setState({ open: {} });
  });

  run('pictures: 3. each seller is a flag with a bar of what it has on sale', () => {
    freshCampaign('IND'); play(WEEK * 2);
    const h = html(Market, { me: 'IND', res: 'OIL' }), rows = h.split(/(?=<[a-z]+[^>]*data-seller=")/).slice(1);
    ok(rows.length >= 3 && rows.every((r) => /data-country="[A-Z]{3}"/.test(r) && /data-stock/.test(r) && /width:[\d.]+%/.test(r)), `${rows.length} sellers of oil, each with its flag and its bar`);
    ok(!/type="radio"|role="radio"/.test(h), 'no round dots');
  });

  run('pictures: 4. the war map carries no words: each event is a picture', () => {
    ok(FX_TYPES.every((t) => LOOK[t].icon in ART) && new Set(FX_TYPES.map((t) => LOOK[t].icon)).size === FX_TYPES.length, `${FX_TYPES.length} kinds, each its own icon`);
    const said = FX_TYPES.flatMap((t) => { const at = { fx: { key: 'x', type: t, pid: 1, side: 'IND', against: 'PAK', outcome: 'hit' as const, seed: 1, start: 0, length: 5000 }, t: 2.8, x: 100, y: 100, k: 1, top: 0, bottom: 200 }; return [html(DRAW[t], at), html(Marker, { x: 1, y: 1, icon: LOOK[t].icon, fill: LOOK[t].fill })].filter((h) => /<text/.test(h) || h.replace(/<title>[^<]*<\/title>/g, '').replace(/<[^>]*>/g, '').trim()).map(() => t); });
    ok(!said.length, `drawn without a letter${said.length ? `, but not ${said.join(', ')}` : ''}`);
  });

  run('pictures: 5. in every panel a country named alone has its flag beside it', () => {
    freshCampaign('IND'); D().aiAct('IND', 'PAK', 'declare_war', 'test'); play(WEEK * 6);
    const names = new Set([...useWorldStore.getState().nations.values()].filter((n) => n.id !== 'IND' && n.flag).map((n) => n.name)), missing: string[] = []; let seen = 0;
    for (const id of Object.keys(TOPICS) as TopicId[]) {
      const h = html(TopicBody, { id }).replace(/<select[\s\S]*?<\/select>/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
      for (const m of h.matchAll(/>([^<>]+)</g)) if (names.has(m[1].trim())) { seen++; if (!/data-country=|data-flag|<img|flags\//.test(h.slice(Math.max(0, m.index! - 330), m.index))) missing.push(`${m[1]} in ${id}`); }
    }
    ok(seen > 40 && !missing.length, `${seen} times a country stands alone${missing.length ? `; no flag: ${[...new Set(missing)].slice(0, 12).join('; ')}` : ', always with its flag'}`);
  });

  run('pictures: 6. no list of names joined by commas where flags would do', () => {
    const bad = files('src/features').flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\{[^{}\n]*\.map\((?:name|nameOf|nationName)\)\.join\([^)]*\)\}/g)].map((m) => `${f.split('/').pop()}: ${m[0].slice(0, 60)}`));
    ok(!bad.length, bad.length ? bad.join('; ') : 'none');
  });
}
