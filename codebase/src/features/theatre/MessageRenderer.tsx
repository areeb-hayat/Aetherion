/** The message stage: figure on the left, message paper on the right, composed
 *  in design pixels and scaled to the window. */
import { useEffect, useId, useRef, useState } from 'react';
import type { ThemeName } from '@/config/tokens';
import { useSettingsStore } from '@/store/settingsStore';
import { cue } from './AnimationController';
import { CharacterRenderer } from './CharacterRenderer';
import { departmentOf } from './DepartmentRegistry';
import { MessageActions } from './MessageActions';
import { VARIANTS } from './MessageThemeResolver';
import { cutPath, DEFAULT_PAPER, MATERIALS, PaperDefs, Piece, type MaterialId, type PaperLook } from './PaperMaterialSystem';
import { Foreground, PaperScene } from './PaperScene';
import { usePaperStore } from './paperStore';
import type { PaperMessage } from './types';
import './theatre.css';

export interface StageOptions {
  theme?: ThemeName;
  material?: MaterialId;
  paper?: PaperLook;
  figureScale?: number;
  figureX?: number;
  speed?: number;
  tint?: { board?: string; sheet?: string };
}

export function fitScale(w: number, h: number) {
  return Math.min((window.innerWidth * 0.94) / w, (window.innerHeight * 0.9) / h, 1.6);
}

