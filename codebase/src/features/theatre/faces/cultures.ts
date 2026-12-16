/** STUB naming and appearance cultures until the sim's cultureId lands.
 *
 *  What a culture changes: how often each skin tone, hair colour and texture,
 *  and piece of dress turns up, and the names. What it does not change: face
 *  shape, nose and mouth pools are the same everywhere (no caricature). Every
 *  range is wide, because every one of these places is mixed. Names are
 *  invented combinations, not real leaders. */

export type CultureId =
  | 'westEuropean' | 'northEuropean' | 'slavic' | 'southEuropean' | 'northAmerican' | 'latinAmerican'
  | 'arab' | 'persianTurkic' | 'southAsian' | 'eastAsian' | 'southeastAsian' | 'westAfrican' | 'eastAfrican';

/** Skin ramp, light to deep: base and shade. */
export const SKIN: [string, string][] = [
  ['#f6dcc3', '#e3bc9a'], ['#f0cfae', '#d9ac86'], ['#eac3a2', '#cf9c7c'], ['#e3b68d', '#c58f66'],
  ['#d8a878', '#b98455'], ['#c99168', '#a86f48'], ['#b98058', '#99623e'], ['#a9714c', '#87543a'],
  ['#935f40', '#744930'], ['#7d4f35', '#613a27'], ['#68402c', '#4f2f20'], ['#523224', '#3d241a'],
];

export const HAIR_COLORS = {
  black: ['#1f1b19', '#0f0d0c'], blueBlack: ['#23232b', '#131319'], darkBrown: ['#3b2a20', '#261a13'],
  brown: ['#6a4328', '#4a2d1a'], lightBrown: ['#8a5f38', '#684426'], blond: ['#c9a25c', '#a27f42'],
  ash: ['#a08f72', '#7d6e55'], auburn: ['#7a2f1c', '#571f11'], ginger: ['#a8542a', '#83401f'],
} satisfies Record<string, [string, string]>;
export type HairColor = keyof typeof HAIR_COLORS;

export type Headwear = 'none' | 'turban' | 'hijab' | 'keffiyeh' | 'kufi' | 'headwrap' | 'flatcap' | 'furhat' | 'shawl' | 'beret';
export type Dress = 'thobe' | 'nehru' | 'robe';

type Weighted<T> = [T, number][];

export interface Culture {
  name: string;
  skin: [number, number];
  hair: Weighted<HairColor>;
  texture: Weighted<'straight' | 'wavy' | 'curly' | 'coily'>;
  eyes: Weighted<string>;
  /** extra weight on monolid eye sets (they exist everywhere) */
  mono: number;
  headM: Weighted<Headwear>;
  headF: Weighted<Headwear>;
  /** chance a civilian office wears the regional dress, by sex */
  dress?: { kind: Dress; m: number; f: number };
  beard: number;
  familyFirst?: boolean;
  m: string[];
  f: string[];
  last: string[];
}

const BROWN = '#4a2c18', DARK = '#2b2118', HAZEL = '#6b5126', GREEN = '#4d6b45', BLUE = '#3d5a73', GREY = '#5d6b72';
const darkEyes: Weighted<string> = [[DARK, 5], [BROWN, 4], [HAZEL, 1]];
const n = (s: string) => s.split(' ');

