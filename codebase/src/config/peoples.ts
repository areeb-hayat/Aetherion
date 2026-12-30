/** PEOPLES AND FAITHS (docs/SPEC_DOMINATION.md 14A). Who lives where comes from public/data/map/peoples.json (scripts/etl/peoples.txt); this says what faiths are called, what may be done with a people, and what it does. */

export interface FaithDef { name: string; of: string; /** What a place of worship is called. */ house: string; color: string }
const F = (name: string, of: string, house: string, color: string): FaithDef => ({ name, of, house, color });
export const FAITHS: Record<string, FaithDef> = {
  catholic: F('Catholic', 'Christianity', 'church', '#4f79b8'), eastcatholic: F('Eastern Catholic', 'Christianity', 'church', '#6d93c9'), orthodox: F('Eastern Orthodox', 'Christianity', 'church', '#7a62b0'), oriental: F('Oriental Orthodox', 'Christianity', 'church', '#9a83c6'),
  lutheran: F('Lutheran', 'Christianity', 'church', '#3f9fb5'), reformed: F('Reformed', 'Christianity', 'church', '#62b6c4'), anglican: F('Anglican', 'Christianity', 'church', '#86a9dd'), evangelical: F('Evangelical', 'Christianity', 'church', '#5fb0d8'), lds: F('Mormon', 'Christianity', 'church', '#a9c4ea'),
  hanafi: F('Sunni, Hanafi', 'Islam', 'mosque', '#3f8f56'), shafii: F("Sunni, Shafi'i", 'Islam', 'mosque', '#5fa86c'), maliki: F('Sunni, Maliki', 'Islam', 'mosque', '#7dba7c'), hanbali: F('Sunni, Hanbali', 'Islam', 'mosque', '#2f7346'), twelver: F('Shia, Twelver', 'Islam', 'mosque', '#1f6a63'), zaidi: F('Shia, Zaidi', 'Islam', 'mosque', '#3d857c'),
  ismaili: F('Shia, Ismaili', 'Islam', 'mosque', '#5b9f94'), alawite: F('Alawite', 'Islam', 'mosque', '#86b8a5'), alevi: F('Alevi', 'Islam', 'mosque', '#a3c9b4'), ibadi: F('Ibadi', 'Islam', 'mosque', '#9cbf6a'), druze: F('Druze', 'Druze', 'house of prayer', '#c06f8c'), yazidi: F('Yazidi', 'Yazidi', 'temple', '#d08da5'),
  judaism: F('Judaism', 'Judaism', 'synagogue', '#c9b04a'),
  vaishnava: F('Hindu, Vaishnava', 'Hinduism', 'temple', '#d98a3d'), shaiva: F('Hindu, Shaiva', 'Hinduism', 'temple', '#c8702f'), shakta: F('Hindu, Shakta', 'Hinduism', 'temple', '#e0a35f'), balinese: F('Hindu, Balinese', 'Hinduism', 'temple', '#e6b981'),
  theravada: F('Buddhist, Theravada', 'Buddhism', 'temple', '#d9b43a'), mahayana: F('Buddhist, Mahayana', 'Buddhism', 'temple', '#e3c868'), vajrayana: F('Buddhist, Vajrayana', 'Buddhism', 'monastery', '#c29a24'),
  sikh: F('Sikh', 'Sikhism', 'gurdwara', '#b8543f'), jain: F('Jain', 'Jainism', 'temple', '#d8785f'),
  shinto: F('Shinto', 'Shinto', 'shrine', '#cf8f9f'), folk: F('Chinese folk religion', 'Chinese folk religion', 'temple', '#b98d6a'), vietfolk: F('Vietnamese folk religion', 'Vietnamese folk religion', 'temple', '#a98a4e'), shaman: F('Shamanist', 'Old faiths', 'holy place', '#8a7a62'), african: F('African traditional', 'Old faiths', 'holy place', '#a0713f'), native: F('Native American', 'Old faiths', 'holy place', '#8f5f4a'),
  none: F('No religion', 'No religion', '', '#a3a5a8'),
};

/* ---- what may be done with a people or a faith ------------------------------------------------------------------------------------------------------- */

