/** Who made what is not ours: the same list as CREDITS.md, in short. */
import { NAME } from '@/config/meta';
import { CREDITS } from '@/config/sound';

export function Credits() {
  return (
    <div data-testid="credits" className="space-y-3">
      <p className="text-th-row">{NAME} stands on the work of others. Thank you.</p>
      {CREDITS.map((c) => (
        <div key={c.what} className="border-t border-th-hair pt-2">
          <p className="text-th-row font-semibold">{c.who}</p>
          <p className="text-th-row">{c.what}</p>
          <p className="break-words text-th-label text-th-muted">{c.licence}, {c.link}</p>
        </div>
      ))}
    </div>
  );
}
