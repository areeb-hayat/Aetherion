/** Everything that makes a department look like itself lives here, once.
 *  A new department is a new row; no renderer changes. */
import type { DepartmentId, ExpressionId, PoseId } from './types';

export type Outfit = 'uniform' | 'police' | 'suit' | 'trench' | 'waistcoat' | 'civilian' | 'sash';
export type Motif = 'maps' | 'globe' | 'files' | 'ledger' | 'press' | 'columns' | 'barriers' | 'banners' | 'shadows';

export interface Department {
  id: DepartmentId;
  name: string;
  outfit: Outfit;
  headgear: 'peaked' | 'police' | 'hat' | null;
  coat: string;
  coatShade: string;
  coatLight: string;
  shirt: string;
  accent: string;
  metal: string;
  motif: Motif;
  /** backdrop board and the two big cut shapes, day then night */
  board: [string, string];
  sheetA: [string, string];
  sheetB: [string, string];
  pose: PoseId;
  expression: ExpressionId;
}

const dep = (d: Department) => d;

export const DEPARTMENTS: Record<DepartmentId, Department> = {
  military: dep({
    id: 'military', name: 'Defence Staff', outfit: 'uniform', headgear: 'peaked',
    coat: '#62683f', coatShade: '#474d2d', coatLight: '#767c4f', shirt: '#c3b183', accent: '#9a3f34', metal: '#d8ac48', motif: 'maps',
    board: ['#8b8e63', '#22251a'], sheetA: ['#a3a276', '#32351f'], sheetB: ['#d3c292', '#4a452c'],
    pose: 'map', expression: 'neutral',
  }),
  diplomacy: dep({
    id: 'diplomacy', name: 'Foreign Ministry', outfit: 'suit', headgear: null,
    coat: '#273556', coatShade: '#1a243d', coatLight: '#35466c', shirt: '#efe6d2', accent: '#7c2638', metal: '#d8ac48', motif: 'globe',
    board: ['#3f5176', '#10172a'], sheetA: ['#566a90', '#19223b'], sheetB: ['#e4d9bd', '#2e3652'],
    pose: 'report', expression: 'neutral',
  }),
  intelligence: dep({
    id: 'intelligence', name: 'Intelligence Service', outfit: 'trench', headgear: 'hat',
    coat: '#383d40', coatShade: '#24282b', coatLight: '#4a5054', shirt: '#9fb0ae', accent: '#87333c', metal: '#8d9499', motif: 'files',
    board: ['#2f5354', '#0b1718'], sheetA: ['#3f6767', '#132526'], sheetB: ['#86978f', '#1f3332'],
    pose: 'folder', expression: 'suspicious',
  }),
  finance: dep({
    id: 'finance', name: 'Treasury', outfit: 'waistcoat', headgear: null,
    coat: '#2f5340', coatShade: '#1f3a2c', coatLight: '#3f6b52', shirt: '#efe6d2', accent: '#c4913a', metal: '#dcb457', motif: 'ledger',
    board: ['#4b7259', '#112017'], sheetA: ['#63896c', '#1c3224'], sheetB: ['#e2d3a8', '#3a3a22'],
    pose: 'report', expression: 'neutral',
  }),
  public: dep({
    id: 'public', name: 'Public Voice', outfit: 'civilian', headgear: null,
    coat: '#c5763a', coatShade: '#9d5a28', coatLight: '#d98c4e', shirt: '#efe6d2', accent: '#a4432f', metal: '#d8c7a0', motif: 'press',
    board: ['#c98a52', '#2a170c'], sheetA: ['#d9a46c', '#3f2414'], sheetB: ['#f0e6d0', '#4a3a2a'],
    pose: 'raising', expression: 'urgent',
  }),
  headOfState: dep({
    id: 'headOfState', name: 'Office of the Head of State', outfit: 'sash', headgear: null,
    coat: '#2d2a31', coatShade: '#1c1a20', coatLight: '#403c46', shirt: '#f2ecdd', accent: '#a1352f', metal: '#e0b64e', motif: 'columns',
    board: ['#8e5a50', '#22100d'], sheetA: ['#a87063', '#351a15'], sheetB: ['#e7dabb', '#4a3a2e'],
    pose: 'confident', expression: 'confident',
  }),
  interior: dep({
    id: 'interior', name: 'Interior Ministry', outfit: 'police', headgear: 'police',
    coat: '#2b3a4a', coatShade: '#1b2632', coatLight: '#3a4d60', shirt: '#b9cad8', accent: '#c79a2e', metal: '#cfd6da', motif: 'barriers',
    board: ['#5b6f84', '#121a24'], sheetA: ['#71869c', '#1c2836'], sheetB: ['#d8d6c8', '#33404e'],
    pose: 'gesturing', expression: 'neutral',
  }),
  opposition: dep({
    id: 'opposition', name: 'The Opposition', outfit: 'suit', headgear: null,
    coat: '#6d3b5c', coatShade: '#4d2741', coatLight: '#854a70', shirt: '#efe6d2', accent: '#d8a13a', metal: '#d8c7a0', motif: 'banners',
    board: ['#8a5a7a', '#211019'], sheetA: ['#a37192', '#341b2a'], sheetB: ['#eadfc4', '#46303e'],
    pose: 'raising', expression: 'angry',
  }),
  foreignAgent: dep({
    id: 'foreignAgent', name: 'Foreign Contact', outfit: 'trench', headgear: 'hat',
    coat: '#6f5f47', coatShade: '#514432', coatLight: '#877459', shirt: '#d8cdb2', accent: '#4d2b2b', metal: '#a89a7a', motif: 'shadows',
    board: ['#59505a', '#110f14'], sheetA: ['#6e6470', '#1d1a22'], sheetB: ['#b6a989', '#2e2a2c'],
    pose: 'gesturing', expression: 'smug',
  }),
};

export const departmentOf = (id: DepartmentId): Department => DEPARTMENTS[id] ?? DEPARTMENTS.military;