export type ActId = 'tongue' | 'seats' | 'selfrule' | 'schools' | 'settle' | 'reward' | 'notongue' | 'posts' | 'feasts' | 'shrines' | 'missions' | 'gift' | 'tax' | 'noworship' | 'force';
export type ActKind = 'rights' | 'peace' | 'press';
export interface ActDef {
  id: ActId; kind: ActKind; on: 'culture' | 'faith'; label: string; says: string;
  /** Money a year, as a share of what its people make: below nought it brings money. */ cost: number;
  /** Points on their wish to leave, and on unrest where they live. */ wish: number; anger: number;
  /** The share of them a year who take over our ways (or our faith). */ speed: number;
  /** The share a year who leave for good. */ flee: number;
  /** What countries of the same people or faith think of us for it. */ regard: number;
  /** Support from the majority, only under a harsh government, for a while. */ home: number;
  /** It cannot stand beside these. */ not?: readonly ActId[]; /** Only a harsh government does it. */ harsh?: boolean;
}
const A = (id: ActId, kind: ActKind, on: ActDef['on'], label: string, says: string, n: [number, number, number, number, number, number, number], more: Partial<ActDef> = {}): ActDef => ({ id, kind, on, label, says, cost: n[0], wish: n[1], anger: n[2], speed: n[3], flee: n[4], regard: n[5], home: n[6], ...more });
export const ACTS: readonly ActDef[] = [
  //                                                                                                                                             cost   wish anger speed flee regard home
  A('tongue', 'rights', 'culture', 'Their own language', 'Schools, courts and signs in their language', [0.004, -12, -3, 0, 0, 2, 0], { not: ['notongue', 'schools'] }),
  A('seats', 'rights', 'culture', 'Seats in government', 'A fixed share of ministers, judges and officers', [0.001, -10, -3, 0, 0, 2, 0], { not: ['posts'] }),
  A('selfrule', 'rights', 'culture', 'Self-rule', 'A parliament of their own where they are the greater part. They keep a part of their taxes', [0.05, -25, -5, 0, 0, 4, 0], { not: ['notongue', 'posts', 'settle'] }),
  A('schools', 'peace', 'culture', 'State schools', 'Every child learns in our language', [0.008, 4, 0, 0.07, 0, -1, 0], { not: ['tongue'] }),
  A('settle', 'peace', 'culture', 'Mixed settlement', 'Land and homes there for people from the rest of the country', [0.015, 6, 2, 0.05, 0, -1, 0], { not: ['selfrule'] }),
  A('reward', 'peace', 'culture', 'Open doors', 'Grants and good posts for those who take up our ways', [0.012, 1, 0, 0.04, 0, 0, 0]),
  A('notongue', 'press', 'culture', 'Ban their language', 'Not in school, not in the press, not on the street', [0.003, 22, 8, 0.3, 0.006, -8, 3], { not: ['tongue', 'selfrule'], harsh: true }),
  A('posts', 'press', 'culture', 'Shut them out of posts', 'No office, no rank, no licence for them', [-0.002, 15, 6, 0.1, 0.004, -5, 3], { not: ['seats', 'selfrule'] }),
  A('feasts', 'rights', 'faith', 'Their feasts are holidays', 'Nobody works, and the streets are open to them', [0.001, -8, -2, 0, 0, 2, 0], { not: ['noworship', 'force'] }),
  A('shrines', 'rights', 'faith', 'Care for their holy places', 'The state repairs and guards them', [0.003, -6, -2, 0, 0, 2, 0], { not: ['noworship', 'force'] }),
  A('missions', 'peace', 'faith', 'Missions', 'Preachers, clinics and soup kitchens of our faith', [0.006, 5, 1, 0.07, 0, -1, 0]),
  A('gift', 'peace', 'faith', 'Help for converts', 'Money and work for those who come over', [0.01, 2, 0, 0.04, 0, -1, 0]),
  A('tax', 'press', 'faith', 'A tax on their faith', 'They pay more than others do', [-0.02, 12, 5, 0.12, 0.004, -6, 2]),
  A('noworship', 'press', 'faith', 'Ban their worship', 'Their houses of prayer are closed', [0.003, 22, 9, 0.25, 0.008, -10, 4], { not: ['feasts', 'shrines'], harsh: true }),
  A('force', 'press', 'faith', 'Forced conversion', 'Our faith, or prison', [0.008, 30, 14, 0.55, 0.015, -16, 3], { not: ['feasts', 'shrines', 'missions', 'gift'], harsh: true }),
];
export const ACT = Object.fromEntries(ACTS.map((a) => [a.id, a])) as Record<ActId, ActDef>;
export const KIND_WORDS: Record<ActKind, { label: string; says: string }> = {
  rights: { label: 'Rights', says: 'They stay who they are, and are glad to stay. Slowest to become like us.' },
  peace: { label: 'Peaceful change', says: 'Slow and calm: five to fifteen years.' },
  press: { label: 'Pressure', says: 'One to four years, with resistance, people who flee, and anger abroad.' },
};

