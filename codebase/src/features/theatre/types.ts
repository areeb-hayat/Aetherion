/** Paper Theatre — the data a message and its speaker are made of. */
import type { ReportSection } from '@/types';
import type { CultureId } from './faces/cultures';

export type DepartmentId =
  | 'military' | 'diplomacy' | 'intelligence' | 'finance' | 'public'
  | 'headOfState' | 'interior' | 'opposition' | 'foreignAgent';

export type ExpressionId =
  | 'neutral' | 'happy' | 'confident' | 'worried' | 'angry'
  | 'shocked' | 'suspicious' | 'sad' | 'urgent' | 'smug';

export type PoseId =
  | 'confident' | 'map' | 'report' | 'pointing' | 'gesturing'
  | 'leaning' | 'folder' | 'raising';

export type VariantId =
  | 'briefing' | 'alert' | 'major' | 'decision' | 'routine' | 'diplomatic' | 'dialogue';

export type Sex = 'f' | 'm';
export type { CultureId };

/** Mirrors the fields planned on pin P-021 (claude-darth). */
export interface Personality {
  id: string;
  name: string;
  nation: string;
  /** Plain words: "Chief of the General Staff". */
  role: string;
  department: DepartmentId;
  age: number;
  sex: Sex;
  /** Names, dress and appearance ranges. */
  cultureId?: CultureId;
  /** 0..1 within the culture's skin range, and a hair colour family, when the sim sets them. */
  tone?: number;
  hairTone?: string;
  /** Drives the generated face; the same seed always draws the same person. */
  lookSeed: number;
  /** 1 (junior) .. 4 (highest): medals, stars, braid. */
  rank: 1 | 2 | 3 | 4;
  stats?: Partial<Record<'competence' | 'loyalty' | 'ambition' | 'charisma' | 'health', number>>;
  skills?: string[];
  /** 0..1 */
  popularity?: number;
}

export interface MessageAction {
  id: string;
  label: string;
  kind?: 'primary' | 'secondary' | 'danger';
  /** Runs, then the stage closes. */
  run?: () => void;
  /** Plain-words note under the buttons when this one is hovered/focused. */
  hint?: string;
}

export interface Fact {
  label: string;
  value: string;
  tone?: 'good' | 'war' | 'info' | 'neutral';
}

export interface PaperMessage {
  id: string;
  variant: VariantId;
  speaker: Personality;
  expression?: ExpressionId;
  pose?: PoseId;
  /** "Restricted", "For your eyes" — top stamp. */
  classification?: string;
  headline: string;
  body: string[];
  facts?: Fact[];
  /** A long report: titled parts of a few lines each. */
  sections?: ReportSection[];
  /** Titles of enclosed papers, drawn as cards. */
  documents?: string[];
  /** Said as a small line by the stamp: "Answer within 12 days". */
  urgency?: string;
  date?: string;
  actions: MessageAction[];
  /** One row for each answer, with what it does beside it. */
  stacked?: boolean;
}
