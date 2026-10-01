/**
 * ============================================================================
 *  AETHERION — HISTORICAL INSTITUTIONAL MEMORY  (GDD Ch.22)
 * ============================================================================
 *  "Nations carry a two-tiered Historical Memory Buffer."
 *
 *  The FLUID tier — broken treaties, aid, insults, border incidents, fading
 *  over years — is what the opinion deltas already are (sim/diplomacy: every
 *  action's opinion effect, cooling toward baseline each year). Nothing to add.
 *
 *  The EPOCHAL tier is new: "major invasions, colonizations, genocides,
 *  structural betrayals", permanent, and "bound to Ideological State
 *  Frameworks, not country names." The framework here is the regime FAMILY
 *  the game already runs on (config/regime: electoral, hybrid, closed) — a
 *  memory of what a CLOSED Germany did is held against Germany only while
 *  Germany is closed. "A democratic Germany that becomes fascist after an
 *  economic crash instantly inherits the Epochal threat signature."
 *
 *  THE STARTING WORLD ALREADY REMEMBERS. Every baseline opinion in blocs.json
 *  is today's, and today's already contains 1939 and 1968. So a SEEDED memory
 *  moves opinion only by how its state has CHANGED since the campaign began —
 *  dormant at the start and woken (Germany turns closed), or live at the start
 *  and laid to rest (Russia turns electoral). A memory MADE in the campaign (an
 *  annexation, a war on an ally) counts in full, for as long as its framework
 *  holds.
 *
 *  And it is the "historical humiliation" in GDD 6.2's compliance (sim/
 *  dialogue): a state with a live epochal grievance against the issuer is
 *  harder to make give way. That retires the old approximation (land lost to
 *  the issuer in this campaign), which only ever saw this campaign.
 *
 *  ponytail: colonizations are not seeded — whether a framework that colonized
 *  is the one ruling now is a judgement the regime families cannot make
 *  (every colonial power is electoral today and was, at home, then).
 */
import { TERRITORY } from '@/config/territory';
import type { RegimeFamily } from '@/config/regime';

export type EpochKind = 'INVASION' | 'BETRAYAL' | 'ATROCITY';

export interface EpochSeed {
  victim: string;
  perpetrator: string;
  /** The perpetrator's framework when it was done. */
  family: RegimeFamily;
  kind: EpochKind;
  what: string;
}

const many = (perpetrator: string, family: RegimeFamily, kind: EpochKind, what: string, victims: string[]): EpochSeed[] =>
  victims.map((victim) => ({ victim, perpetrator, family, kind, what }));

/** The major invasions and atrocities of living memory, each bound to the
 *  framework that committed it. */
export const EPOCHAL_SEEDS: EpochSeed[] = [
  ...many('DEU', 'CLOSED', 'INVASION', 'Nazi Germany, 1939–45',
    ['POL', 'FRA', 'RUS', 'UKR', 'BLR', 'NLD', 'BEL', 'LUX', 'CZE', 'GRC', 'NOR', 'DNK', 'SRB']),
  ...many('DEU', 'CLOSED', 'ATROCITY', 'The Holocaust', ['ISR']),
  ...many('JPN', 'CLOSED', 'INVASION', 'Imperial Japan, 1931–45',
    ['CHN', 'KOR', 'PRK', 'PHL', 'IDN', 'VNM', 'MMR', 'SGP', 'MYS']),
  ...many('RUS', 'CLOSED', 'INVASION', 'The Soviet Union',
    ['POL', 'EST', 'LVA', 'LTU', 'CZE', 'HUN', 'FIN', 'MDA', 'AFG']),
  ...many('RUS', 'CLOSED', 'ATROCITY', 'The Holodomor, 1932–33', ['UKR']),
  ...many('RUS', 'CLOSED', 'INVASION', 'Russia, 2008–22', ['GEO', 'UKR']),
  ...many('CHN', 'CLOSED', 'INVASION', 'The Sino-Indian War, 1962', ['IND']),
  ...many('CHN', 'CLOSED', 'INVASION', 'The Sino-Vietnamese War, 1979', ['VNM']),
  ...many('IRQ', 'CLOSED', 'INVASION', "Ba'athist Iraq, 1980–90", ['IRN', 'KWT']),
  ...many('SRB', 'HYBRID', 'ATROCITY', 'The Yugoslav wars, 1991–99', ['BIH', 'HRV']),
  ...many('PAK', 'CLOSED', 'ATROCITY', '1971', ['BGD']),
  ...many('VNM', 'CLOSED', 'INVASION', 'Vietnam in Cambodia, 1978–89', ['KHM']),
  ...many('TUR', 'ELECTORAL', 'INVASION', 'Cyprus, 1974', ['CYP']),
  ...many('USA', 'ELECTORAL', 'INVASION', 'Iraq, 2003', ['IRQ']),
  ...many('IDN', 'CLOSED', 'INVASION', 'East Timor, 1975–99', ['TLS']),
  ...many('ARG', 'CLOSED', 'INVASION', 'The Falklands, 1982', ['GBR']),
];

export const MEMORY = {
  /** What a live epochal memory is worth in opinion, permanently: what the
   *  loser of an annexation holds against the winner for keeping the ground
   *  (config/territory `revanchism.opinion`) — the same grievance, without
   *  the years it takes to pass out of living politics. */
  opinion: TERRITORY.revanchism.opinion,
  /** Its weight in GDD 6.2's pride: the share the old approximation gave
   *  land lost to the issuer, which an annexation's memory now carries. */
  pride: 0.6,
};

export const EPOCH_LABEL: Record<EpochKind, string> = {
  INVASION: 'Invasion',
  BETRAYAL: 'Betrayal',
  ATROCITY: 'Atrocity',
};