/* ---- the place of religion in the state ---------------------------------------------------------------------------------------------------------------- */

export type FaithLaw = 0 | 1 | 2 | 3 | 4;
export interface LawDef { label: string; says: string; /** Wish to leave, for those of another faith than the greater part. */ others: number; /** The same for believers of any faith. */ all: number; /** Research. */ research: number; /** Regard from countries of the same faith, and from those of others. */ same: number; strange: number; /** Support at home when it comes into force, from the greater part. */ support: number }
export const FAITH_LAWS: readonly LawDef[] = [
  { label: 'No religion allowed', says: 'Houses of prayer are closed. Learning gains, every believer is against us.', others: 6, all: 12, research: 1.03, same: -6, strange: -4, support: -8 },
  { label: 'Secular', says: 'The state keeps out of it. Minorities are at ease.', others: -4, all: 0, research: 1.01, same: 0, strange: 1, support: 0 },
  { label: 'Favoured religion', says: 'One faith has the first place, others are free.', others: 2, all: 0, research: 1, same: 1, strange: 0, support: 2 },
  { label: 'State religion', says: 'It is taught in every school and its feasts are ours. Others feel like guests.', others: 7, all: -1, research: 0.98, same: 4, strange: -1, support: 4 },
  { label: 'Religious law', says: 'Judges go by the holy books. Firm support from the faithful, the world is wary.', others: 15, all: 0, research: 0.94, same: 6, strange: -5, support: 5 },
];
/** How it stands on the first day; every other country favours its greatest faith. */
export const LAW_AT_START: Record<string, FaithLaw> = Object.fromEntries((
  [[0, 'PRK'], [1, 'CHN USA CAN MEX FRA TUR IND KOR JPN CUB VNM LAO URY BRA CZE EST LVA NLD BEL DEU AUS NZL ZAF ALB RUS UKR KAZ UZB KGZ TJK TKM AZE SEN MLI BFA BEN CIV GIN TCD NGA NPL SGP TWN PRT SWE CHL COL ECU BOL HRV SVN HUN SRB BIH XKX MNG CMR GAB COG AGO MOZ NAM KEN TZA RWA BDI ETH'], [3, 'PAK BGD MYS DZA MAR TUN EGY JOR IRQ ARE KWT QAT BHR OMN LBY SOM DJI COM KHM BTN LKA MMR SOL'], [4, 'IRN SAU AFG YEM MDV MRT SDN BRN']] as const
).flatMap(([l, ns]) => ns.split(' ').map((n) => [n, l as FaithLaw])));

