/**
 * The table of pieces: code, name, size on the map, model. A new resource, building or unit is one row here; everything else (light, paper,
 * movement, building, damage, far view, drawing in one call) it gets for free.
 */
import type * as THREE from 'three';
import { tools, type Tools } from './kit';
import { C } from './look';
import * as U from './units';
import * as W from './works';

interface Row { name: string; /** Ground units to a metre of the model. Machines are larger than houses, as on any map table. */ scale: number; model: (t: Tools) => THREE.BufferGeometry }
const row = (name: string, scale: number, model: Row['model']): Row => ({ name, scale, model });
const ARMY = 0.26, CIVIL = 0.17, WORK = 0.27, TOWN = 0.2;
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
  tree: row('Tree', 0.33, W.tree(0)), palm: row('Palm', 0.33, W.tree(1)), bush: row('Bush', 0.33, W.tree(2)), acacia: row('Acacia', 0.36, W.tree(3)), wheat: row('Wheat', 0.36, W.wheat(C.wheat, 1)), wheatGreen: row('Young wheat', 0.36, W.wheat('#7f8848', 0.72)), cotton: row('Cotton', 0.34, W.cotton), coalRock: row('Coal', 0.3, W.rock(C.coal)), ironRock: row('Iron ore', 0.3, W.rock(C.iron)), stone: row('Stone', 0.25, W.rock('#a0907a')),
  base: row('Base', 0.3, W.base),
} as const;
export type PieceId = keyof typeof TABLE;
class Piece {
  readonly name: string; readonly scale: number; private made: THREE.BufferGeometry[] = [];
  constructor(private row: Row) { this.name = row.name; this.scale = row.scale; }
  /** The model at one level of detail (0 near, 1 far), made the first time it is asked for. */
  geometry(lod: number) { let g = this.made[lod]; if (!g) { g = this.made[lod] = this.row.model(tools(lod)); g.computeBoundingBox(); g.computeBoundingSphere(); } return g; }
  height() { return this.geometry(0).boundingBox!.max.y; }
  reach() { const s = this.geometry(0).boundingSphere!; return s.radius + s.center.length(); }
}
export const PIECES = Object.fromEntries(Object.entries(TABLE).map(([k, r]) => [k, new Piece(r)])) as Record<PieceId, Piece>;
