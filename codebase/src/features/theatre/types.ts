/** Paper Theatre — the data a message and its speaker are made of. */
import type { ReportSection } from '@/types';
import type { CultureId } from './faces/cultures';
import type { Chip } from '@/store/dilemmaChips';
import type { Photo } from './photos';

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
  /** What stands at the head of their letter, where it is not the name of the department they are drawn as. */
  office?: string;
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
  /** Runs. What it says comes back on the same paper; with nothing to say the paper is put away. */
  run?: () => string | void;
  /** What it does, in plain words, read before it is chosen. */
  hint?: string;
  /** What it costs and brings, in short. */
  chips?: Chip[];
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
  /** A paper with figures and switches of its own under the words. */
  sheet?: 'below-zero';
  /** Titles of enclosed papers, drawn as cards. */
  documents?: string[];
  /** Said as a small line by the stamp: "Answer within 12 days". */
  urgency?: string;
  date?: string;
  actions: MessageAction[];
  /** The places it speaks of, pinned beside it as photographs. */
  photos?: Photo[];
  /** The country it is about: its flag stands on the paper and opens its page. */
  country?: string;
  /** Several reports in one: each line opens its own paper. */
  lines?: { id: string; text: string; under?: string; tone?: 'good' | 'war'; open: () => void }[];
  /** Back to the paper this one was opened from. */
  back?: () => void;
  /** What has to happen when it is put away without an answer (a report counts as read). */
  read?: () => void;
}
