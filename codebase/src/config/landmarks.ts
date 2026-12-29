/**
 * LANDMARKS AND NATURAL WONDERS: what makes a city or a piece of country known to the whole world, where it stands, and what it gives to whoever holds it.
 * A landmark belongs to a city (`province:city`, as the city list spells it); a wonder fills one zone, and nothing is ever built there.
 * The rules read this table through store/landmarks; the living map draws the piece of the same name (features/living/landmarks).
 */
import { zoneProvince } from '@/config/zones';
import type { LandmarkModel, NatureModel } from '@/features/living/landmarks';

export type LandmarkKind = 'cultural' | 'economic' | 'religious';
export interface Landmark { piece: LandmarkModel; pid: number; city: string; name: string; kind: LandmarkKind; says: string }
export interface Wonder { piece: NatureModel; zone: number; name: string; says: string; /** What its visitors spend in a year, $. */ pays: number }

/** What one gives. Shares are of the yearly output of its province; living and trust are points for the whole country, calm is unrest taken off its province. */
export const LANDMARK_GIVES: Record<LandmarkKind, { label: string; trade: number; output: number; living: number; trust: number; calm: number }> = {
  cultural: { label: 'Cultural landmark', trade: 0.005, output: 0, living: 0.4, trust: 0, calm: 1 },
  economic: { label: 'Economic landmark', trade: 0.01, output: 0.005, living: 0, trust: 0, calm: 0 },
  religious: { label: 'Religious landmark', trade: 0.003, output: 0, living: 0, trust: 0.4, calm: 4 },
};
export const WONDER_GIVES = { label: 'Natural wonder', living: 0.4, trust: 0.2 } as const;
/** However many a country has: the most points they add to how its people live and to the trust in its government. */
export const LANDMARK_MOST = { living: 3, trust: 3 } as const;
/** Standing before the world, once: for taking one, and for losing one. */
export const LANDMARK_PRESTIGE = { take: 2, lose: 2 } as const;