export const CULTURES: Record<CultureId, Culture> = {
  westEuropean: {
    name: 'Western European', skin: [0, 6], mono: 0.05, beard: 0.18,
    hair: [['darkBrown', 3], ['brown', 3], ['lightBrown', 2], ['blond', 2], ['black', 1], ['auburn', 1], ['ginger', 0.5]],
    texture: [['straight', 4], ['wavy', 4], ['curly', 1.5], ['coily', 0.5]],
    eyes: [[BLUE, 3], [BROWN, 3], [GREEN, 1], [HAZEL, 1], [GREY, 1]],
    headM: [['none', 20], ['flatcap', 1]], headF: [['none', 20], ['beret', 1]],
    m: n('Adrien Bastien Corentin Dorian Emeric Florian Gaspard Hadrien Joris Lucan Matthias Niels Quentin Remy Sander Tristan Ulrich Valentin'),
    f: n('Adele Brisa Coline Delphine Elise Fleur Greta Heloise Ilse Jutta Liesel Maelle Noemie Ottilie Perrine Sabine Talia Viviane'),
    last: n('Ardent Belcourt Corvin Delacroix Eberhart Fontaine Grimaud Hartwig Jansenne Kessler Laurent Moreau Vasseur Orlane Reinholt Serrault Vanterre Weidmann Aubin Morvan'),
  },
  northEuropean: {
    name: 'Northern European', skin: [0, 4], mono: 0.08, beard: 0.3,
    hair: [['blond', 4], ['ash', 2], ['lightBrown', 3], ['brown', 2], ['ginger', 1], ['darkBrown', 1]],
    texture: [['straight', 5], ['wavy', 4], ['curly', 1], ['coily', 0.3]],
    eyes: [[BLUE, 5], [GREY, 2], [GREEN, 1], [BROWN, 2]],
    headM: [['none', 16], ['flatcap', 1], ['furhat', 1]], headF: [['none', 20], ['furhat', 1]],
    m: n('Aksel Birger Dag Eirik Fredrik Gunnar Halvard Ivar Jesper Leif Magnus Njal Osvald Rune Sindre Torben Ulf Vidar'),
    f: n('Astrid Bodil Dagny Embla Freja Gunhild Hedda Ingrid Jorunn Liv Maren Nora Ragna Sigrun Solveig Thyra Ulla Ylva'),
    last: n('Ahlgren Brekke Dahlin Eklund Fossheim Granqvist Haugland Ivarsen Kjeldsen Lindqvist Mortlund Nygaard Ostberg Rydell Sandvik Thorsby Ulvestad Vinterberg Aaberg Holmsen'),
  },
  slavic: {
    name: 'Slavic', skin: [0, 4], mono: 0.15, beard: 0.2,
    hair: [['darkBrown', 3], ['brown', 3], ['blond', 2], ['ash', 2], ['black', 1], ['auburn', 0.5]],
    texture: [['straight', 5], ['wavy', 3], ['curly', 1]],
    eyes: [[BLUE, 3], [GREY, 2], [BROWN, 3], [GREEN, 1]],
    headM: [['none', 14], ['furhat', 2], ['flatcap', 1]], headF: [['none', 16], ['furhat', 1], ['shawl', 1]],
    m: n('Andrei Bogdan Casimir Dragan Emil Goran Ilya Kazimir Lubor Miloslav Nikolai Oleg Pavel Radovan Stanimir Tadeus Vasil Yaroslav'),
    f: n('Anzhela Branka Danica Evdokia Galina Irina Jasna Katya Ludmila Milica Nadia Olesya Polina Radmila Svetla Tamara Vera Zorana'),
    last: n('Antonenko Belyan Cherniak Dubrov Gavrilo Horvatin Ilkovic Kovalin Lazarek Marchuk Nedelko Orlovic Petrakis Rusnak Sokolar Tverdik Vukelja Zelenko Brodnik Mazurek'),
  },
  southEuropean: {
    name: 'Southern European', skin: [1, 7], mono: 0.05, beard: 0.3,
    hair: [['black', 3], ['darkBrown', 5], ['brown', 2], ['lightBrown', 1]],
    texture: [['straight', 3], ['wavy', 5], ['curly', 2], ['coily', 0.3]],
    eyes: [[BROWN, 5], [DARK, 2], [HAZEL, 1], [GREEN, 1], [BLUE, 1]],
    headM: [['none', 18], ['flatcap', 1]], headF: [['none', 18], ['shawl', 1]],
    m: n('Alessio Benedito Cassio Dario Elio Fabrizio Gaetano Iacopo Leandro Matteo Nuno Orazio Rafael Salvo Teodoro Ugo Vasco Yannis'),
    f: n('Alba Beatriz Chiara Despina Elettra Filipa Ginevra Ines Livia Marisol Nerea Ofelia Pia Rosaura Serena Tullia Vittoria Zoe'),
    last: n('Almeida Bellandi Cardoso Daskalos Esposti Ferrante Galvao Lombrani Marchetti Navarrese Orsini Pellegrin Quintela Rinaldi Sartoris Torrano Vasilakos Zanella Coimbra Ruggeri'),
  },
  northAmerican: {
    name: 'North American', skin: [0, 11], mono: 0.15, beard: 0.2,
    hair: [['black', 3], ['darkBrown', 3], ['brown', 3], ['blond', 2], ['auburn', 0.5], ['ginger', 0.5]],
    texture: [['straight', 4], ['wavy', 3], ['curly', 1.5], ['coily', 1.5]],
    eyes: [[BROWN, 4], [BLUE, 2], [DARK, 2], [GREEN, 1], [HAZEL, 1]],
    headM: [['none', 20], ['turban', 0.4], ['kufi', 0.4]], headF: [['none', 20], ['hijab', 0.5], ['headwrap', 0.4]],
    m: n('Andre Brooks Calvin Dale Ellis Franklin Grant Hollis Isaiah Julian Keith Marcus Nathan Owen Preston Reuben Terrence Wade'),
    f: n('Alana Brianna Carmen Dana Elena Faith Gloria Harper Imani Joanne Kendra Lauren Monique Nadine Paige Renee Simone Whitney'),
    last: n('Ashcombe Bradford Calloway Delmonte Ellington Fairbanks Garrison Holloway Ibarra Jefferies Kingsley Lockhart Mercado Nakamura Okafor Prescott Ramirez Sutherland Whitlock Yardley'),
  },
  latinAmerican: {
    name: 'Latin American', skin: [1, 10], mono: 0.15, beard: 0.22,
    hair: [['black', 5], ['darkBrown', 4], ['brown', 2], ['lightBrown', 0.5]],
    texture: [['straight', 3], ['wavy', 4], ['curly', 2], ['coily', 1]],
    eyes: [[DARK, 4], [BROWN, 4], [HAZEL, 1], [GREEN, 1]],
    headM: [['none', 20], ['flatcap', 0.6]], headF: [['none', 20], ['shawl', 0.6]],
    m: n('Agustin Bernardo Ciro Damian Efrain Fausto Gonzalo Heriberto Ignacio Joaquin Lautaro Mauricio Nicanor Octavio Rodrigo Santino Tobias Ulises'),
    f: n('Amparo Belen Catalina Dulce Estela Fernanda Graciela Itzel Jimena Luciana Maite Nayeli Paloma Renata Socorro Valeria Ximena Yolanda'),
    last: n('Aguirre Barrientos Cisneros Duarte Echeverri Fuentealba Godoy Huerta Ibanez Larrain Montalvo Narvaez Ocampo Paredes Quiroga Salcedo Tejada Urrutia Villalba Zambrano'),
  },
  arab: {
    name: 'Arab', skin: [2, 9], mono: 0.03, beard: 0.55,
    hair: [['black', 6], ['darkBrown', 3], ['brown', 1]],
    texture: [['straight', 2], ['wavy', 4], ['curly', 3], ['coily', 1]],
    eyes: darkEyes,
    headM: [['none', 5], ['keffiyeh', 3], ['kufi', 1]], headF: [['none', 5], ['hijab', 5]],
    dress: { kind: 'thobe', m: 0.5, f: 0 },
    m: n('Adnan Bassam Daoud Faris Ghassan Hadi Ibrahim Jalal Kamal Luay Marwan Nabil Omran Qusay Rami Samir Tariq Ziad'),
    f: n('Abeer Basma Dalia Farah Ghada Hala Iman Jumana Kawthar Lubna Maysa Nisreen Rasha Ruba Sahar Thuraya Wafa Zeina'),
    last: n('al-Amiri al-Bakr al-Dahir al-Farouqi al-Haddad al-Jabouri al-Khatib al-Masri al-Najjar al-Qasim al-Rashidi al-Saffar al-Tamimi al-Wazzan al-Zubaidi Hamdan Mansour Nasser Sabbagh Shammari'),
  },
  persianTurkic: {
    name: 'Persian and Turkic', skin: [1, 7], mono: 0.25, beard: 0.35,
    hair: [['black', 5], ['darkBrown', 4], ['brown', 2]],
    texture: [['straight', 3], ['wavy', 5], ['curly', 2]],
    eyes: [[DARK, 3], [BROWN, 4], [HAZEL, 2], [GREEN, 1]],
    headM: [['none', 12], ['kufi', 1]], headF: [['none', 8], ['hijab', 3], ['shawl', 2]],
    m: n('Arash Bahram Cyrus Davoud Emre Farhad Ilkin Kaveh Koray Mehran Nurlan Orhan Parviz Rustam Sardar Timur Ulugbek Yashar'),
    f: n('Aigul Anahita Ceyda Dilnoza Elnaz Gulshan Laleh Mahsa Nazli Parisa Roya Selin Shirin Tahmineh Umida Yasaman Zarina Zeynep'),
    last: n('Abadani Aksoy Bayramov Dehghan Erdem Farahani Gunay Hosseinpour Karimov Mirzaei Nazarbek Ozturan Rahimov Sadeghi Tabrizi Umarov Vakili Yildirim Zandi Sultanov'),
  },
  southAsian: {
    name: 'South Asian', skin: [2, 10], mono: 0.05, beard: 0.3,
    hair: [['black', 7], ['darkBrown', 3], ['blueBlack', 1]],
    texture: [['straight', 4], ['wavy', 4], ['curly', 2]],
    eyes: darkEyes,
    headM: [['none', 12], ['turban', 2], ['kufi', 1]], headF: [['none', 12], ['shawl', 3], ['hijab', 1]],
    dress: { kind: 'nehru', m: 0.45, f: 0 },
    m: n('Aarav Bilal Chirag Devendra Farooq Girish Harjit Imran Jaswant Kiran Manish Nadeem Pranav Rohan Sandeep Tariq Vikram Yusuf'),
    f: n('Aditi Bushra Chitra Devika Fariha Gauri Harpreet Ishani Jaya Kavita Meher Nandini Parveen Rukhsana Shalini Tahira Uma Zoya'),
    last: n('Acharya Bhandari Chaudhry Deshmukh Fernando Gill Haque Iyer Jamwal Khatri Malhotra Nair Qureshi Rahman Sandhu Sengupta Siddiqui Thapa Varma Wickramasinghe'),
  },
  eastAsian: {
    name: 'East Asian', skin: [0, 6], mono: 1.6, beard: 0.08, familyFirst: true,
    hair: [['black', 8], ['blueBlack', 1], ['darkBrown', 2]],
    texture: [['straight', 8], ['wavy', 1.5], ['curly', 0.5]],
    eyes: darkEyes,
    headM: [['none', 1]], headF: [['none', 1]],
    m: n('Bowen Daiki Guang Haruto Jiho Jun Kenji Liang Minjun Ren Seong Shun Taeyang Wei Yichen Yuto Zhiwei Sora'),
    f: n('Aiko Chaewon Fang Hana Jia Jiwoo Mei Mio Ning Rin Seoyeon Shiori Xiulan Yuna Yuxi Akari Lihua Sumin'),
    last: n('Aoki Bai Cho Deng Endo Fujimori Han Huang Ishikawa Jang Kwon Liang Morita Nam Ogawa Shen Takeda Xu Yoon Zhao'),
  },
  southeastAsian: {
    name: 'Southeast Asian', skin: [2, 8], mono: 0.9, beard: 0.08,
    hair: [['black', 8], ['blueBlack', 1], ['darkBrown', 2]],
    texture: [['straight', 5], ['wavy', 3], ['curly', 1]],
    eyes: darkEyes,
    headM: [['none', 8], ['kufi', 1]], headF: [['none', 7], ['hijab', 2]],
    m: n('Anan Bayu Cahya Dimas Eko Hendra Khanh Makara Nanda Phong Rizal Somchai Surya Thanh Trung Vichet Wira Zaw'),
    f: n('Ayu Bich Chanthou Dewi Intan Kalaya Lestari Linh Malee Mya Ngoc Putri Ratana Sari Thida Trang Wulan Yin'),
    last: n('Ananta Bautista Chanthavong Dalisay Hartono Keo Lim Mahendra Nguyen-Binh Pramana Reyes Santoso Saetang Sok Thongsuk Tran-Minh Villanueva Wibowo Aung Pratama'),
  },
  westAfrican: {
    name: 'West and Central African', skin: [7, 11], mono: 0.05, beard: 0.28,
    hair: [['black', 9], ['darkBrown', 1]],
    texture: [['coily', 9], ['curly', 1]],
    eyes: darkEyes,
    headM: [['none', 10], ['kufi', 2]], headF: [['none', 5], ['headwrap', 4], ['hijab', 1]],
    dress: { kind: 'robe', m: 0.4, f: 0.25 },
    m: n('Abeni Boubacar Chidi Damilola Emeka Femi Ikenna Kwabena Lamine Mamadou Nnamdi Obinna Ousmane Sekou Tunde Uche Yaw Zoumana'),
    f: n('Abena Adaeze Aminata Bisi Chiamaka Efua Fatoumata Ifeoma Kadiatou Mariama Ngozi Nkechi Oumou Ronke Sira Titilayo Yaa Zainab'),
    last: n('Adebayo Bakayoko Camara Diallo Essien Fofana Gyamfi Ibekwe Kouyate Mensah Nwosu Okonkwo Quartey Sangare Tchoumi Ubaka Wontumi Yeboah Zongo Asante'),
  },
  eastAfrican: {
    name: 'East and Southern African', skin: [6, 11], mono: 0.05, beard: 0.2,
    hair: [['black', 9], ['darkBrown', 1]],
    texture: [['coily', 7], ['curly', 3]],
    eyes: darkEyes,
    headM: [['none', 12], ['kufi', 1]], headF: [['none', 7], ['headwrap', 2], ['shawl', 1], ['hijab', 1]],
    m: n('Abel Baraka Chanda Dawit Ephrem Jabari Kagiso Lungelo Mulugeta Mwangi Neo Otieno Sipho Tendai Tesfaye Thabo Wekesa Zuberi'),
    f: n('Achieng Bontle Chipo Desta Eshe Hiwot Kamaria Lerato Makena Nia Nomvula Rutendo Selam Sindiswa Tigist Wanjiru Zawadi Zodwa'),
    last: n('Abera Banda Chirwa Dlamini Gebre Hailu Kamau Khumalo Lwanga Mbeki-Sol Moyo Mutasa Ndlovu Odhiambo Phiri Tadesse Temba Wambua Zulu Kiplagat'),
  },
};

