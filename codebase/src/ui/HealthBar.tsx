import { HEALTH } from '@/config/health';
/** What is left of a town, a building or a base: a bar with a mark at the half, under which a building stands still. */
export const HealthBar = ({ value, label = 'Health', mark = true, className = '' }: { value: number; label?: string; mark?: boolean; className?: string }) => (
  <span data-health={Math.round(value * 100)} className={`flex items-center gap-2 text-th-label ${className}`}>
    <span className="text-th-muted">{label}</span>
    <span className="relative h-3 min-w-16 flex-1 border border-th-line bg-th-header"><i className={`absolute inset-y-0 left-0 ${value >= HEALTH.stops ? 'bg-th-good' : 'bg-th-war'}`} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />{mark && <i className="absolute inset-y-0 left-1/2 w-0.5 bg-th-ink" />}</span>
    <b className="w-9 text-right tabular-nums">{Math.round(value * 100)}%</b>
  </span>
);
