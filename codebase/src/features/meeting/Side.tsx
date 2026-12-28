/** One of the two at the table: a framed photograph, who it is, and what stands under it. */
import type { ReactNode } from 'react';
import { useWorldStore } from '@/store/worldStore';
import { useSettingsStore } from '@/store/settingsStore';
import { Flag } from '@/ui/Flag';
import { CharacterRenderer } from '@/features/theatre/CharacterRenderer';
import { departmentOf } from '@/features/theatre/DepartmentRegistry';
import type { ExpressionId, Personality } from '@/features/theatre/types';

export function Side({ who, face, line, children, testid }: { who: Personality; face: ExpressionId; line: ReactNode; children: ReactNode; testid: string }) {
  const n = useWorldStore((s) => s.nations.get(who.nation)), night = useSettingsStore((s) => s.light === 'night');
  return (
    <aside className="paper meet-side" data-testid={testid}>
      <div className="snap meet-photo" style={{ background: departmentOf(who.department).sheetA[night ? 1 : 0] }}><CharacterRenderer person={who} expression={face} bust className="absolute -bottom-2 left-1/2 w-60 -translate-x-1/2" /></div>
      <header className="flex items-center gap-3 px-1 pt-3"><Flag iso2={n?.flag ?? null} className="h-5 shrink-0" /><div className="min-w-0 leading-tight"><b className="block truncate text-th-screen">{n?.name}</b><span className="block text-th-label text-th-muted">{who.name}, {who.role}</span></div></header>
      <div className="px-1 text-th-label">{line}</div>
      <div className="hud-scroll min-h-0 flex-1 overflow-y-auto px-1 pt-2">{children}</div>
    </aside>
  );
}
