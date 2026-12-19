/** Build mode: an icon-only strip on the bottom bar. Hover = name, cost, yearly gain, days. Then click a lit zone. */
import { turnWord } from '@/store/turns';
import { useEffect } from 'react';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useBuildTool, BUILD_TABS, toolsFor, pickTool, placeAt, zoneReasons, toggleBuildMode } from '@/store/buildTool';
import { useZoneOutline } from '@/features/units3d/WorksLayer';
import { art } from '@/features/district/BuildingsSection';
import { mapControl } from '@/map/mapControl';
import { money } from '@/lib/format';
import { z } from '@/config/tokens';

export function BuildBar() {
  const { on, tab, code, msg } = useBuildTool();
  const pid = useUIStore((s) => s.selectedProvinceId);
  // light the zones of the picked province while a tool is in hand
  useEffect(() => {
    if (!on || pid === null || !code) { if (on) useZoneOutline.setState({ pid: pid, reasons: undefined, pick: undefined }); return; }
    useZoneOutline.setState({ pid, reasons: zoneReasons(code, pid), pick: (zone) => { placeAt(pid, zone); useZoneOutline.setState({ reasons: useBuildTool.getState().code ? zoneReasons(useBuildTool.getState().code!, pid) : undefined }); } });
    const c = useWorldStore.getState().provinces.get(pid)?.centroid;
    if (c && mapControl.altitude() > 0.07) mapControl.focus(c[0], c[1], 'close');
  }, [on, pid, code]);
  useEffect(() => {
    if (!on) { useZoneOutline.setState({ pid: null, reasons: undefined, pick: undefined }); return; }
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape') { e.stopImmediatePropagation(); if (useBuildTool.getState().code) pickTool(null); else toggleBuildMode(false); } };
    const ctx = (e: MouseEvent) => { if (useBuildTool.getState().code) { e.preventDefault(); pickTool(null); } };
    window.addEventListener('keydown', key, true); window.addEventListener('contextmenu', ctx);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('contextmenu', ctx); };
  }, [on]);
  if (!on) return null;
  const tools = pid === null ? [] : toolsFor(pid, tab);
  return (
    <div data-hud data-testid="build-bar" className="pointer-events-auto absolute bottom-3 left-1/2 flex text-th-ink -translate-x-1/2 items-stretch gap-1 border-th border-th-ink bg-th-panel p-1 shadow-th-card" style={{ zIndex: z.hud }}>
      <div className="flex flex-col gap-0.5">
        {BUILD_TABS.map((t) => <button key={t} aria-selected={tab === t} onClick={() => useBuildTool.setState({ tab: t, code: null })} className={`px-2 text-th-label font-semibold ${tab === t ? 'bg-th-action text-th-onAction' : 'bg-th-header'}`}>{t}</button>)}
      </div>
      {pid === null ? <span className="self-center px-2 text-th-row">Pick a province</span> : (
        <div className="hud-scroll flex max-w-[34rem] gap-1 overflow-x-auto">
          {tools.map((o) => (
            <button key={o.code} disabled={!o.ok} aria-label={o.name} title={`${o.name} · ${money(o.cost)} · ${turnWord(o.days)}${o.perYear > 0 ? ` · +${money(o.perYear)}/yr` : ''}${o.ok ? '' : ` · ${o.reason}`}`}
              onClick={() => pickTool(code === o.code ? null : o.code)} className={`grid h-14 w-14 shrink-0 place-items-center border-th border-th-ink ${code === o.code ? 'bg-th-action' : 'bg-th-header'} disabled:opacity-40`}>
              {art(o.code, pid) ?? <span className="text-th-micro">{o.name}</span>}
            </button>
          ))}
          {tools.length === 0 && <span className="self-center px-2 text-th-row">None here</span>}
        </div>
      )}
      {msg && <span role="alert" className="self-center px-2 text-th-label text-th-war">{msg}</span>}
      <button aria-label="Close build mode" title="Close (B)" className="px-2" onClick={() => toggleBuildMode(false)}>✕</button>
    </div>
  );
}
