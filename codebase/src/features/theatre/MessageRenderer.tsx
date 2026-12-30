/** A paper, read: the whole screen becomes the office of whoever brings it. They stand behind their desk; the letter hangs in the middle with the answers as its reply slip; the places it speaks of are
 *  pinned beside it as photographs taken on our own map. Laid out for 1920 by 1080 and sized to the window as one picture. */
import { Placed } from '@/ui/Place';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { motion as M } from '@/config/tokens';
import { showNation, showPlace } from '@/store/askOrder';
import { useSettingsStore } from '@/store/settingsStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';
import { BelowZero } from '@/features/money/Money';
import { Icon } from '@/ui/icons';
import { CharacterRenderer } from './CharacterRenderer';
import { departmentOf, type Department } from './DepartmentRegistry';
import { cutPath, PaperDefs, Piece, type Light, type PaperLook } from './PaperMaterialSystem';
import { Decor } from './PaperScene';
import { photoKey, PRINT, takePhotos, usePhotos, type Photo } from './photos';
import type { MessageAction, PaperMessage } from './types';
import './theatre.css';

const W = 1920, H = 1080;
/** How the cut paper of the room lies: the light comes from the upper left and is soft, as on the map. */
const LOOK: PaperLook = { depth: 0, shadow: 0, grain: 0.55 };

