/** How each message variant is staged, and how game events become a message's
 *  department, mood and variant. */
import type { GameEvent } from '@/types';
import type { MaterialId } from './PaperMaterialSystem';
import type { DepartmentId, ExpressionId, PoseId, VariantId } from './types';

export interface Staging {
  label: string;
  /** design size of the stage; scaled uniformly to the window */
  w: number;
  h: number;
  material: MaterialId;
  /** backdrop richness: 0 bare, 1 standard, 2 elaborate */
  layers: 0 | 1 | 2;
  /** left column given to the figure */
  figure: number;
}

export const VARIANTS: Record<VariantId, Staging> = {
  briefing: { label: 'Briefing', w: 1120, h: 620, material: 'cream', layers: 1, figure: 440 },
  alert: { label: 'Urgent', w: 1120, h: 620, material: 'cream', layers: 1, figure: 440 },
  major: { label: 'Major event', w: 1200, h: 660, material: 'aged', layers: 2, figure: 480 },
  decision: { label: 'Decision', w: 1160, h: 640, material: 'card', layers: 1, figure: 440 },
  routine: { label: 'Report', w: 900, h: 470, material: 'khaki', layers: 0, figure: 340 },
  diplomatic: { label: 'Dispatch', w: 1120, h: 640, material: 'aged', layers: 1, figure: 440 },
  dialogue: { label: 'Audience', w: 1120, h: 620, material: 'cream', layers: 1, figure: 460 },
};

const BY_CATEGORY: Record<GameEvent['category'], DepartmentId> = {
  MILITARY: 'military',
  DIPLOMATIC: 'diplomacy',
  ECONOMIC: 'finance',
  SCIENCE: 'public',
  DOMESTIC: 'interior',
  INTELLIGENCE: 'intelligence',
  GLOBAL: 'headOfState',
};

export function toneOfEvent(e: Pick<GameEvent, 'category' | 'severity'>): { department: DepartmentId; variant: VariantId; expression: ExpressionId; pose?: PoseId; classification: string } {
  const department = BY_CATEGORY[e.category] ?? 'headOfState';
  switch (e.severity) {
    case 'CRITICAL': return { department, variant: 'alert', expression: 'urgent', pose: 'leaning', classification: 'Flash' };
    case 'HIGH': return { department, variant: 'alert', expression: 'worried', pose: 'pointing', classification: 'Priority' };
    case 'MEDIUM': return { department, variant: 'briefing', expression: 'neutral', classification: 'Restricted' };
    default: return { department, variant: 'routine', expression: 'confident', classification: 'Routine' };
  }
}