type Row = [piece: LandmarkModel, pid: number, city: string, name: string, kind: 'c' | 'e' | 'r', says: string];
const KIND = { c: 'cultural', e: 'economic', r: 'religious' } as const;
/** Where a city has two, the first stands in its middle. */
const ROWS: Row[] = [
  // Europe
  ['eiffel', 2842, 'Paris', 'Eiffel Tower', 'c', 'The iron tower every visitor to Paris climbs.'],
  ['triomphe', 2842, 'Paris', 'Arc de Triomphe', 'c', 'The names of victories, cut in stone.'],
  ['bigBen', 160, 'London', 'Big Ben and Parliament', 'c', 'The clock and the parliament on the Thames.'],
  ['towerBridge', 160, 'London', 'Tower Bridge', 'e', 'It opens for ships as it has since 1894.'],
  ['brandenburg', 6294, 'Berlin', 'Brandenburg Gate', 'c', 'The gate that was once a border.'],
  ['cologne', 6341, 'Cologne', 'Cologne Cathedral', 'r', 'Six hundred years in the building.'],
  ['ecb', 6308, 'Frankfurt', 'European Central Bank', 'e', 'The euro is kept from here.'],
  ['stephens', 1700, 'Vienna', "St Stephen's Cathedral", 'r', 'The patterned roof over old Vienna.'],
  ['pragueCastle', 5328, 'Prague', 'Prague Castle', 'c', 'Kings, emperors and presidents have lived in it.'],
  ['budapest', 6840, 'Budapest', 'Hungarian Parliament', 'c', 'The great dome on the Danube.'],
  ['cultureScience', 10191, 'Warsaw', 'Palace of Culture and Science', 'c', 'It is seen from every corner of Warsaw.'],
  ['colosseum', 8096, 'Rome', 'Colosseum', 'c', 'Fifty thousand Romans sat here.'],
  ['peters', 8096, 'Rome', "St Peter's Basilica", 'r', 'Pilgrims come from every country on earth.'],
  ['duomoMilan', 8049, 'Milan', 'Milan Cathedral', 'r', 'A forest of marble spires.'],
  ['pisa', 8083, 'Pisa', 'Leaning Tower', 'c', 'It has leaned since before it was finished.'],
  ['campanile', 8064, 'Venice', "St Mark's Campanile", 'c', 'The bell tower ships steered home by.'],
  ['florence', 8082, 'Florence', "Brunelleschi's Dome", 'r', 'Still the largest dome of brick in the world.'],
  ['gateEurope', 11708, 'Madrid', 'Gate of Europe', 'e', 'Two towers that lean towards each other.'],
  ['sagrada', 11654, 'Barcelona', 'Sagrada Família', 'r', "Gaudí's church, begun in 1882."],
  ['alhambra', 11682, 'Granada\u200e', 'Alhambra', 'c', 'The red palace of the last emirs of Spain.'],
  ['belem', 10257, 'Lisbon', 'Belém Tower', 'c', 'The last of home the explorers saw.'],
  ['parthenon', 6497, 'Athens', 'Parthenon', 'c', 'The temple above the city that invented the vote.'],
  ['hagia', 13494, 'Istanbul', 'Hagia Sophia', 'r', 'Church, mosque, and a wonder for fifteen centuries.'],
  ['anitkabir', 13434, 'Ankara', 'Anıtkabir', 'c', 'Where the founder of the republic lies.'],
  ['basil', 10494, 'Moscow', "St Basil's Cathedral", 'r', 'The painted domes on Red Square.'],
  ['isaac', 10756, 'St.  Petersburg', "St Isaac's Cathedral", 'r', 'A hundred kilos of gold on its dome.'],
  ['motherland', 10641, 'Volgograd', 'The Motherland Calls', 'c', 'She stands where the great battle was won.'],
  ['sophiaKyiv', 13267, 'Kyiv', "St Sophia's Cathedral", 'r', 'A thousand years of Kyiv under golden domes.'],
  ['minskLibrary', 1777, 'Minsk', 'National Library', 'c', 'A diamond of glass full of books.'],
  ['bucharest', 10311, 'Bucharest', 'Palace of the Parliament', 'c', 'The heaviest building in the world.'],
  ['nevsky', 3179, 'Sofia', 'Alexander Nevsky Cathedral', 'r', 'Built in thanks for a freed country.'],
  ['sava', 7981, 'Belgrade', 'Church of Saint Sava', 'r', 'The white church above Belgrade.'],
  ['stockholm', 12016, 'Stockholm', 'City Hall', 'c', 'The Nobel banquet is held here every winter.'],
  ['osloOpera', 2029, 'Oslo', 'Opera House', 'c', 'You may walk on its roof, down to the fjord.'],
  ['helsinki', 5920, 'Helsinki', 'Helsinki Cathedral', 'r', 'White and green above the harbour.'],
  ['hallgrim', 6854, 'Reykjavík', 'Hallgrímskirkja', 'r', 'A church shaped like cooling lava.'],
  ['atomium', 1821, 'Brussels', 'Atomium', 'c', 'An atom of iron, 165 billion times too large.'],
  ['windmill', 1475, 'Amsterdam', 'The windmills', 'c', 'They pumped a country out of the sea.'],
  ['dublin', 7523, 'Dublin', 'The Spire', 'c', 'A needle of steel over the Liffey.'],
  ['jetEau', 12052, 'Geneva', "Jet d'Eau", 'c', 'Half a ton of water a second, 140 metres up.'],
  // The Americas
  ['liberty', 842, 'New York', 'Statue of Liberty', 'c', 'The first of America that millions saw.'],
  ['empire', 842, 'New York', 'Empire State Building', 'e', 'Built in 410 days.'],
  ['capitolUS', 783, 'Washington,  D.C.', 'The Capitol', 'c', 'Where the laws of the United States are made.'],
  ['washington', 783, 'Washington,  D.C.', 'Washington Monument', 'c', 'Still the tallest obelisk in the world.'],
  ['goldenGate', 1067, 'San Francisco', 'Golden Gate Bridge', 'e', 'The red bridge in the fog.'],
  ['hollywood', 884, 'Los Angeles', 'Hollywood Sign', 'e', 'Nine white letters the whole world can read.'],
  ['willis', 575, 'Chicago', 'Willis Tower', 'e', 'For 25 years nothing on earth was taller.'],
  ['spaceNeedle', 581, 'Seattle', 'Space Needle', 'c', 'What 1962 thought tomorrow would look like.'],
  ['gatewayArch', 585, 'St. Louis', 'Gateway Arch', 'c', 'The door to the West.'],
  ['independenceHall', 804, 'Philadelphia', 'Independence Hall', 'c', 'The Declaration was signed in it.'],
  ['saturn', 894, 'Houston', 'Saturn V', 'c', 'Rockets like this one went to the Moon.'],
  ['reunion', 460, 'Dallas', 'Reunion Tower', 'e', 'The ball of lights over Dallas.'],
  ['renaissance', 547, 'Detroit', 'Renaissance Center', 'e', 'The glass towers of the motor city.'],
  ['cnTower', 3514, 'Toronto', 'CN Tower', 'e', 'It talks to half of Ontario.'],
  ['peaceTower', 3470, 'Ottawa', 'Peace Tower', 'c', 'The parliament on its hill.'],
  ['biosphere', 3468, 'Montréal', 'Biosphère', 'c', "What is left of the world's fair of 1967."],
  ['canadaPlace', 3609, 'Vancouver', 'Canada Place', 'e', 'White sails where the cruise ships land.'],
  ['angel', 9174, 'Mexico City', 'Angel of Independence', 'c', 'Where Mexico meets when it has won.'],
  ['chichen', 9431, 'Mérida', 'Chichén Itzá', 'r', 'Twice a year a serpent of light climbs its steps.'],
  ['capitolio', 3916, 'Havana', 'El Capitolio', 'c', 'The white dome over old Havana.'],
  ['redeemer', 2579, 'Rio de Janeiro', 'Christ the Redeemer', 'r', 'He holds his arms out over the bay.'],
  ['estaiada', 2589, 'São Paulo', 'Estaiada Bridge', 'e', 'Two roads through one great X.'],
  ['brasilia', 2746, 'Brasília', 'National Congress', 'c', 'A capital drawn on an empty plain.'],
  ['obelisco', 1095, 'Buenos Aires', 'Obelisco', 'c', 'In the middle of the widest street in the world.'],
  ['costanera', 4132, 'Santiago', 'Gran Torre', 'e', 'The tallest tower of South America.'],
  ['limaCathedral', 9964, 'Lima', 'Lima Cathedral', 'r', 'It has been rebuilt after every earthquake.'],
  ['machuPicchu', 9945, 'Cusco', 'Machu Picchu', 'c', 'The city the conquerors never found.'],
  ['monserrate', 2109, 'Bogota', 'Monserrate', 'r', 'The white church on the mountain.'],
  ['middleWorld', 5474, 'Quito', 'Middle of the World', 'c', 'One foot in each half of the earth.'],
  ['gateSun', 1914, 'La Paz', 'Gate of the Sun', 'r', 'Cut from one stone before the Incas.'],
  ['parqueCentral', 12681, 'Caracas', 'Parque Central Towers', 'e', 'The twin towers of the oil years.'],
  ['canalLocks', 9820, 'Panama City', 'Canal locks', 'e', 'Ships climb over a continent here.'],
  ['tikal', 6557, 'Flores', 'Tikal', 'r', 'Temples that stand above the jungle.'],
  ['salvo', 15015, 'Montevideo', 'Palacio Salvo', 'c', 'Once the tallest house of the continent.'],
  // Africa
  ['pyramids', 5504, 'Giza', 'Pyramids of Giza', 'c', 'The last of the seven wonders still standing.'],
  ['citadel', 5487, 'Cairo', 'Citadel of Cairo', 'r', "Saladin's fortress and the mosque inside it."],
  ['alexandria', 5486, 'Alexandria', 'The great library', 'c', 'The library of Alexandria, built again.'],
  ['karnak', 5544, 'Luxor', 'Karnak', 'c', 'Thirty pharaohs built at this temple.'],
  ['abuSimbel', 5521, 'Aswan', 'Abu Simbel', 'c', 'Moved stone by stone to save it from the lake.'],
  ['martyrs', 425, 'Algiers', "Martyrs' Memorial", 'c', 'Three palm leaves for those who fell.'],
  ['hassan', 6057, 'Casablanca', 'Hassan II Mosque', 'r', 'It stands half over the ocean.'],
  ['koutoubia', 6029, 'Marrakesh', 'Koutoubia', 'r', 'No house in Marrakesh may stand higher.'],
  ['renaissanceDakar', 11293, 'Dakar', 'African Renaissance Monument', 'c', 'Taller than the Statue of Liberty.'],
  ['djenne', 9015, 'Djenné', 'Great Mosque of Djenné', 'r', 'The whole town plasters it anew each year.'],
  ['yamoussoukro', 3798, 'Yamoussoukro', 'Our Lady of Peace', 'r', 'One of the largest churches in the world.'],
  ['blackStar', 6383, 'Accra', 'Black Star Gate', 'c', 'The first country south of the Sahara to be free.'],
  ['lagosTheatre', 14841, 'Lagos', 'National Theatre', 'c', 'Shaped like the cap of a general.'],
  ['abujaMosque', 14736, 'Abuja', 'National Mosque', 'r', 'The golden dome of the capital.'],
  ['limete', 2960, 'Kinshasa', 'Limete Tower', 'c', 'The concrete tower over Kinshasa.'],
  ['netoMausoleum', 1373, 'Luanda', 'Agostinho Neto Mausoleum', 'c', 'It points where the first president looked.'],
  ['kicc', 7720, 'Nairobi', 'Kenyatta Centre', 'e', "Where East Africa does its business."],
  ['africanUnion', 5820, 'Addis Ababa', 'African Union', 'c', 'Every country of the continent has a seat.'],
  ['meroe', 11912, 'Khartoum', 'Pyramids of Meroë', 'c', 'Sudan has more pyramids than Egypt.'],
  ['kigali', 10996, 'Kigali', 'Convention Centre', 'e', 'The dome that lights up the hills.'],
  ['zimbabwe', 13055, 'Masvingo', 'Great Zimbabwe', 'c', 'Walls without mortar that named a country.'],
  ['hillbrow', 11493, 'Johannesburg', 'Hillbrow Tower', 'e', 'The skyline of the city of gold.'],
  ['unionBuildings', 11494, 'Pretoria', 'Union Buildings', 'c', 'Mandela took his oath on these steps.'],
  ['tableMountain', 11476, 'Cape Town', 'Table Mountain', 'c', 'The flat mountain sailors looked for.'],
  // The Middle East
  ['kaaba', 11228, 'Makkah', 'The Kaaba', 'r', 'Two billion people pray towards it.'],
  ['nabawi', 11218, 'Medina', "The Prophet's Mosque", 'r', 'The green dome and the white courts.'],
  ['kingdomCentre', 11206, 'Riyadh', 'Kingdom Centre', 'e', 'The tower with the sky in it.'],
  ['burjKhalifa', 13355, 'Dubai', 'Burj Khalifa', 'e', 'Nothing built by people is higher.'],
  ['burjArab', 13355, 'Dubai', 'Burj Al Arab', 'e', 'A sail on an island of its own.'],
  ['zayed', 13326, 'Abu Dhabi', 'Sheikh Zayed Mosque', 'r', 'Eighty-two white domes.'],
  ['islamicArt', 13317, 'Doha', 'Museum of Islamic Art', 'c', 'Fourteen centuries of art in the bay.'],
  ['kuwaitTowers', 13308, 'Kuwait City', 'Kuwait Towers', 'c', 'Water for the city, in blue spheres.'],
  ['manamaTrade', 13302, 'Manama', 'World Trade Center', 'e', 'The first towers to carry wind turbines.'],
  ['oldSanaa', 13088, 'Sanaa', 'Old city of Sanaa', 'c', 'Tower houses older than most countries.'],
  ['shaheed', 7467, 'Baghdad', 'Al-Shaheed Monument', 'c', 'A blue dome split in two.'],
  ['samarra', 7511, 'Samarra', 'Spiral minaret', 'r', 'The tower that winds into the sky.'],
  ['karbala', 7500, 'Karbala', 'Imam Husayn Shrine', 'r', 'The largest pilgrimage on earth walks here.'],
  ['najaf', 7461, 'Najaf', 'Imam Ali Shrine', 'r', 'The golden dome of Najaf.'],
  ['mashhad', 7286, 'Mashhad', 'Imam Reza Shrine', 'r', 'Twenty million pilgrims a year.'],
  ['azadi', 7239, 'Tehran', 'Azadi Tower', 'c', 'The gate of Tehran.'],
  ['shahMosque', 7330, 'Isfahan', 'Shah Mosque', 'r', 'Half the world, they said, is Isfahan.'],
  ['persepolis', 7371, 'Shiraz', 'Persepolis', 'c', 'The capital Alexander burnt.'],
  ['umayyad', 12073, 'Damascus', 'Umayyad Mosque', 'r', 'People have prayed on this spot for 3,000 years.'],
  ['aleppo', 12074, 'Aleppo', 'Citadel of Aleppo', 'c', 'The fortress on its mound.'],
  ['petra', 6771, "Ma'an", 'Petra', 'c', 'A city cut out of red rock.'],
  ['domeRock', 13530, 'Jerusalem', 'Dome of the Rock', 'r', 'The golden dome over the holy city.'],
  ['azrieli', 13532, 'Tel Aviv', 'Azrieli Center', 'e', 'A circle, a triangle and a square.'],
  ['flameTowers', 1712, 'Baku', 'Flame Towers', 'e', 'Three flames for the land of fire.'],
  ['sameba', 6251, 'Tbilisi', 'Holy Trinity Cathedral', 'r', 'The golden roof above Tbilisi.'],
  ['darulAman', 27, 'Kabul', 'Darul Aman Palace', 'c', 'Ruined by war and built up again.'],
  // South and Central Asia
  ['faisal', 9560, 'Islamabad', 'Faisal Mosque', 'r', 'A desert tent under the Margalla Hills.'],
  ['badshahi', 9738, 'Lahore', 'Badshahi Mosque', 'r', 'The red mosque of the Mughals.'],
  ['minarPakistan', 9738, 'Lahore', 'Minar-e-Pakistan', 'c', 'Where the country was first asked for.'],
  ['mazarQuaid', 9651, 'Karachi', 'Mazar-e-Quaid', 'c', 'The founder of Pakistan lies here.'],
  ['babKhyber', 9755, 'Peshawar', 'Bab-e-Khyber', 'e', 'The gate of the pass every army has used.'],
  ['rukneAlam', 9705, 'Multan', 'Shah Rukn-e-Alam', 'r', 'The great tomb of the city of saints.'],
  ['indiaGate', 14502, 'New Delhi', 'India Gate', 'c', 'It remembers the soldiers who did not come home.'],
  ['lotus', 14510, 'Delhi', 'Lotus Temple', 'r', 'Open to every faith.'],
  ['tajMahal', 14424, 'Agra', 'Taj Mahal', 'c', 'The most famous grave in the world.'],
  ['gatewayIndia', 14280, 'Mumbai', 'Gateway of India', 'c', 'The last British soldiers left through it.'],
  ['victoriaMemorial', 14178, 'Kolkata', 'Victoria Memorial', 'c', 'White marble in the green of the Maidan.'],
  ['kapali', 14428, 'Chennai', 'Kapaleeshwarar Temple', 'r', 'Its gate is covered in gods.'],
  ['charminar', 14454, 'Hyderabad', 'Charminar', 'c', 'Four minarets at the crossing of four roads.'],
  ['vidhana', 14244, 'Bengaluru', 'Vidhana Soudha', 'c', "The granite parliament of Karnataka."],
  ['goldenTemple', 14202, 'Amritsar', 'Golden Temple', 'r', 'Everyone who comes is fed.'],
  ['hawaMahal', 14326, 'Jaipur', 'Hawa Mahal', 'c', 'Nearly a thousand windows for the wind.'],
  ['meenakshi', 14351, 'Madurai', 'Meenakshi Temple', 'r', 'Fourteen towers of painted gods.'],
  ['statueUnity', 13890, 'Vadodara', 'Statue of Unity', 'c', 'The tallest statue in the world.'],
  ['dhakaParliament', 13570, 'Dhaka', 'National Parliament', 'c', 'Concrete and water, by Louis Kahn.'],
  ['boudhanath', 6622, 'Kathmandu', 'Boudhanath', 'r', 'The eyes look in all four directions.'],
  ['lotusTower', 11785, 'Colombo', 'Lotus Tower', 'e', 'A lotus bud 350 metres high.'],
  ['ruwanweli', 11770, 'Anuradhapura', 'Ruwanwelisaya', 'r', 'The white dome of an ancient capital.'],
  ['potala', 4872, 'Lhasa', 'Potala Palace', 'r', 'A thousand rooms at 3,700 metres.'],
  ['registan', 12612, 'Samarkand', 'Registan', 'c', 'Three schools on the Silk Road.'],
  ['bayterek', 7574, 'Nur-Sultan', 'Bayterek', 'c', 'The tree with the golden egg.'],
  ['neutrality', 11101, 'Ashgabat', 'Neutrality Monument', 'c', 'The arch of a country in no alliance.'],
  // East and South-East Asia, Oceania
  ['heaven', 4503, 'Beijing', 'Temple of Heaven', 'r', 'Emperors prayed here for the harvest.'],
  ['tiananmen', 4503, 'Beijing', 'Tiananmen', 'c', 'The gate of the Forbidden City.'],
  ['orientalPearl', 5296, 'Shanghai', 'Oriental Pearl Tower', 'e', 'The pearls on the Bund.'],
  ['wildGoose', 4732, 'Xian', 'Giant Wild Goose Pagoda', 'r', 'Where the Silk Road began.'],
  ['bankChina', 15188, 'Hong Kong', 'Bank of China Tower', 'e', 'Glass triangles over the harbour.'],
  ['canton', 5247, 'Guangzhou', 'Canton Tower', 'e', 'The tower with the narrow waist.'],
  ['yellowCrane', 4937, 'Wuhan', 'Yellow Crane Tower', 'c', 'Poets have climbed it for 1,800 years.'],
  ['harbinSophia', 4308, 'Harbin', 'Saint Sophia Cathedral', 'r', 'A Russian church in the ice city.'],
  ['taipei101', 12123, 'Taipei', 'Taipei 101', 'e', 'A steel ball of 660 tons holds it still.'],
  ['tokyoTower', 8177, 'Tokyo', 'Tokyo Tower', 'c', 'Red and white over the city since 1958.'],
  ['skytree', 8177, 'Tokyo', 'Skytree', 'e', 'The tallest tower in the world.'],
  ['goldenPavilion', 8162, 'Kyoto', 'Golden Pavilion', 'r', 'It is covered in leaf of gold.'],
  ['osakaCastle', 8164, 'Ōsaka', 'Osaka Castle', 'c', 'The castle that united Japan.'],
  ['hiroshimaDome', 8271, 'Hiroshima', 'Peace Memorial', 'c', 'Left as it was, so that nobody forgets.'],
  ['seoulTower', 7943, 'Seoul', 'Seoul Tower', 'c', 'It stands on the hill in the middle of Seoul.'],
  ['ryugyong', 7875, 'Pyongyang', 'Ryugyong Hotel', 'c', '105 floors, and never a guest.'],
  ['genghis', 8631, 'Ulaanbaatar', 'Genghis Khan statue', 'c', 'The rider looks towards his birthplace.'],
  ['watArun', 12332, 'Bangkok', 'Wat Arun', 'r', 'The temple of the dawn, on the river.'],
  ['angkor', 3339, 'Siem Reap', 'Angkor Wat', 'r', 'The largest temple ever built.'],
  ['hoMausoleum', 12800, 'Hanoi', 'Ho Chi Minh Mausoleum', 'c', 'Where the founder of the state lies.'],
  ['bitexco', 12827, 'Ho Chi Minh City', 'Bitexco Tower', 'e', 'The new money of an old port.'],
  ['thatLuang', 8361, 'Vientiane', 'Pha That Luang', 'r', 'The golden stupa on every banknote.'],
  ['shwedagon', 13779, 'Yangon', 'Shwedagon Pagoda', 'r', 'Tons of gold and thousands of diamonds.'],
  ['petronas', 8870, 'Kuala Lumpur', 'Petronas Towers', 'e', 'Twins, with a bridge between them.'],
  ['marinaBay', 8036, 'Singapore', 'Marina Bay Sands', 'e', 'A ship on top of three towers.'],
  ['merlion', 8036, 'Singapore', 'Merlion', 'c', 'Half lion, half fish.'],
  ['monas', 7028, 'Jakarta', 'National Monument', 'c', 'A flame of gold for independence.'],
  ['borobudur', 6895, 'Yogyakarta', 'Borobudur', 'r', 'Seventy-two buddhas under stone bells.'],
  ['baliGate', 6881, 'Denpasar', "Gates of Bali", 'r', 'The split gate between two worlds.'],
  ['manilaCathedral', 10122, 'Manila', 'Manila Cathedral', 'r', 'Rebuilt after every fire, quake and war.'],
  ['operaHouse', 1498, 'Sydney', 'Opera House', 'c', 'White sails in the harbour.'],
  ['harbourBridge', 1498, 'Sydney', 'Harbour Bridge', 'e', 'They call it the coat hanger.'],
  ['flinders', 1536, 'Melbourne', 'Flinders Street Station', 'c', 'Everyone meets under the clocks.'],
  ['canberra', 1503, 'Canberra', 'Parliament House', 'c', 'You may walk over the heads of the government.'],
  ['skyTower', 3125, 'Auckland', 'Sky Tower', 'e', 'The tallest tower of the southern seas.'],
  ['omarAli', 3144, 'Bandar Seri Begawan', 'Omar Ali Saifuddien Mosque', 'r', 'A golden dome over a village on stilts.'],
];
export const LANDMARKS: Landmark[] = ROWS.map(([piece, pid, city, name, kind, says]) => ({ piece, pid, city, name, kind: KIND[kind], says }));

