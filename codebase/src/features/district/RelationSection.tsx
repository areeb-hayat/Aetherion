/** Where we stand with the nation that holds this district (queue G2). */
import { useState } from 'react';
import { Button } from '@/ui/kit';
import { relationView } from '@/store/diplomacyViews';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';

export function RelationSection({ us, them }: { us: string; them: string }) {
  const [open, setOpen] = useState(false);
  useDiplomacyStore((s) => s.treaties);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const v = open ? relationView(us, them) : null;
  return (
    <div className="mt-3 border-t border-th-hair pt-2">
      <Button aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? 'Hide' : 'Where we stand'}</Button>
      {v && (
        <div className="mt-1 text-th-label">
          <p className="text-th-row"><b>{v.mood[0].toUpperCase() + v.mood.slice(1)}</b> ({Math.round(v.opinion)}){v.atWar ? ', at war' : v.severed ? ', ties severed' : ''}</p>
          {v.treaties.length > 0 && <p>Treaties: {v.treaties.join(', ')}</p>}
          {v.sanctions.length > 0 && <p>Sanctions: {v.sanctions.join(', ')}</p>}
          <p>Their fear of us {Math.round(v.fearOfUs * (v.fearOfUs <= 1 ? 100 : 1))}, ours of them {Math.round(v.fearOfThem * (v.fearOfThem <= 1 ? 100 : 1))}</p>
          {v.casusBelli.forUs && <p>Our grounds for war: {v.casusBelli.forUs}</p>}
          {v.warCosts.map((w) => <p key={w} className="text-th-muted">{w}</p>)}
          <p className="mt-1 font-bold">If we sent an ultimatum</p>
          {v.ultimatums.map((u) => <p key={u.demand}>{u.label[0].toUpperCase() + u.label.slice(1)}: {Math.round(u.comply * 100)}% chance they give in</p>)}
        </div>
      )}
    </div>
  );
}
