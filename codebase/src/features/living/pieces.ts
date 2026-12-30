/**
 * The table of pieces: code, name, size on the map, model. A new resource, building or unit is one row here; everything else (light, paper,
 * movement, building, damage, far view, drawing in one call) it gets for free.
 */
import sizes from './sizes.json';
import type * as THREE from 'three';
import { join, tools, type Tools } from './kit';
import { C, RESOURCES } from './look';
import * as U from './units';
import * as W from './works';
import * as AR from './army';
import * as AI from './air';
import * as NA from './navy';
import * as EN from './energy';
import * as IN from './industry';
import * as CI from './civic';
import * as BA from './bases';
import * as TW from './townworks';
import * as PA from './parts';
import { cityRows, temple } from './cities';
import { landmarkRows } from './landmarks';

interface Row { name: string; /** Ground units to a metre of the model. Machines are larger than houses, as on any map table. */ scale: number; model: (t: Tools) => THREE.BufferGeometry }
const row = (name: string, scale: number, model: Row['model']): Row => ({ name, scale, model });
const ARMY = 0.26, CIVIL = 0.17, WORK = 0.27, TOWN = 0.2, BIG = 0.25, MAN = 0.62;
const TABLE = {
  // forces
  tank: row('Tank', ARMY, U.tank), howitzer: row('Howitzer', ARMY, U.howitzer), truck: row('Army lorry', ARMY * 0.86, U.truck), soldier: row('Soldier', 0.62, U.soldier(0)), rocketman: row('Soldier with a launcher', 0.62, U.soldier(1)), radioman: row('Soldier with a radio', 0.62, U.soldier(2)), colours: row('Colours', 0.55, U.colours),
  jet: row('Fighter jet', 0.3, U.jet), heli: row('Attack helicopter', 0.27, U.heli), gunboat: row('River gunboat', 0.19, U.gunboat), post: row('Army post', 0.3, W.post),
  // traffic
  lorryA: row('Lorry', CIVIL, U.lorry('#4e6f8a', C.sand)), lorryB: row('Lorry', CIVIL, U.lorry(C.ochre, C.cream)), tanker: row('Oil lorry', CIVIL, U.tanker), car: row('Car', CIVIL, U.car), tractor: row('Tractor', 0.24, U.tractor), loco: row('Locomotive', 0.16, U.loco), wagonTank: row('Oil wagon', 0.16, U.wagon('tank')), wagonCoal: row('Coal wagon', 0.16, U.wagon('coal')), wagonBox: row('Goods wagon', 0.16, U.wagon('box')),
  // works
  pumpjack: row('Oil pump', WORK * 1.2, W.pumpjack), rig: row('Oil rig', WORK, W.rigTower), oilTanks: row('Oil tanks', WORK * 0.8, W.oilTanks), farm: row('Farm', WORK * 0.86, W.farm), coalMine: row('Coal mine', WORK, W.mine(C.coal)), ironMine: row('Iron mine', WORK, W.mine(C.iron)), digger: row('Digger', 0.26, W.digger), power: row('Power plant', WORK * 0.96, W.power), factory: row('Factory', WORK * 0.84, W.factory),
  scaffold: row('Scaffold', WORK, W.scaffold), crane: row('Crane', WORK, W.crane), stacks: row('Building material', WORK, W.stacks), pylon: row('Pylon', 0.2, W.pylon), bridgeRoad: row('Road bridge', 0.34, W.bridge(false)), bridgeRail: row('Rail bridge', 0.34, W.bridge(true)), barrier: row('Level crossing', 0.3, W.barrier),
  // towns
  house0: row('House', TOWN, W.house(0)), house1: row('House', TOWN, W.house(1)), house2: row('House', TOWN, W.house(2)), house3: row('House', TOWN, W.house(3)), block: row('Block of flats', TOWN, W.house(4)), tower: row('Tower', TOWN, W.house(5)), mosque: row('Mosque', TOWN * 1.1, W.house(6)),
  // green and ground
  tree: row('Tree', 0.33, W.tree(0)), palm: row('Palm', 0.33, W.tree(1)), bush: row('Bush', 0.33, W.tree(2)), acacia: row('Acacia', 0.36, W.tree(3)), wheat: row('Wheat', 0.36, W.wheat(C.wheat, 1)), wheatGreen: row('Young wheat', 0.36, W.wheat('#7f8848', 0.72)), reeds: row('Reeds', 0.4, W.tuft('#7d8a47', 1.25)), wildGrain: row('Wild grain', 0.36, W.tuft('#b9a056', 1)), cotton: row('Cotton', 0.34, W.cotton), coalRock: row('Coal', 0.3, W.rock(C.coal)), ironRock: row('Iron ore', 0.3, W.rock(C.iron)), stone: row('Stone', 0.25, W.rock('#a0907a')),
  base: row('Base', 0.3, W.base),
  // -- the army --
  castTank: row('Cast-turret tank', ARMY, AR.castTank), unmannedTank: row('Unmanned-turret tank', ARMY, AR.unmannedTank), railTank: row('Railgun tank', ARMY, AR.railTank), ifv: row('Infantry fighting vehicle', ARMY, AR.ifv), wheeled: row('Wheeled carrier', ARMY, AR.wheeled), mineTruck: row('Mine-protected truck', ARMY, AR.mineTruck), robot: row('Robot combat vehicle', ARMY * 1.1, AR.robot),
  towedGun: row('Towed howitzer', ARMY, AR.towedGun), rocketLorry: row('Rocket artillery', ARMY * 0.9, AR.rocketLorry), mortar: row('Mortar', MAN, AR.mortar), jeep: row('Light utility vehicle', ARMY, AR.jeep), fuelLorry: row('Fuel truck', ARMY * 0.86, AR.fuelLorry), dozer: row('Engineer dozer', ARMY, AR.dozer), bridgeLayer: row('Bridge layer', ARMY, AR.bridgeLayer), command: row('Command post', ARMY * 0.9, AR.command), radarLorry: row('Radar vehicle', ARMY * 0.9, AR.radarLorry), ewLorry: row('Electronic warfare vehicle', ARMY * 0.9, AR.ewLorry),
  ballistic: row('Ballistic missile launcher', ARMY * 0.8, AR.ballistic), ballisticBare: row('Ballistic missile launcher', ARMY * 0.8, (t) => AR.ballistic(t, false)), cruise: row('Missile launcher', ARMY * 0.9, AR.cruise), coastal: row('Coastal anti-ship battery', ARMY * 0.9, AR.coastal), longAir: row('Long-range air defence', ARMY * 0.84, AR.longAir), flak: row('Anti-aircraft gun', ARMY, AR.flak), laser: row('Laser air defence', ARMY * 0.9, AR.laser),
  militia: row('Militia', MAN, U.soldier(0, { w: '#8a6f52', d: '#4f5560', vest: '#6f5a44', head: '#5a4a3c' })), militia2: row('Militia', MAN, U.soldier(1, { w: '#6d7565', d: '#6a5742', vest: '#4a463c', head: '#8b7a5e' })), riot: row('Riot police', MAN, U.soldier(3, { w: '#39434e', d: '#2c333b', vest: '#23282e', head: '#e4ded0', gun: false })), special: row('Special forces', MAN, U.soldier(4, { w: '#4b4f45', d: '#3b3e36', vest: '#2b2d28', head: '#33362f' })), canopy: row('Parachute', MAN, AR.canopy), powered: row('Powered armour', MAN, AR.powered),
  // -- the air --
  swept: row('Swept-wing fighter', 0.3, AI.swept), multirole: row('Multirole fighter', 0.3, AI.multirole), stealth: row('Stealth fighter', 0.3, AI.stealth), sixth: row('Sixth-generation fighter', 0.3, AI.sixth), wingman: row('Loyal wingman', 0.32, AI.wingman), attacker: row('Ground attack jet', 0.3, AI.attacker), propBomber: row('Propeller heavy bomber', 0.23, AI.propBomber), jetBomber: row('Jet strategic bomber', 0.22, AI.jetBomber), swingBomber: row('Swing-wing bomber', 0.23, AI.swingBomber), flyingWing: row('Stealth flying wing', 0.25, AI.flyingWing), newWing: row('Future stealth bomber', 0.27, AI.newWing),
  earlyWarning: row('Airborne early warning', 0.24, AI.earlyWarning), refueller: row('Refuelling tanker', 0.24, AI.refueller), tactical: row('Tactical transport', 0.25, AI.tactical), airlifter: row('Strategic airlifter', 0.2, AI.airlifter), utility: row('Utility helicopter', 0.28, AI.utility), tandem: row('Heavy tandem helicopter', 0.28, AI.tandem), tiltrotor: row('Tiltrotor', 0.28, AI.tiltrotor), quad: row('Quadcopter drone', 0.8, AI.quad), watcher: row('Armed surveillance drone', 0.36, AI.watcher), oneWay: row('One-way attack drone', 0.62, AI.oneWay), spySat: row('Reconnaissance satellite', 0.5, AI.spySat), comSat: row('Communications satellite', 0.42, AI.comSat), hunterSat: row('Anti-satellite platform', 0.55, AI.hunterSat),
  // -- the fleet --
  carrier: row('Fleet carrier', 0.215, NA.carrier), superCarrier: row('Supercarrier', 0.205, NA.superCarrier), lightCarrier: row('Light carrier', 0.22, NA.lightCarrier), heliCarrier: row('Helicopter carrier', 0.225, NA.heliCarrier), gunDestroyer: row('Gun destroyer', 0.24, NA.gunDestroyer), missileDestroyer: row('Missile destroyer', 0.24, NA.missileDestroyer), corvette: row('Corvette', 0.25, NA.corvette), frigate: row('Frigate', 0.245, NA.frigate), droneShip: row('Drone warship', 0.27, NA.droneShip), attackSub: row('Attack submarine', 0.27, NA.attackSub), missileSub: row('Ballistic missile submarine', 0.24, NA.missileSub), robotSub: row('Unmanned submarine', 0.34, NA.robotSub), assault: row('Amphibious assault ship', 0.23, NA.assault), landing: row('Landing craft', 0.3, NA.landing), oiler: row('Fleet oiler', 0.24, NA.oiler),
  freighter: row('Container ship', 0.24, NA.freighter), missile: row('Missile', 0.2, (t) => join(IN.rocket(t, 0, 0, 0, 0.5, 8))), missileBig: row('Ballistic missile', 0.21, (t) => join(IN.rocket(t, 0, 0, 0, 0.72, 14.6))),
  // -- fuel and power --
  gasWorks: row('Gas works', BIG, EN.gasWorks), seaRig: row('Offshore rig', 0.27, EN.seaRig), windmill: row('Wind turbine', 0.27, EN.turbine(false)), seaWindmill: row('Offshore wind turbine', 0.27, EN.turbine(true)), nuclear: row('Nuclear power station', 0.25, EN.nuclear), panels: row('Solar panels', 0.22, EN.panels), inverter: row('Inverter', 0.22, EN.inverter), dam: row('Dam', 0.27, EN.dam), refinery: row('Refinery', BIG, EN.refinery), hydrogen: row('Hydrogen plant', BIG, EN.hydrogen), fusion: row('Fusion power station', BIG, EN.fusion), capture: row('Carbon capture', BIG, EN.capture), coalYard: row('Coal yard', BIG, EN.coalYard),
  // -- works that make things --
  steelworks: row('Steelworks', 0.24, IN.steelworks), smelter: row('Smelter', BIG, IN.smelter), electronics: row('Electronics plant', BIG, IN.electronics), chemical: row('Chemical works', BIG, IN.chemical), missilePlant: row('Missile plant', 0.24, IN.missilePlant), aircraftPlant: row('Aircraft plant', 0.24, IN.aircraftPlant), shipyard: row('Shipyard', 0.27, IN.shipyard), vehiclePlant: row('Vehicle plant', 0.25, IN.vehiclePlant), ammunition: row('Ammunition factory', 0.24, IN.ammunition), dataCentre: row('Data centre', 0.27, IN.dataCentre), verticalFarm: row('Vertical farm', BIG, IN.verticalFarm),
  // -- mines and farms --
  wheelDigger: row('Bucket-wheel digger', 0.2, IN.wheelDigger), dumper: row('Dump truck', 0.2, IN.dumper), dredger: row('Dredger', 0.26, IN.dredger), uraniumMill: row('Uranium mill', 0.2, IN.uraniumMill), sawmill: row('Sawmill', 0.23, IN.sawmill), stump: row('Stump', 0.6, IN.stump), pine: row('Pine', 0.38, IN.pine), ranch: row('Ranch', 0.23, IN.ranch), cow: row('Cow', 0.42, IN.beast('cow')), sheep: row('Sheep', 0.48, IN.beast('sheep')), fishHarbour: row('Fishing harbour', 0.25, IN.fishHarbour), boatBlue: row('Fishing boat', 0.26, IN.boat('#4f7a8a')), boatRed: row('Fishing boat', 0.26, IN.boat('#a8573a')), netCage: row('Fish cage', 0.24, IN.netCage),
  teaHouse: row('Tea house', 0.19, IN.estate('#4a3a2a', '#5f7d57')), coffeeHouse: row('Coffee house', 0.19, IN.estate('#8a4a34', '#a56c55')), cocoaHouse: row('Cocoa house', 0.19, IN.estate('#5f3a24', '#8b6a45')), rubberHouse: row('Rubber house', 0.19, IN.estate('#efe8d8', '#6d6f70')),
  teaRow: row('Tea', 0.36, IN.teaRow), coffeeBush: row('Coffee', 0.4, IN.bush('#48683a', '#b03a2a')), cottonBush: row('Cotton', 0.4, IN.bush('#6f7f48', '#f4efe2', 0.55)), cocoaTree: row('Cocoa', 0.3, IN.treeCrop('#566b34', '#b5652c', C.trunk)), rubberTree: row('Rubber', 0.3, IN.treeCrop('#4f7046', null, '#b3a58c', true)), maize: row('Maize', 0.42, IN.stalks('#7d9440', '#d6b45a', 2.4)), cane: row('Sugar cane', 0.42, IN.stalks('#9bb356', '#cfc08a', 3.0)),
  fishDark: row('Fish', 0.3, IN.fish), gull: row('Gull', 0.34, IN.gull), mast: row('Flag pole', 0.3, (t) => join(CI.pole(t, 0, 0, 0, 9))), watchTower: row('Watch tower', 0.24, (t) => join(PA.watch(t, 0, 0, 6.4, '#a39b88'))),
  fenceRun: row('Fence', 0.24, BA.fenceRun), shed: row('Site office', 0.23, CI.shed), crates: row('Crates', 0.23, CI.crates), lamps: row('Yard light', 0.23, (t) => join(PA.light(t, 0, 0, 9))), carRow: row('Parked cars', CIVIL, CI.carRow), planter: row('Planted square', 0.25, CI.planter), slab: row('Path', 0.25, CI.slab), wake: row('Wake', 0.24, NA.wake), tracks: row('Siding', 0.25, CI.tracks), revetment: row('Earth wall', 0.25, BA.revetment),
  // -- the cities, by region and wealth --
  ...cityRows(row), ...landmarkRows(row), temple: row('Temple', 0.24, temple),
  // -- the state and the town --
  parliament: row('Parliament', 0.24, CI.parliament), palace: row('Presidential palace', 0.24, CI.palace), police: row('Police station', 0.27, CI.police), prison: row('Prison', 0.23, CI.prison), bank: row('Central bank', 0.27, CI.bank), cyber: row('Cyber command', 0.25, CI.cyber), cottage0: row('Cottage', 0.21, CI.cottage(0)), cottage1: row('Cottage', 0.21, CI.cottage(1)), cottage2: row('Cottage', 0.21, CI.cottage(2)), shack0: row('Shack', 0.23, CI.shack(0)), shack1: row('Shack', 0.23, CI.shack(1)), shack2: row('Shack', 0.23, CI.shack(2)), shack3: row('Shack', 0.23, CI.shack(3)),
  sky0: row('Skyscraper', 0.2, CI.skyscraper(0)), sky1: row('Skyscraper', 0.2, CI.skyscraper(1)), sky2: row('Skyscraper', 0.2, CI.skyscraper(2)), sky3: row('Skyscraper', 0.2, CI.skyscraper(3)), hospital: row('Hospital', 0.27, CI.hospital), university: row('University', 0.27, CI.university), tent: row('Tent', 0.22, CI.tent), waterTower: row('Water tower', 0.22, CI.waterTower), school: row('School', 0.27, CI.school), marketHall: row('Market hall', 0.24, CI.marketHall), stall0: row('Stall', 0.26, CI.stall(0)), stall1: row('Stall', 0.26, CI.stall(1)), stall2: row('Stall', 0.26, CI.stall(2)), stall3: row('Stall', 0.26, CI.stall(3)), stadium: row('Stadium', 0.27, CI.stadium),
  terminal: row('Airport', 0.22, CI.terminal), runway: row('Runway', 0.25, CI.runway(false)), runwayEnd: row('Runway end', 0.25, CI.runway(true)), arcology: row('Arcology', 0.27, CI.arcology), maglevRail: row('Maglev line', 0.27, CI.maglevRail), maglevTrain: row('Maglev train', 0.27, CI.maglevTrain), maglevStation: row('Maglev station', 0.27, CI.maglevStation), launchPad: row('Spaceport', 0.26, CI.launchPad), spaceRocket: row('Space rocket', 0.26, CI.spaceRocket), assembly: row('Assembly hall', 0.22, CI.assembly), dronePort: row('Drone port', 0.27, CI.dronePort), groundStation: row('Satellite ground station', 0.27, CI.groundStation),
  portal: row('Tunnel', 0.3, CI.portal), hill: row('Hill', 0.3, CI.hill), depot: row('Supply depot', 0.25, CI.depot), railHub: row('Rail hub', 0.25, CI.railHub), quayCrane: row('Harbour crane', 0.21, CI.quayCrane), quay: row('Quay', 0.27, CI.quay), boxStacks: row('Containers', 0.2, CI.stacksOfBoxes),
  // -- the town's own buildings and the new works (2026-12-30) --
  enrichment: row('Enrichment plant', 0.32, TW.enrichment), warheadPlant: row('Warhead plant', 0.32, TW.warheadPlant),
  fireStation: row('Fire and rescue station', 0.27, TW.fireStation), shelters: row('Civil shelters', 0.27, TW.shelters), courthouse: row('Courthouse', 0.27, TW.courthouse), waterworks: row('Waterworks', 0.26, TW.waterworks), metro: row('Metro', 0.27, TW.metro), housing: row('Housing blocks', 0.26, TW.housing), broadcast: row('Broadcast centre', 0.27, TW.broadcast), institute: row('Foreign institute', 0.27, TW.institute), garrison: row('City garrison', 0.22, TW.garrison), commandBunker: row('Command bunker', 0.27, TW.commandBunker), college: row('Technical college', 0.25, TW.college), exchange: row('Stock exchange', 0.25, TW.exchange), customs: row('Customs house', 0.23, TW.customs), medLab: row('Medicine laboratory', 0.27, TW.medLab), sportsPark: row('Sports park', 0.23, TW.sportsPark), intelOffice: row('Intelligence office', 0.25, TW.intelOffice), recruiting: row('Recruiting office', 0.27, TW.recruiting), designOffice: row('Arms design bureau', 0.24, TW.designOffice), memorial: row('Memorial', 0.3, TW.memorial), reserves: row('Grain and fuel reserves', 0.23, TW.reserves), logistics: row('Logistics hub', 0.22, TW.logistics), trainingGround: row('Training ground', 0.24, TW.trainingGround), academy: row('Military academy', 0.27, TW.academy), fertiliser: row('Fertiliser plant', 0.25, TW.fertiliser), robotFactory: row('Robot factory', 0.25, TW.robotFactory), laserSite: row('Laser defence site', 0.27, TW.laserSite), batteries: row('Battery store', 0.24, TW.batteries), desalination: row('Desalination plant', 0.25, TW.desalination), campus: row('Research campus', 0.24, TW.campus),
  // -- bases and defences --
  pillbox: row('Bunker', 0.24, BA.pillbox), vault: row('Command bunker', 0.24, BA.vault), trench: row('Trench', 0.24, BA.trench), teeth: row('Tank traps', 0.24, BA.teeth), bastion: row('Bastion', 0.24, BA.bastion), keep: row('Keep', 0.24, BA.keep),
  shelter: row('Aircraft shelter', 0.26, BA.shelter), controlTower: row('Control tower', 0.24, BA.controlTower), hangar: row('Hangar', 0.23, BA.hangar), windsock: row('Windsock', 0.3, BA.windsock), barracks: row('Barracks', 0.23, BA.barracks), headquarters: row('Headquarters', 0.24, BA.headquarters), garage: row('Vehicle hall', 0.22, BA.garage), gatehouse: row('Gate', 0.24, BA.gatehouse), course: row('Training ground', 0.24, BA.course), rampart: row('Rampart', 0.26, BA.rampart), bunker: row('Bunker', 0.27, BA.bunker), silo: row('Missile silo', 0.28, BA.silo), siloLid: row('Lid of a silo', 0.28, BA.siloLid), launcher: row('Air defence launcher', 0.28, BA.launcher), radarStation: row('Radar station', 0.27, BA.radarStation), shieldSmall: row('Shield site', 0.27, BA.shieldGen(false)), shieldBig: row('Large shield site', 0.27, BA.shieldGen(true)), subPen: row('Submarine pens', 0.25, BA.subPen), pier: row('Pier', 0.24, BA.pier), lighthouse: row('Lighthouse', 0.25, BA.lighthouse), fuelFarm: row('Fuel store', 0.24, BA.fuelFarm),
} as const;
/** For each ore: its house at the mine, a heap to lie about and what the lorry carries. */
export const ORES = ['coal', 'uranium', 'iron', 'bauxite', 'nickel', 'zinc', 'tin', 'phosphate', 'gold', 'gems', 'rare_earths', 'cobalt', 'lithium', 'titanium'] as const;
export type Ore = (typeof ORES)[number];
type OreRow = `${Ore}Works` | `${Ore}Rock` | `${Ore}Load`;
const ORE_ROWS = Object.fromEntries(ORES.flatMap((o) => { const c = RESOURCES[o].c[0]; return [[`${o}Works`, row('Mine', 0.21, IN.crusher(c))], [`${o}Rock`, row('Ore', 0.3, W.rock(c))], [`${o}Load`, row('Ore', 0.12, IN.load(c))]]; })) as Record<OreRow, Row>;
export type PieceId = keyof typeof TABLE | OreRow;
const SIZES = sizes as unknown as Record<string, [number, number] | undefined>;
const THIRD = new Set(['Tree', 'Bush', 'Acacia']);
export class Piece {
  readonly name: string; readonly scale: number; private made: THREE.BufferGeometry[] = [];
  constructor(private row: Row, private id: string) { this.name = row.name; this.scale = row.scale; }
  /** The model at one level of detail (0 near, 1 far), made the first time it is asked for. */
  geometry(lod: number) { let g = this.made[lod]; if (!g) { g = this.made[lod] = this.row.model(tools(lod)); g.computeBoundingBox(); g.computeBoundingSphere(); } return g; }
  /** How many levels of detail it has: what stands about in thousands has a third, for the widest views. */
  get lods() { return THIRD.has(this.name) ? 3 : 2; }
  height() { return this.geometry(0).boundingBox!.max.y; }
  /** From its foot to its farthest point, and half the width it needs on the ground: stored with the game (scripts/art/bake-sizes.mjs), so nothing has to be made only to be measured. */
  reach() { return SIZES[this.id]?.[0] ?? this.measure()[0]; }
  foot() { return SIZES[this.id]?.[1] ?? this.measure()[1]; }
  measure(): [number, number] { const s = this.geometry(0).boundingSphere!, b = this.geometry(1).boundingBox!, n = (v: number) => Math.round(v * 1e4) / 1e4; return [n(s.radius + s.center.length()), n(Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) * this.scale)]; }
  /** Is this level of detail made already? */
  has(lod: number) { return !!this.made[lod]; }
}
export const measured = (): Record<string, [number, number]> => Object.fromEntries(Object.entries(PIECES).map(([k, p]) => [k, p.measure()]));
export const PIECES = Object.fromEntries(Object.entries({ ...TABLE, ...ORE_ROWS } as Record<string, Row>).map(([k, r]) => [k, new Piece(r, k)])) as Record<PieceId, Piece>;