const M = 1e6;
/** One zone each, taken where it really lies. `pays`: the size of the real thing, not to the dollar. */
export const WONDERS: readonly Wonder[] = [
  { piece: 'everest', zone: 106082, name: 'Mount Everest', says: 'The roof of the world.', pays: 300 * M },
  { piece: 'k2', zone: 152834, name: 'K2', says: 'The hardest mountain there is.', pays: 30 * M },
  { piece: 'kilimanjaro', zone: 195201, name: 'Kilimanjaro', says: 'Snow three degrees from the equator.', pays: 100 * M },
  { piece: 'fuji', zone: 130994, name: 'Mount Fuji', says: 'The mountain on every picture of Japan.', pays: 1000 * M },
  { piece: 'matterhorn', zone: 193074, name: 'Matterhorn', says: 'The pyramid of the Alps.', pays: 700 * M },
  { piece: 'denali', zone: 12325, name: 'Denali', says: 'The highest of North America.', pays: 500 * M },
  { piece: 'aconcagua', zone: 20625, name: 'Aconcagua', says: 'The highest outside Asia.', pays: 30 * M },
  { piece: 'ararat', zone: 215507, name: 'Mount Ararat', says: 'Where the Ark is said to have landed.', pays: 30 * M },
  { piece: 'damavand', zone: 117250, name: 'Damavand', says: 'The white giant of Persian legend.', pays: 30 * M },
  { piece: 'etna', zone: 130082, name: 'Mount Etna', says: 'It has been smoking since before Rome.', pays: 150 * M },
  { piece: 'kilauea', zone: 16019, name: 'Kīlauea', says: 'New land is made here.', pays: 170 * M },
  { piece: 'klyuchevskaya', zone: 173843, name: 'Klyuchevskaya Sopka', says: 'The great volcano of Kamchatka.', pays: 20 * M },
  { piece: 'bromo', zone: 110754, name: 'Mount Bromo', says: 'A volcano in a sea of sand.', pays: 80 * M },
  { piece: 'uluru', zone: 26241, name: 'Uluru', says: 'The red heart of Australia.', pays: 300 * M },
  { piece: 'grandCanyon', zone: 11650, name: 'Grand Canyon', says: 'Two billion years, laid open.', pays: 800 * M },
  { piece: 'niagara', zone: 13121, name: 'Niagara Falls', says: 'A lake falls over a cliff, day and night.', pays: 1500 * M },
  { piece: 'victoriaFalls', zone: 209219, name: 'Victoria Falls', says: 'The smoke that thunders.', pays: 200 * M },
  { piece: 'iguazu', zone: 17442, name: 'Iguazú Falls', says: '275 falls in one bend of a river.', pays: 300 * M },
  { piece: 'angelFalls', zone: 204243, name: 'Angel Falls', says: 'The highest waterfall on earth.', pays: 30 * M },
  { piece: 'uyuni', zone: 30306, name: 'Salar de Uyuni', says: 'A mirror the size of a country.', pays: 100 * M },
  { piece: 'moreno', zone: 20081, name: 'Perito Moreno Glacier', says: 'A wall of ice that still advances.', pays: 200 * M },
  { piece: 'causeway', zone: 2881, name: "Giant's Causeway", says: 'Forty thousand columns, laid by a giant.', pays: 100 * M },
  { piece: 'geysir', zone: 109826, name: 'Geysir', says: 'Every hot spring that leaps is named after it.', pays: 300 * M },
  { piece: 'oldFaithful', zone: 14898, name: 'Yellowstone', says: 'Old Faithful keeps its time.', pays: 600 * M },
  { piece: 'fjord', zone: 32594, name: 'Geirangerfjord', says: 'The sea between the mountains.', pays: 300 * M },
  { piece: 'milford', zone: 49970, name: 'Milford Sound', says: 'Where the rain falls into the sea in ribbons.', pays: 200 * M },
  { piece: 'richat', zone: 146001, name: 'Eye of the Sahara', says: 'Astronauts steer by it.', pays: 5 * M },
  { piece: 'cappadocia', zone: 216002, name: 'Cappadocia', says: 'Chimneys of stone, and balloons at dawn.', pays: 500 * M },
  { piece: 'pamukkale', zone: 214289, name: 'Pamukkale', says: 'A castle of white water.', pays: 200 * M },
  { piece: 'zhangjiajie', zone: 80083, name: 'Zhangjiajie', says: 'Three thousand pillars in the mist.', pays: 1500 * M },
  { piece: 'halong', zone: 204785, name: 'Hạ Long Bay', says: 'A dragon came down to the sea here.', pays: 700 * M },
  { piece: 'wadiRum', zone: 108370, name: 'Wadi Rum', says: 'The valley of the moon.', pays: 100 * M },
  { piece: 'monumentValley', zone: 11331, name: 'Monument Valley', says: 'The West, as every film has shown it.', pays: 100 * M },
  { piece: 'socotra', zone: 210818, name: 'Socotra', says: "Dragon's blood trees grow nowhere else.", pays: 10 * M },
  { piece: 'baobabs', zone: 140579, name: 'Avenue of the Baobabs', says: 'Trees that were old when ships first came.', pays: 20 * M },
  { piece: 'ngorongoro', zone: 195220, name: 'Ngorongoro Crater', says: 'Twenty-five thousand animals in one bowl.', pays: 200 * M },
  { piece: 'chocolateHills', zone: 161329, name: 'Chocolate Hills', says: 'More than a thousand, and all alike.', pays: 60 * M },
  { piece: 'darvaza', zone: 177795, name: 'Darvaza gas crater', says: 'It was lit in 1971, and burns still.', pays: 5 * M },
  { piece: 'banff', zone: 57476, name: 'Banff', says: 'Blue lakes under the Rockies.', pays: 1000 * M },
];
const byZone = new Map(WONDERS.map((w) => [w.zone, w])), byProvince = new Map(WONDERS.map((w) => [zoneProvince(w.zone), w]));
export const wonderOn = (zone: number): Wonder | undefined => byZone.get(zone);
/** The wonder that lies in a province (never more than one). */
export const wonderIn = (pid: number): Wonder | undefined => byProvince.get(pid);
const inProvince = new Map<number, Landmark[]>();
for (const l of LANDMARKS) inProvince.set(l.pid, [...(inProvince.get(l.pid) ?? []), l]);
export const landmarksIn = (pid: number): readonly Landmark[] => inProvince.get(pid) ?? [];

/** What we built ourselves (store/ourWonder) stands among them like any other; what is still being built is only seen. */
let ours: readonly Landmark[] = [];
let rising: readonly Landmark[] = [];
export function setOurs(done: readonly Landmark[], works: readonly Landmark[]): void {
  for (const l of ours) { LANDMARKS.splice(LANDMARKS.indexOf(l), 1); inProvince.set(l.pid, inProvince.get(l.pid)!.filter((x) => x !== l)); }
  for (const l of done) { LANDMARKS.push(l); inProvince.set(l.pid, [...(inProvince.get(l.pid) ?? []), l]); }
  ours = done; rising = works;
}
export const isOurs = (l: Landmark): boolean => ours.includes(l);
/** The landmarks of a province and those going up there, as they stand on the ground. */
export const standingIn = (pid: number): readonly Landmark[] => (rising.length ? [...landmarksIn(pid), ...rising.filter((l) => l.pid === pid)] : landmarksIn(pid));
