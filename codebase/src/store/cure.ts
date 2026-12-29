/**
 * What puts a refusal right (docs/SPEC_CLEAR_PLAY.md 10: "a refusal always holds the button that solves it"). Whatever refuses to build, recruit, repair or attack says why in words; here the
 * words lead to the one button that helps. Three kinds: `do` opens or does what is missing, `other` goes to the next best (another place, another unit), and `never` is for what no button can change:
 * its words must then say so by themselves. scripts/check/cureChecks.ts walks through every refusal there is.
 */
import { INSTALLATION_LABEL, RAISED_AT, type InstallationKind } from '@/config/installations';
import { domainOfType } from '@/sim/units';
import { BUILDINGS } from '@/config/buildings';
import { modelByCode } from '@/config/models';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { TECHS } from '@/config/research';
import { openTopic, askWhere, openTrade, showPath, showPlace } from '@/store/askOrder';
import { openAttack } from '@/store/attackFlow';
import { brokenIn, mendOne } from '@/store/damage';
import { openFactories } from '@/store/factoryOpen';
import { cycleIdle } from '@/store/idle';
import { buildBase, placeBest } from '@/store/placing';
import { order } from '@/store/undo';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { openPage } from '@/store/pages';
import { useUnitStore } from '@/store/unitStore';

export interface At { pid?: number | null; /** What was asked for: a building's or a model's code. */ code?: string; /** Its name, where it has no code. */ name?: string; unit?: string | null }
export interface Cure { label: string; run: () => string | void; kind: 'do' | 'other' }

const goodIn = (why: string): StockId | undefined => (Object.keys(STOCKS) as StockId[]).find((id) => new RegExp(`\\b${STOCKS[id].label}\\b`, 'i').test(why));
const place = (at: At): Cure => {
  const kind = (Object.keys(INSTALLATION_LABEL) as InstallationKind[]).find((k) => INSTALLATION_LABEL[k] === at.name); if (kind) return base(kind, at);
  const def = BUILDINGS.find((b) => b.code === at.code);
  return { label: 'Find a place for it', kind: 'other', run: () => askWhere(def?.code ?? '', (def?.name ?? at.name ?? 'a new building').toLowerCase()) };
};
/** A unit that lives at each kind of base, for asking where the next one would do most. */
const LIVES: Record<InstallationKind, string> = { ACADEMY: 'INF-01', AIR_BASE: 'AIR-02', NAVAL_YARD: 'NAV-03' };
const base = (kind: InstallationKind, at: At): Cure => {
  const x = at.code ? modelByCode.get(at.code) : undefined, code = x && RAISED_AT[domainOfType(x.type)] === kind ? x.code : LIVES[kind], ways = () => buildBase(kind, code);
  return { label: ways()?.label ?? 'See our bases', kind: 'do', run: () => { const b = ways(); if (b) return b.run(); openTopic('army.recruit'); } };
};
const kindSaid = (why: string): InstallationKind => (/air base/i.test(why) ? 'AIR_BASE' : /naval base/i.test(why) ? 'NAVAL_YARD' : 'ACADEMY');
/** The unit that is being placed goes where it does most. */
const bestPlace = (at: At): Cure => (at.unit ? another : at.code && modelByCode.has(at.code) ? { label: 'Put it in the best place', kind: 'other', run: () => { const r = placeBest(at.code!); return r.ok ? undefined : r.reason; } } : forces);
const another: Cure = { label: 'Pick another unit', kind: 'other', run: () => { if (!cycleIdle(1)) openTopic('army.forces'); } };
const forces: Cure = { label: 'See our forces', kind: 'other', run: () => openTopic('army.forces') };