/** The window measured in the picture's own dots: never narrower or lower than the picture, wider or higher when the window is. */
function useFit(fixed?: number) {
  const read = () => fixed ?? Math.min(window.innerWidth / W, window.innerHeight / H), [k, set] = useState(read);
  useEffect(() => { const on = () => set(read()); on(); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, [fixed]); // eslint-disable-line react-hooks/exhaustive-deps
  return { k, w: fixed ? W : window.innerWidth / k, h: fixed ? H : window.innerHeight / k };
}
const enter = (delay: number, from: Record<string, number>, spring: object = M.spring.soft) => ({ initial: { opacity: 0, ...from }, animate: { opacity: 1, x: 0, y: 0, rotate: from.rest ?? 0, scale: 1 }, transition: { ...spring, delay, opacity: { duration: 0.16, delay } } });

/** The room: its wall, two sheets of coloured paper and what hangs there. */
function Room({ dept, light, w, h }: { dept: Department; light: Light; w: number; h: number }) {
  const id = useId().replace(/:/g, ''), k = light === 'night' ? 1 : 0;
  return (
    <>
      <div className="room-wall" style={{ backgroundColor: dept.board[k] }} />
      <motion.svg className="room-cut" width={w} height={h} viewBox={`0 0 ${w} ${h}`} {...enter(0.04, { y: 40 })}>
        <PaperDefs id={id} />
        <g className="room-lift"><Piece id={id} look={LOOK} d={cutPath([[-30, 210], [420, 26], [760, 150], [1130, 330], [1480, 250], [w + 30, 420], [w + 30, h + 20], [-30, h + 20]], 2, 3)} fill={dept.sheetA[k]} edge="rgba(255,244,214,.22)" /></g>
        <g className="room-lift"><Piece id={id} look={LOOK} d={cutPath([[-30, h * 0.72], [230, h * 0.6], [520, h * 0.7], [900, h * 0.8], [1320, h * 0.74], [w + 30, h * 0.86], [w + 30, h + 20], [-30, h + 20]], 4, 3)} fill={dept.sheetB[k]} edge="rgba(255,244,214,.22)" /></g>
        <g className="room-lift" transform="translate(56 36) scale(1.36)"><Decor id={id} paper={LOOK} night={light === 'night'} dept={dept} /></g>
      </motion.svg>
      <div className="room-light" />
    </>
  );
}

/** A photograph: blank paper on which the picture comes up. Pressed, it shows the place itself. */
function Print({ photo, i, many, onGo }: { photo: Photo; i: number; many: number; onGo: () => void }) {
  useSimStore((s) => Math.floor(s.gameHours / 168)); useSettingsStore((s) => s.light);
  const url = usePhotos((s) => s.got[photoKey(photo)]), rest = [-2.2, 1.7, -1.1][i], big = many < 3;
  return (
    <motion.button data-noorder data-plain aria-label={`Show ${photo.name} on the map`} title="Show it on the map" onClick={onGo} className="print" style={{ width: big ? 476 : 396, marginLeft: many > 1 ? [-6, 14, 2][i] : 0 }}
      {...enter(0.34 + i * 0.09, { y: -44, scale: 1.12, rotate: rest * 3, rest }, M.spring.drop)} whileHover={{ scale: 1.035, rotate: 0, zIndex: 3, transition: M.spring.snappy }} whileTap={{ scale: 0.99 }}>
      <span className="print-face" style={{ aspectRatio: `${PRINT.w}/${PRINT.h}` }}>{url && <img src={url} alt="" className="print-shot" />}</span>
      <span className="print-says"><b>{photo.name}</b>{photo.under && <span>{photo.under}</span>}</span>
      <span aria-hidden className="pin" />
    </motion.button>
  );
}

const TONE = { good: 'text-th-good', bad: 'text-th-war', war: 'text-th-war', info: 'text-th-info', neutral: 'text-th-muted' } as const;

/** The answers as a slip to be filled in: each says what it does before it is chosen; the chosen one is ticked and stamped. */
function Slip({ actions, took, onPick }: { actions: MessageAction[]; took: string | null; onPick: (a: MessageAction) => void }) {
  return (
    <div className="slip-rows" data-testid="answers">
      <h3>Our answer</h3>
      {actions.map((a, i) => (
        <button key={a.id} data-plain data-order={a.label} disabled={took !== null} title={took === null ? `Press ${i + 1}` : undefined} onClick={() => onPick(a)} className={took === null ? '' : took === a.id ? 'took' : 'gone'}>
          <span className="slip-box">{took === a.id ? <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden><path d="M4 13l5 6L21 3" className="slip-tick" /></svg> : i + 1}</span>
          <span className="min-w-0"><b>{a.label}</b>{a.hint && <span className="slip-says">{a.hint}</span>}
            {!!a.chips?.length && <span className="slip-chips">{a.chips.map((c) => <span key={c.text} className={TONE[c.tone]}>{c.text.replace(/^./, (x) => x.toUpperCase())}</span>)}</span>}</span>
        </button>
      ))}
    </div>
  );
}

export function MessageStage({ message, onClose, scale, light: asked, next }: { message: PaperMessage; onClose: () => void; /** For the art room: this size, whatever the window. */ scale?: number; light?: Light; /** What else waits for an answer. */ next?: { says: string; go: () => void } }) {
  const set = useSettingsStore((s) => s.light), light = asked ?? set, { k, w, h } = useFit(scale), dept = departmentOf(message.speaker.department), root = useRef<HTMLDivElement>(null);
  const [took, setTook] = useState<string | null>(null), [reply, setReply] = useState(''), photos = useMemo(() => message.photos ?? [], [message.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const flag = useWorldStore((s) => (message.country ? s.nations.get(message.country) : undefined));
  useEffect(() => takePhotos(photos), [photos]);
  useEffect(() => { setTook(null); setReply(''); root.current?.focus({ preventScroll: true }); }, [message.id]);
  const pick = (a: MessageAction) => { if (took !== null) return; const said = a.run?.(); if (said) { setTook(a.id); setReply(said); } else onClose(); };
  const ask = message.actions.length > 1, one = message.actions.length === 1 ? message.actions[0] : null;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (n && ask && message.actions[+n[1] - 1]) pick(message.actions[+n[1] - 1]);
      else if (e.code === 'Enter' && (took !== null || !message.actions.length) && !(e.target as HTMLElement).closest?.('button')) (took !== null && next ? next.go : onClose)();
    };
    // the host keeps the keyboard from the game; this one listens beside it
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  });
  const leave = (go: () => void) => { onClose(); go(); };
  return (
    <div ref={root} tabIndex={-1} key={message.id} role="dialog" aria-modal="true" aria-label={message.headline} className="room select-text" style={{ width: w, height: h, zoom: k }}>
      <Room dept={dept} light={light} w={w} h={h} />
      <motion.div className="room-figure" {...enter(0.12, { x: -90 })}><div className="pt-root pt-idle h-full w-full"><CharacterRenderer person={message.speaker} expression={message.expression} pose={message.pose} className="h-full w-full overflow-visible" /></div></motion.div>
      <motion.div className="room-desk" {...enter(0.02, { y: 60 })} />

      <motion.article data-card-title={message.headline} className={`letter ${ask ? 'asks' : ''}`} {...enter(0.2, { y: 70, rotate: 1.6 })}>
        <header><b>{message.speaker.office ?? dept.name}</b><span>{message.date}</span></header>
        <div className="hud-scroll letter-page">
          <h2>{message.headline}</h2>
          {message.urgency && <p className="letter-when">{message.urgency}</p>}
          {message.body.filter(Boolean).map((p, i) => <p key={i}><Placed text={p} /></p>)}
          {message.sections?.map((s) => <section key={s.title}><h3>{s.title}</h3>{s.lines.map((l, i) => <p key={i}><Placed text={l} /></p>)}</section>)}
          {message.facts && <dl>{message.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd className={f.tone && f.tone !== 'neutral' ? TONE[f.tone] : ''}>{f.value}</dd></div>)}</dl>}
          {message.sheet === 'below-zero' && <BelowZero />}
          {message.lines && <ul className="letter-lines">{message.lines.map((l) => <li key={l.id}><button data-noorder data-plain onClick={l.open}><span className="min-w-0 flex-1"><b className={l.tone ? TONE[l.tone] : ''}>{l.text}</b>{l.under && <span>{l.under}</span>}</span><Icon name="right" size={20} /></button></li>)}</ul>}
          {!message.body.length && !message.sections && !message.lines && !message.facts && !ask && <p>{one?.hint ?? 'Nothing more is known yet.'}</p>}
        </div>
        {ask && <Slip actions={message.actions} took={took} onPick={pick} />}
        {one && took === null && <footer>{(message.body.length > 0 || message.sections) && one.hint && <span>{one.hint}{one.chips?.length ? ` ${one.chips.map((c) => c.text).join(', ')}` : ''}</span>}<button data-plain className="letter-do" onClick={() => pick(one)}>{one.label}</button></footer>}
        {took !== null && (
          <footer role="status" className="letter-reply"><motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>{reply}</motion.span>
            <button data-noorder data-plain className="letter-do" onClick={next ? next.go : onClose}>{next ? 'Next question' : 'Back to the map'}</button></footer>
        )}
        {took !== null && ask && <span aria-hidden className="stamp">Decided</span>}
        <span aria-hidden className="pin letter-pin" />
      </motion.article>

      <div className={`prints n${photos.length}`}>{photos.map((p, i) => <Print key={`${p.land ?? p.pid}${p.alt ?? ''}`} photo={p} i={i} many={photos.length} onGo={() => leave(() => (p.land ? showNation(p.land) : showPlace(p.pid)))} />)}</div>
      {flag && <motion.button data-noorder data-plain className="room-flag" title={`Open ${flag.name}`} onClick={() => leave(() => showNation(flag.id))} {...enter(0.5, { y: -30 }, M.spring.drop)}><Flag iso2={flag.flag} className="h-10" /><b>{flag.name}</b></motion.button>}

      <motion.div className="room-plate" {...enter(0.28, { y: 40 })}><b>{message.speaker.name}</b><span>{message.speaker.role}</span></motion.div>
      <motion.div className="room-out" {...enter(0.3, { x: 20 })}>
        {message.back && <button data-noorder data-plain onClick={message.back} className="room-back"><Icon name="right" size={20} className="rotate-180" />All of them</button>}
        <button data-noorder data-plain data-close aria-label="Close" title={ask && took === null ? 'Decide later (Esc)' : 'Close (Esc)'} onClick={onClose}><Icon name="close" size={24} /></button>
      </motion.div>
    </div>
  );
}