const BY_NATION: Record<CultureId, string> = {
  westEuropean: 'FRA DEU GBR IRL NLD BEL LUX CHE AUT MCO LIE',
  northEuropean: 'NOR SWE DNK FIN ISL EST LVA LTU GRL',
  slavic: 'RUS POL UKR BLR CZE SVK SRB HRV BIH SVN MKD MNE BGR ROU MDA HUN',
  southEuropean: 'ITA ESP PRT GRC MLT CYP ALB AND SMR VAT XKX ISR GEO ARM',
  northAmerican: 'USA CAN AUS NZL',
  latinAmerican: 'MEX BRA ARG COL PER VEN CHL ECU BOL PRY URY GTM CUB DOM HND NIC SLV CRI PAN PRI GUY SUR BLZ JAM HTI TTO BHS BRB',
  arab: 'SAU IRQ SYR JOR LBN YEM OMN ARE QAT KWT BHR EGY LBY TUN DZA MAR SDN MRT PSE ESH',
  persianTurkic: 'IRN TUR AZE KAZ UZB TKM KGZ TJK AFG MNG',
  southAsian: 'IND PAK BGD LKA NPL BTN MDV',
  eastAsian: 'CHN JPN KOR PRK TWN HKG MAC',
  southeastAsian: 'IDN VNM THA PHL MYS MMR KHM LAO SGP BRN TLS PNG FJI',
  westAfrican: 'NGA GHA CIV SEN MLI BFA NER GIN SLE LBR TGO BEN GMB GNB CPV CMR GAB COG COD CAF TCD GNQ STP',
  eastAfrican: 'ETH KEN TZA UGA RWA BDI SOM ERI DJI SSD ZAF ZWE ZMB MOZ MWI BWA NAM AGO LSO SWZ MDG MUS COM SYC',
};

export function cultureOfNation(nation: string): CultureId {
  const hit = (Object.keys(BY_NATION) as CultureId[]).find((k) => BY_NATION[k].split(' ').includes(nation));
  return hit ?? 'northAmerican'; // the widest mix, for anywhere unlisted
}