function useFit(w: number, h: number) {
  const [s, set] = useState(() => fitScale(w, h));
  useEffect(() => {
    const on = () => set(fitScale(w, h));
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [w, h]);
  return s;
}

export function MessageStage({
  message, onClose, options = {}, scale,
}: { message: PaperMessage; onClose: () => void; options?: StageOptions; scale?: number }) {
  const id = useId().replace(/:/g, '');
  const appTheme = useSettingsStore((s) => s.theme);
  const theme = options.theme ?? appTheme;
  const staging = VARIANTS[message.variant];
  const material = MATERIALS[options.material ?? staging.material][theme];
  const paper = options.paper ?? DEFAULT_PAPER;
  const dept = departmentOf(message.speaker.department);
  const fit = useFit(staging.w, staging.h);
  const s = scale ?? fit;
  const [line, setLine] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setLine(0);
    // where there is a real choice, a stray Enter must not make it: start on close
    const target = message.actions.length > 1 ? '[data-close]' : '[data-autofocus]';
    root.current?.querySelector<HTMLButtonElement>(target)?.focus({ preventScroll: true });
  }, [message.id]);

  const { w, h, figure } = staging;
  const urgent = message.variant === 'alert';
  const talking = message.variant === 'dialogue';
  const small = message.variant === 'routine';
  const px = figure - 36, py = 30, pw = w - px - 30, ph = h - 60;
  const more = talking && line < message.body.length - 1;
  const figureH = h * 0.92 * (options.figureScale ?? 1);
  const tone = { good: theme === 'night' ? '#4cc2a8' : '#2f756d', war: theme === 'night' ? '#ef6b52' : '#a84630', info: theme === 'night' ? '#6ea8e0' : '#3b6690', neutral: material.ink };

  return (
    <div style={{ width: w * s, height: h * s }}>
      <div
        ref={root}
        key={message.id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className="pt-root relative select-text"
        style={{ width: w, height: h, transform: `scale(${s})`, transformOrigin: '0 0', ['--pt-speed' as string]: options.speed ?? 1 }}
      >
        <PaperScene dept={dept} staging={staging} theme={theme} paper={paper} urgent={urgent} tint={options.tint} />

        {/* message paper */}
        <div className="absolute" style={{ left: px, top: py, width: pw, height: ph, transformOrigin: 'left center', ...cue('paper', 'unfold') }}>
          <svg width={pw} height={ph} className="absolute inset-0 overflow-visible">
            <PaperDefs id={id} />
            {message.variant === 'diplomatic' && <Piece id={id} look={paper} d={cutPath([[14, -8], [pw + 8, 4], [pw - 2, ph + 10], [6, ph]], 33, 1)} fill={dept.coat} lift={0.6} />}
            {message.variant === 'major' && <Piece id={id} look={paper} d={cutPath([[-10, 10], [pw + 10, -10], [pw + 4, ph + 8], [4, ph + 14]], 34, 2)} fill={dept.accent} lift={0.9} />}
            <Piece id={id} look={paper} d={cutPath([[0, 6], [pw, 0], [pw - 4, ph], [8, ph - 4]], 9, urgent ? 3.5 : 2, 22)} fill={material.fill} edge={material.edge} lift={1.3} />
            {/* masthead rule in the department colour */}
            <path d={cutPath([[54, 18], [pw - 18, 15], [pw - 19, 23], [54, 25]], 12, 0.8)} fill={urgent ? '#b8432f' : dept.coat} />
          </svg>

          <div className="relative flex h-full flex-col pb-5 pr-7" style={{ color: material.ink, paddingLeft: small ? 66 : 82, paddingTop: 36, ...cue('text', 'fade') }}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[15px] font-bold leading-tight">{message.speaker.name}</div>
                <div className="text-[12px] leading-tight" style={{ color: material.muted }}>{message.speaker.role} · {dept.name}</div>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                {message.date && <span className="font-mono text-[12px]" style={{ color: material.muted }}>{message.date}</span>}
                <button data-close onClick={onClose} aria-label="Close (Esc)" title="Close (Esc)" className="grid h-7 w-7 place-items-center border-th text-[13px] font-bold transition-transform duration-th hover:-translate-y-px" style={{ borderColor: material.ink }}>✕</button>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="border-th px-1.5 text-[11px] font-bold uppercase leading-[16px] tracking-[0.1em]" style={{ borderColor: urgent ? tone.war : material.ink, color: urgent ? tone.war : material.ink, transform: 'rotate(-1.5deg)' }}>
                {message.classification ?? staging.label}
              </span>
              {message.urgency && <span className="px-1.5 text-[11px] font-semibold leading-[20px] text-white" style={{ background: '#a84630' }}>{message.urgency}</span>}
            </div>

            <h2 id={`${id}-title`} className="mt-2.5 font-bold leading-[1.12] tracking-tight" style={{ fontSize: small ? 21 : message.variant === 'major' ? 36 : 28, textWrap: 'balance' }}>
              {message.headline}
            </h2>

            <div className="mt-2.5 min-h-0 flex-1 overflow-y-auto pr-1">
              {(talking ? message.body.slice(line, line + 1) : message.body).map((p, i) => (
                <p key={`${line}-${i}`} className={`mb-2 leading-snug ${talking ? 'text-[20px]' : 'text-[15px]'}`} style={talking ? { animation: 'pt-fade 260ms ease both' } : undefined}>
                  {talking ? `“${p}”` : p}
                </p>
              ))}

              {message.sections?.map((s) => (
                <section key={s.title} className="mb-3">
                  <h3 className="mb-1 border-b-2 pb-0.5 text-[12px] font-bold" style={{ borderColor: material.rule }}>{s.title}</h3>
                  {s.lines.map((l, i) => <p key={i} className="mb-0.5 text-[14px] leading-snug">{l}</p>)}
                </section>
              ))}

              {message.facts && (
                <dl className="mt-3 grid gap-x-5 gap-y-2" style={{ gridTemplateColumns: `repeat(${Math.min(3, message.facts.length)}, minmax(0, 1fr))` }}>
                  {message.facts.map((f) => (
                    <div key={f.label} className="border-t-2 pt-1" style={{ borderColor: material.rule }}>
                      <dt className="text-[11px] leading-tight" style={{ color: material.muted }}>{f.label}</dt>
                      <dd className="font-mono text-[18px] font-medium tabular-nums" style={{ color: tone[f.tone ?? 'neutral'] }}>{f.value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {message.documents && (
                <ul className="mt-4 flex flex-wrap gap-3">
                  {message.documents.map((d, i) => (
                    <li key={d} className="border-th py-1.5 pl-3 pr-4 text-[12px] font-semibold leading-tight" style={{ borderColor: material.ink, background: material.edge, boxShadow: `3px 3px 0 ${material.rule}`, transform: `rotate(${i % 2 ? 1 : -1}deg)` }}>
                      {d}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pt-2" style={cue('actions', 'up')}>
              {more ? (
                <MessageActions muted={material.muted} actions={[{ id: 'next', label: 'Continue' }]} onPick={() => setLine((l) => l + 1)} />
              ) : (
                <MessageActions muted={material.muted} stacked={message.variant === 'decision' || message.stacked} actions={message.actions} onPick={(a) => { const was = usePaperStore.getState().message?.id; a.run?.(); if (usePaperStore.getState().message?.id === was) onClose(); }} />
              )}
            </div>
          </div>
        </div>

        {/* the figure overlaps the paper's edge */}
        <div className="pointer-events-none absolute" style={{ left: figure / 2 - figureH / 2 - 8 + (options.figureX ?? 0), bottom: 16, width: figureH, height: figureH, ...cue('figure', 'left') }}>
          <div className="pt-idle h-full w-full">
            <CharacterRenderer
              person={message.speaker}
              expression={message.expression}
              pose={message.pose}
              className="h-full w-full overflow-visible"
              style={{ filter: `drop-shadow(${7 * paper.depth}px ${7 * paper.depth}px 0 rgba(0,0,0,${paper.shadow}))` }}
            />
          </div>
        </div>
        <Foreground dept={dept} staging={staging} theme={theme} paper={paper} />
      </div>
    </div>
  );
}
