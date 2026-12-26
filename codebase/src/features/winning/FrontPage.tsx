/** The world's front page: one sheet, a photograph of the place taken on our own map, and the small print. After the week, once. */
import { useEffect, useMemo } from 'react';
import { gameDate } from '@/lib/format';
import { showPlace } from '@/store/askOrder';
import { useFrontPage } from '@/store/moveState';
import { useTurns } from '@/store/turns';
import { useWorldEvents } from '@/store/worldEvents';
import { useWorldStore } from '@/store/worldStore';
import { photoKey, photoOf, PRINT, takePhotos, usePhotos, type Photo } from '@/features/theatre/photos';
import { Flag } from '@/ui/Flag';
import { Painted } from '@/ui/icons/Painted';
import { Button, Modal } from '@/ui/kit';

export function FrontPage() {
  const s = useFrontPage(), busy = useTurns((x) => x.running), other = useWorldEvents((x) => x.card), page = s.pages.find((p) => p.id === s.open);
  const photo = useMemo<Photo | null>(() => { const p = page && photoOf(page.pid); return p ? { ...p, alt: 0.042 } : null; }, [page?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const url = usePhotos((x) => (photo ? x.got[photoKey(photo)] : undefined)), nations = useWorldStore((x) => x.nations), show = !!page && !busy && !other;
  useEffect(() => (show && photo ? takePhotos([photo]) : undefined), [show, photo]);
  if (!page || !show) return null;
  const close = () => useFrontPage.setState({ open: null });
  return (
    <Modal esc title="The world today" onClose={close} width="60rem">
      <div data-testid="front-page" className="space-y-4">
        <div className="flex items-center justify-between border-y-2 border-th-ink py-1 text-th-label font-semibold"><span>Front page</span><span>{gameDate(page.at)}</span></div>
        <h2 className="text-balance font-title text-th-display leading-none">{page.title}</h2>
        <div className="flex gap-6">
          <button data-plain data-noorder title="Show it on the map" onClick={() => { close(); if (page.pid !== undefined) showPlace(page.pid); }} className="relative block shrink-0 overflow-hidden border border-th-ink bg-th-header" style={{ width: '30rem', aspectRatio: `${PRINT.w}/${PRINT.h}` }}>
            {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full w-full place-items-center"><Painted name={page.icon} size={48} /></span>}
            {photo && <span className="absolute bottom-0 left-0 bg-th-panel px-2 py-1 text-th-label font-semibold">{photo.under ?? photo.name}</span>}
          </button>
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-th-row font-semibold leading-snug">{page.says}</p>
            <ul className="space-y-2">{page.nations.map((n) => nations.get(n)).map((n) => n && <li key={n.id} className="flex items-center gap-2 text-th-row"><Flag iso2={n.flag} className="h-5 w-8" />{n.name}</li>)}</ul>
            {page.also.length > 0 && <div className="border-t border-th-hair pt-3"><p className="text-th-label font-semibold text-th-muted">Also this month</p><ul className="mt-1 space-y-1">{page.also.map((x) => <li key={x} className="text-th-row">{x}</li>)}</ul></div>}
          </div>
        </div>
        <div className="flex justify-end"><Button data-noorder kind="primary" onClick={close}>Go on</Button></div>
      </div>
    </Modal>
  );
}