/** What countries already do with their peoples on the first day. A star: every people but their own. "f:" goes for a faith. */
export const ACTS_AT_START: Record<string, Record<string, readonly ActId[]>> = {
  CHN: { Uyghur: ['notongue', 'posts'], Tibetan: ['posts'], 'f:vajrayana': ['tax'], Mongol: ['schools'], Hui: ['feasts'], Zhuang: ['selfrule'] },
  IND: { '*': ['tongue', 'seats'], Kashmiri: ['posts'], 'f:hanafi': ['feasts'], 'f:sikh': ['feasts', 'shrines'] }, PAK: { '*': ['tongue'], Baloch: ['posts'], 'f:twelver': ['feasts'] }, BGD: { Chakma: ['settle'] }, LKA: { Tamil: ['posts'] }, NPL: { '*': ['tongue'] },
  MMR: { '*': ['posts'], Rohingya: ['posts', 'notongue'], 'f:hanafi': ['noworship'] }, THA: { Malay: ['schools'] }, MYS: { '*': ['tongue'], 'f:*': ['feasts'] }, SGP: { '*': ['tongue', 'seats'] }, IDN: { '*': ['tongue'], Acehnese: ['selfrule'], Papuan: ['settle'] }, PHL: { Moro: ['selfrule'], 'f:shafii': ['feasts'] }, VNM: { '*': ['schools'] },
  IRN: { '*': ['posts'], Azerbaijani: ['tongue'] }, IRQ: { Kurdish: ['tongue', 'selfrule', 'seats'] }, SYR: { Kurdish: ['posts'] }, TUR: { Kurdish: ['posts'] }, ISR: { Levantine: ['posts'], 'f:shafii': ['feasts'] }, SAU: { 'f:twelver': ['noworship'] }, LBN: { 'f:twelver': ['feasts'], 'f:hanafi': ['feasts'] },
  AFG: { Hazara: ['posts'], 'f:twelver': ['tax'] }, KAZ: { Russian: ['tongue', 'seats'] }, UZB: { Karakalpak: ['selfrule'] }, TJK: { Pamiri: ['posts'] }, GEO: { '*': ['schools'] }, AZE: { '*': ['schools'] },
  RUS: { '*': ['tongue'], Chechen: ['selfrule'], Tatar: ['tongue', 'selfrule'] }, UKR: { Russian: ['schools'] }, EST: { Russian: ['schools'] }, LVA: { Russian: ['schools'] }, MDA: { Gagauz: ['selfrule', 'tongue'] }, ROU: { Hungarian: ['tongue'] }, SRB: { '*': ['tongue'] }, BIH: { '*': ['selfrule', 'tongue', 'seats'] }, MKD: { Albanian: ['tongue', 'seats'] }, BGR: { Turkish: ['seats'] },
  GBR: { Scottish: ['selfrule'], Welsh: ['selfrule', 'tongue'], Irish: ['selfrule', 'seats'], Ulster_Scot: ['selfrule', 'seats'] }, ESP: { Catalan: ['selfrule', 'tongue'], Basque: ['selfrule', 'tongue'], Galician: ['selfrule', 'tongue'] }, FRA: { '*': ['schools'] }, BEL: { '*': ['selfrule', 'tongue', 'seats'] }, CHE: { '*': ['selfrule', 'tongue', 'seats'] }, ITA: { Austrian: ['selfrule', 'tongue'], Sardinian: ['selfrule'], Sicilian: ['selfrule'] }, FIN: { Swedish: ['tongue', 'seats'], Sami: ['tongue'] }, SWE: { Sami: ['tongue', 'seats'] }, NOR: { Sami: ['tongue', 'seats'] }, DEU: { Bavarian: ['selfrule'] },
  CAN: { French_Canadian: ['tongue', 'selfrule', 'seats'], Inuit: ['tongue', 'selfrule'], Dene: ['selfrule'], Acadian: ['tongue'] }, USA: { Navajo: ['selfrule'] }, MEX: { '*': ['tongue'] }, GTM: { Maya: ['tongue'] }, BOL: { '*': ['tongue', 'seats'] }, PER: { '*': ['tongue'] }, ECU: { '*': ['tongue'] }, CHL: { Mapuche: ['schools'] }, NIC: { Miskito: ['selfrule'] }, PAN: { Guna: ['selfrule'] },
  NZL: { Maori: ['tongue', 'seats'] }, AUS: { Aboriginal: ['tongue'] }, ETH: { '*': ['tongue', 'selfrule'], Tigrinya: ['posts'] }, NGA: { '*': ['tongue', 'seats'] }, ZAF: { '*': ['tongue', 'seats'] }, CMR: { Bamenda: ['posts'] }, SDN: { Fur: ['posts'], Nuba: ['posts'], Funj: ['posts'] }, KEN: { '*': ['seats'] }, UGA: { '*': ['tongue'] }, ZMB: { '*': ['tongue'] }, MLI: { Tuareg: ['seats'] }, NER: { '*': ['seats'] }, DZA: { Kabyle: ['tongue'], '*': ['tongue'] }, MAR: { Sahrawi: ['settle'], Riffian: ['tongue'], Shilha: ['tongue'] }, SEN: { Diola: ['seats'] }, AGO: { '*': ['schools'] }, TZA: { '*': ['schools'] }, PNG: { Bougainvillean: ['selfrule'] },
};

export const PEOPLES = {
  /** Points of wish for what is strange: a people of another family, one nearer to ours; a faith of another family, another denomination of ours. */
  wish: { foreign: 18, related: 9, faith: 10, branch: 4, /** Kin rule the country next door. */ kin: 7, /** Taken not long ago, on its first day. */ taken: 25, /** Poorer than the country, at the most. */ poor: 8, /** For each step of open society; and of a police state. */ free: -3, /** What was done to them, in full. */ grief: 40 },
  /** From here they ask for something: rights, self-rule, a country of their own. */
  steps: [20, 45, 70] as const,
  /** Of a people that wants to leave altogether this share stays away when called; and how much of the fight goes out of an army whose people are all of the enemy's kin. */
  service: { stay: 0.6, kin: 0.4 },
  /** Unrest where they live: so much for each point of wish above it. */
  unrest: { from: 25, a: 0.34 },
  /** Below this share of foreign people a province does not leave; its wish is as strong as their share from here on. */
  share: 0.5, full: 0.65,
  /** Our own people want to leave only in a collapse: unrest above this. */
  collapse: 82,
  /** Moving over to us goes this much faster for a people (faith) near to ours, slower for a strange one. */
  near: 1.3, far: 0.8,
  /** Land we took: the share a year who take over our ways, by the way it is won (store/assimilation). */
  ways: { gentle: 0.01, settle: 0.07, hard: 0.3 },
  /** An act is felt in full after so many turns; self-rule takes longer. */
  felt: 26,
  /** What a country has done all along still changes people at this part of its pace. */
  old: 0.12,
  /** How far relations between countries go by faith and people. */
  regard: { culture: 12, family: 4, faith: 7, branch: 3, most: 30 },
  /** The faith law moves one step in so many turns. */
  lawTurns: 26,
  /** The gain in support from pressing a minority fades in so many turns; all of it together is never more than this. */
  homeTurns: 52, homeMost: 9,
  /** An unhappy province asks first: from this wish, for so many turns; then it waits so many turns for an answer. */
  leave: { from: 70, turns: 10, answer: 8, /** Voting to go: the chance rests on the wish. */ vote: 12, /** After a no, or a vote lost. */ rest: 104 },
  /** The most peoples kept in a province, and the smallest share kept, in thousandths. */
  most: 8, least: 6,
} as const;

