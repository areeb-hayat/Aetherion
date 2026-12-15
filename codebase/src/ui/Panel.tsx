/** Legacy entry point. Every floating HUD panel still imports { Panel } from here;
 *  it now renders the Calm Brutal kit Panel, so the whole HUD themes at once.
 *  New code should import from '@/ui/kit' directly. */
import type { ReactNode } from 'react';
import { Panel as KitPanel } from '@/ui/kit';

interface PanelProps {
  title?: string;
  /** Kept for API compatibility; the kit uses one container style. */
  accent?: 'default' | 'gold' | 'crimson';
  children: ReactNode;
  className?: string;
  from?: 'left' | 'right' | 'top' | 'bottom';
  headerRight?: ReactNode;
}

export function Panel({ title, children, className = '', headerRight }: PanelProps) {
  return (
    <KitPanel title={title} headerRight={headerRight} className={className} bodyClassName="p-3">
      {children}
    </KitPanel>
  );
}