type Rule = [RegExp, (at: At, why: string) => Cure | null];
/** The first that fits is taken: the narrow ones stand first. */
const RULES: Rule[] = [
  // money and goods
  [/below zero|more than we have|treasury is short|no money|cannot pay/i, () => ({ label: 'Get money', kind: 'do', run: () => openTopic('nation.debt') })],
  [/not enough|short of|needs [\d.,$]+.* of |we have (only |none|no )|none left|cannot supply/i, (_, why) => { const g = goodIn(why); return g ? { label: `Get ${STOCKS[g].label.toLowerCase()}`, kind: 'do', run: () => openTrade(g) } : /^We have no|none left/.test(why) ? { label: 'How to get it', kind: 'do', run: () => openTopic('army.paths') } : { label: 'Our stocks', kind: 'do', run: () => openTopic('stocks') }; }],
  [/missiles to fire/i, (at) => (at.code && modelByCode.has(at.code) ? { label: 'How to get it', kind: 'do', run: () => showPath(at.code!) } : { label: 'Our factories', kind: 'do', run: () => openFactories() })],
  [/in our plants or bought|naval shipyard or bought|^opens with the age/i, (at) => (at.code && modelByCode.has(at.code) ? { label: 'How to get it', kind: 'do', run: () => showPath(at.code!) } : { label: 'What we can do now', kind: 'other', run: () => openTopic('build.steps') })],
  // knowledge
  [/needs research|not up to it|needs generation|engineers have to|work the warhead out/i, (at, why) => { const t = TECHS.find((x) => why.includes(x.name)); return at.code && modelByCode.has(at.code) ? { label: 'How to get it', kind: 'do', run: () => showPath(at.code!) } : { label: t ? 'Research it' : 'How to get it', kind: 'do', run: () => openTopic(t ? 'build.research' : 'army.paths') }; }],
  [/make or buy more|nobody makes it|not a working|cannot make that|no way out to the ocean|no factory|make it first|makes? (ammunition only|nothing while|no missiles)|another kind of factory|large shipyard|new line|set up for the new|setting it up/i, () => ({ label: 'Our factories', kind: 'do', run: openFactories })],
  // people
  [/people of service age|soldiers|trained navy/i, () => ({ label: 'Call up more', kind: 'do', run: () => openTopic('army.people') })],
  // what is broken
  [/out of work|repair it first|until it is repaired|damaged/i, (at) => { const b = at.pid == null ? undefined : brokenIn(at.pid).find((x) => !x.mending && !x.reason); return { label: 'Repair it', kind: 'do', run: () => { if (b) return order(`Repair: ${b.name}`, () => mendOne(b.key)).reason; if (at.pid != null) showPlace(at.pid); else openTopic('build.now'); } }; }],
  [/has paused|let it go on/i, () => ({ label: 'What waits', kind: 'do', run: () => openTopic('build.now') })],
  [/already (being|building|laying)|is being built|line is being|under way|next turn already|being set up|done next turn/i, () => ({ label: 'See how far it is', kind: 'other', run: () => openTopic('build.now') })],
  // the enemy
  [/^needs an? .* there$|^no .* of ours there$/i, (at, why) => base(kindSaid(why), at)],
  [/stand here already|(a|this) zone holds|behind our own lines|supply does not reach|can carry them/i, bestPlace],
  [/enemy holds (it|the province|that)|enemy is on this zone|not our territory, |held by the enemy/i, (at) => (at.pid == null ? { label: 'See the war', kind: 'do', run: () => openTopic('army.war') } : { label: 'Attack it', kind: 'do', run: () => { if (!openAttack(at.pid!)) return 'Nobody of ours can attack there now'; } })],
  [/enemy holds the sea|hold the sea off|warships must/i, () => ({ label: 'Send ships', kind: 'do', run: () => openTopic('army.forces') })],
  [/nobody we are at war with/i, () => ({ label: 'See our wars', kind: 'other', run: () => openTopic('army.war') })],
  [/^needs an? .* in the province first/i, (at, why) => { const d = BUILDINGS.find((b) => why.toLowerCase().includes(` ${b.name.toLowerCase()} in the province`)); return d && at.pid != null ? { label: `Build a ${d.name.toLowerCase()} here`, kind: 'do', run: () => openPage({ kind: 'build', pid: at.pid!, code: d.code }) } : { label: 'Find a place for something else', kind: 'other', run: () => askWhere() }; }],
  [/one is enough for a country/i, () => ({ label: 'Find a place for something else', kind: 'other', run: () => askWhere() })],
  // orders it has
  [/under orders|on a mission|another task|on the march|dug in|call it off|halt it/i, (at) => { const id = at.unit ?? useUnitMarkerStore.getState().selectedUnit; return id ? { label: 'Call that off', kind: 'do', run: () => { useUnitStore.getState().halt(id); } } : forces; }],
  // its state
  [/this turn|not ready|too few aircraft|too weak|full strength|busy training|next turn/i, () => another],
  // bases
  [/naval base|no free berth|ships are berthed|berth/i, (at) => (/^No free berth: every|squadrons already/.test(at.name ?? '') ? base('AIR_BASE', at) : base('NAVAL_YARD', at))],
  [/air base|squadrons already call|every place at that base/i, (at) => base('AIR_BASE', at)],
  [/army base|bases are full|army is full|land army|academy/i, (at) => base('ACADEMY', at)],
  // the place
  [/not our (territory|province)|do not hold it|at most \d|already (built|here|taken)|deposit|nothing under|no free zone|no zone|zone is not|no such zone|zone of ours|cannot be built|ground|coast|only at sea|not land|inland|lake|city|mountain|river|ice|joined|cut off|nobody can (build|stand)|no room|will not let us|as (high|large|thick) as|to it$|there already|water|raw|taken|in port|a nuclear weapon fell|needs a (town|zone|province)/i, (at) => (at.unit ? another : place(at))],
  // who goes
  [/near enough|reaches it|out of (range|reach)|too far|no way (there|in)|cannot reach|can strike|nobody to strike|choose who|pick at least|nowhere to|landing ship|shipping|transport aircraft|carries nothing|only (artillery|brigades|aircraft|ships|airborne|a brigade|a missile|land units|our ships)|cannot fight|cannot fire|does not (raid|storm)|fight at sea|storm a zone|needs a brigade|surrounded|no enemy|nothing hostile|no squadron|of ours can march|only strikes/i, (at, why) => (/landing ship|shipping|transport aircraft/i.test(why) ? { label: 'How to get more', kind: 'do', run: () => openTopic('army.paths') } : at.unit || /carries|only |cannot|does not/i.test(why) ? another : forces)],
  [/not raise them there|retired|free country|not yet raised|nobody makes that|no such model/i, () => ({ label: 'What we can recruit', kind: 'other', run: () => openTopic('army.recruit') })],
  [/arm a militia/i, (at) => ({ label: 'Show the province', kind: 'do', run: () => { if (at.pid != null) showPlace(at.pid); } })],
];
export function cureOf(why: string | null | undefined, at: At = {}): Cure | null {
  if (!why) return null;
  for (const [re, make] of RULES) if (re.test(why)) { const c = make(at, why); if (c) return c; }
  return null;
}