/** What a people would call its own country. */
export const HOMELAND: Record<string, string> = {
  Kurdish: 'Kurdistan', Baloch: 'Balochistan', Pashtun: 'Pashtunistan', Sindhi: 'Sindhudesh', Kashmiri: 'Kashmir', Punjabi: 'Punjab', Naga: 'Nagalim', Assamese: 'Assam', Meitei: 'Manipur', Mizo: 'Mizoram', Khasi: 'Khasi Hills', Tamil: 'Tamil Eelam', Bengali: 'Bengal', Chakma: 'Jumma Land', Hazara: 'Hazaristan', Tajik: 'Khorasan',
  Catalan: 'Catalonia', Basque: 'Basque Country', Galician: 'Galicia', Scottish: 'Scotland', Welsh: 'Wales', Corsican: 'Corsica', Breton: 'Brittany', Sardinian: 'Sardinia', Sicilian: 'Sicily', Fleming: 'Flanders', Walloon: 'Wallonia', Bavarian: 'Bavaria', Gagauz: 'Gagauzia', Greenlandic: 'Greenland Free State', French_Canadian: 'Quebec', Hawaiian: 'Kingdom of Hawaii',
  Uyghur: 'East Turkestan', Tibetan: 'Tibet', Chechen: 'Ichkeria', Dagestani: 'Dagestan', Tatar: 'Tatarstan', Bashkir: 'Bashkortostan', Tuvan: 'Tuva', Yakut: 'Yakutia', Circassian: 'Circassia', Abkhaz: 'Abkhazia', Ossetian: 'Ossetia', Karakalpak: 'Karakalpakstan', Pamiri: 'Badakhshan',
  Rakhine: 'Arakan', Karen: 'Kawthoolei', Kachin: 'Kachinland', Shan: 'Shan States', Chin: 'Chinland', Karenni: 'Karenni', Mon: 'Monland', Acehnese: 'Aceh', Papuan: 'West Papua', Moluccan: 'South Moluccas', Moro: 'Bangsamoro', Malay: 'Patani', Dayak: 'Sarawak', Bougainvillean: 'Bougainville', Kanak: 'Kanaky',
  Igbo: 'Biafra', Yoruba: 'Oduduwa', Hausa: 'Arewa', Ijaw: 'Delta Republic', Kanuri: 'Bornu', Bamenda: 'Ambazonia', Tuareg: 'Azawad', Kabyle: 'Kabylia', Riffian: 'Rif', Sahrawi: 'Sahara Republic', Fur: 'Darfur', Nuba: 'Nuba Mountains', Beja: 'Bejaland', Oromo: 'Oromia', Tigrinya: 'Tigray', Afar: 'Afaria', Sidama: 'Sidama', Diola: 'Casamance', Ewe: 'Togoland', Zulu: 'KwaZulu', Ndebele: 'Matabeleland', Lozi: 'Barotseland', Kongo: 'Kongo', Luba: 'Katanga', Nande: 'Kivu', Chokwe: 'Lunda', Afrikaner: 'Cape Republic', Bubi: 'Bioko', Makua: 'Cabo Delgado',
  Mapuche: 'Wallmapu', Aymara: 'Qullasuyu', Quechua: 'Tawantinsuyu', Camba: 'Santa Cruz', Maya: 'Mayab', Miskito: 'Moskitia', Navajo: 'Navajo Nation',
};
/** Governments that rule by fear: only they ban a language or a faith, and only they win support by it. */
export const HARSH: ReadonlySet<string> = new Set(['Military Junta', 'One-Party State', 'Theocracy', 'Absolute Monarchy', 'Authoritarian']);
