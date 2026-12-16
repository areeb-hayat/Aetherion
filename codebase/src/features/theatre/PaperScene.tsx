/** The stage behind the figure: board, two large cut sheets, department
 *  decorations, and the desk edge in front. Drawn in design pixels. */
import { useId } from 'react';
import type { ThemeName } from '@/config/tokens';
import { cue } from './AnimationController';
import type { Department } from './DepartmentRegistry';
import type { Staging } from './MessageThemeResolver';
import { cutPath, PaperDefs, Piece, rect, type PaperLook } from './PaperMaterialSystem';

export interface SceneProps {
  dept: Department;
  staging: Staging;
  theme: ThemeName;
  paper: PaperLook;
  urgent: boolean;
  /** playground override of the board and sheet colours */
  tint?: { board?: string; sheet?: string };
}

/** Department decorations. Each shape says something about the office. Drawn in
 *  a 440x620 box behind the figure, mostly around its head and shoulders. */
function Decor({ id, paper, night, dept }: { id: string; paper: PaperLook; night: boolean; dept: Department }) {
  const c = (day: string, dark: string) => (night ? dark : day);
  const cream = c('#efe4c4', '#5b5438');
  const ink = c('#4d4a33', '#c9c2a0');
  const S = ({ d, fill, lift = 0.6 }: { d: string; fill: string; lift?: number }) => <Piece id={id} look={paper} d={d} fill={fill} lift={lift} />;
  switch (dept.motif) {
    case 'maps': return (
      <g>
        <g transform="rotate(-5 140 170)">
          <S d={cutPath(rect(26, 74, 240, 190), 11, 2)} fill={cream} />
          <path d="M26 138H266M26 202H266M106 74V264M186 74V264" stroke={ink} strokeWidth={1} opacity={0.35} fill="none" />
          <path d="M58 228L78 182L118 168L130 126L176 112L214 132L246 108" fill="none" stroke={ink} strokeWidth={2.5} opacity={0.55} />
          <path d="M40 244L96 224L120 192L104 160L64 152" fill="none" stroke={ink} strokeWidth={1.5} opacity={0.4} />
          <path d="M62 112L96 130L112 160" fill="none" stroke={dept.accent} strokeWidth={6} />
          <path d="M122 182L100 164L122 148Z" fill={dept.accent} />
          {[[40, 88], [252, 88]].map(([x, y]) => <path key={x} d={`M${x} ${y - 8}L${x + 8} ${y}L${x} ${y + 8}L${x - 8} ${y}Z`} fill={dept.metal} />)}
        </g>
        {[0, 1, 2].map((i) => <S key={i} d={cutPath([[338, 78 + i * 34], [372, 58 + i * 34], [406, 78 + i * 34], [406, 96 + i * 34], [372, 76 + i * 34], [338, 96 + i * 34]], 20 + i, 1)} fill={dept.metal} />)}
      </g>
    );
    case 'globe': return (
      <g>
        <S d={cutPath([[40, 150], [84, 88], [158, 70], [230, 96], [264, 164], [242, 240], [170, 276], [88, 262], [42, 212]], 3, 1, 30)} fill={cream} />
        <path d="M40 172H264M60 122H244M60 224H244M152 72C96 130 96 220 152 276M152 72C212 130 212 220 152 276M152 72V276" stroke={c('#4a5c80', '#aab6d0')} strokeWidth={2.5} fill="none" opacity={0.55} />
        <g transform="rotate(8 370 130)">
          <S d={cutPath(rect(322, 96, 104, 70), 5, 1)} fill={cream} />
          <path d="M322 96L374 136L426 96" stroke={dept.accent} strokeWidth={3} fill="none" />
          <path d="M374 124L386 136L374 148L362 136Z" fill={dept.accent} />
        </g>
      </g>
    );
    case 'files': return (
      <g>
        {[0, 1, 2, 3, 4].map((i) => <S key={i} d={cutPath(rect(14, 60 + i * 40, 420, 17), 30 + i, 1)} fill={c('#2b4546', '#081112')} lift={0.9} />)}
        {[[30, 110, -9], [330, 80, 7], [346, 214, -4]].map(([x, y, a], i) => (
          <g key={i} transform={`rotate(${a} ${x + 44} ${y + 52})`}>
            <S d={cutPath(rect(x, y, 88, 104), 40 + i, 1)} fill={c('#e6e1d1', '#8e8b80')} lift={1.2} />
            <path d={`M${x + 8} ${y + 8}H${x + 80}V${y + 78}H${x + 8}Z`} fill={c('#566766', '#27302f')} />
            <path d={`M${x + 44} ${y + 24}L${x + 58} ${y + 40}L${x + 52} ${y + 56}H${x + 36}L${x + 30} ${y + 40}ZM${x + 22} ${y + 78}L${x + 32} ${y + 60}H${x + 56}L${x + 66} ${y + 78}Z`} fill={c('#2a3332', '#111616')} />
            <path d={`M${x + 34} ${y - 4}H${x + 56}V${y + 8}H${x + 34}Z`} fill={dept.accent} />
          </g>
        ))}
      </g>
    );
    case 'ledger': return (
      <g>
        {[120, 176, 148, 226, 270].map((h, i) => <S key={i} d={cutPath(rect(36 + i * 58, 350 - h, 44, h), 50 + i, 1)} fill={i % 2 ? cream : c('#c9a75c', '#6b5526')} />)}
        <path d="M30 230L94 174L152 200L210 120L268 86" stroke={dept.accent} strokeWidth={7} fill="none" />
        <path d="M282 72L246 78L270 106Z" fill={dept.accent} />
        {[0, 1, 2, 3].map((i) => <S key={i} d={cutPath([[336, 182 - i * 20], [352, 172 - i * 20], [392, 172 - i * 20], [408, 182 - i * 20], [392, 192 - i * 20], [352, 192 - i * 20]], 60 + i, 0.5)} fill={dept.metal} />)}
      </g>
    );
    case 'press': return (
      <g transform="rotate(-6 200 180)">
        <S d={cutPath(rect(30, 66, 300, 236), 70, 3)} fill={c('#f2ead6', '#6c6252')} />
        <path d="M48 86H312V112H48ZM48 126H170V196H48Z" fill={c('#3b342a', '#1d1913')} />
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => <rect key={i} x={182} y={126 + i * 18} width={i % 3 === 2 ? 90 : 128} height={6} fill={c('#8a7f6a', '#2c261d')} />)}
        {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={48} y={208 + i * 18} width={122} height={6} fill={c('#8a7f6a', '#2c261d')} />)}
      </g>
    );
    case 'columns': return (
      <g>
        <S d={cutPath([[24, 112], [220, 40], [416, 112]], 80, 1)} fill={cream} />
        <S d={cutPath(rect(38, 112, 366, 24), 81, 1)} fill={cream} />
        {[46, 116, 272, 342].map((x, i) => (
          <g key={x}>
            <S d={cutPath(rect(x, 136, 48, 420), 82 + i, 1)} fill={c('#d9caa4', '#4b4233')} />
            <path d={`M${x + 15} 144V540M${x + 32} 144V540`} stroke={ink} strokeWidth={2} opacity={0.25} />
          </g>
        ))}
        <path d="M220 56L227 76L248 78L232 92L237 112L220 100L203 112L208 92L192 78L213 76Z" fill={dept.accent} />
      </g>
    );
    case 'barriers': return (
      <g>
        <S d={cutPath([[220, 40], [322, 76], [308, 198], [220, 272], [132, 198], [118, 76]], 90, 1)} fill={cream} />
        <path d="M220 68L292 94L282 186L220 238L158 186L148 94Z" fill={dept.sheetA[night ? 1 : 0]} />
        {[264, 312].map((y, k) => (
          <g key={y}>
            <S d={cutPath(rect(12, y, 430, 26), 91 + k, 1)} fill={c('#e8e2cc', '#77725f')} lift={1} />
            {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${24 + i * 48} ${y}h22l-18 26h-22Z`} fill={dept.accent} />)}
          </g>
        ))}
      </g>
    );
    case 'banners': return (
      <g>
        {[[30, 58, -8], [170, 30, 3], [320, 62, 9]].map(([x, y, a], i) => (
          <g key={i} transform={`rotate(${a} ${x + 46} ${y + 100})`}>
            <path d={`M${x + 46} ${y + 80}V${y + 420}`} stroke={ink} strokeWidth={7} />
            <S d={cutPath([[x, y], [x + 100, y], [x + 100, y + 134], [x + 50, y + 108], [x, y + 134]], 100 + i, 1)} fill={i === 1 ? dept.accent : cream} lift={1} />
            <path d={`M${x + 20} ${y + 34}H${x + 80}M${x + 20} ${y + 56}H${x + 66}`} stroke={i === 1 ? '#2b2622' : dept.accent} strokeWidth={8} />
          </g>
        ))}
      </g>
    );
    case 'shadows': return (
      <g>
        <S d={cutPath(rect(60, 56, 320, 330), 110, 2)} fill={c('#c7bb99', '#38332c')} />
        <path d="M220 66V376M70 180H370M70 290H370" stroke={c('#59505a', '#110f14')} strokeWidth={12} />
        <S d={cutPath([[270, 66], [380, 66], [380, 386], [320, 386]], 111, 2)} fill={c('#7d7280', '#221f28')} lift={1.4} />
      </g>
    );
  }
}

export function PaperScene({ dept, staging, theme, paper, urgent, tint }: SceneProps) {
  const id = useId().replace(/:/g, '');
  const night = theme === 'night';
  const k = night ? 1 : 0;
  const { w, h, figure, layers } = staging;
  const board = tint?.board ?? dept.board[k];
  const sheetA = tint?.sheet ?? dept.sheetA[k];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 overflow-visible">
      <PaperDefs id={id} />
      <g style={cue('board', 'fade')}>
        <Piece id={id} look={paper} d={cutPath(rect(0, 0, w, h), 1, 0.8, 90)} fill={board} lift={1.8} />
        {layers === 2 && Array.from({ length: 11 }, (_, i) => {
          const a = Math.PI + (i / 10) * Math.PI;
          const ox = figure * 0.5, oy = h * 0.62, r = h * 0.6;
          return <path key={i} d={`M${ox} ${oy}L${ox + Math.cos(a - 0.07) * r} ${oy + Math.sin(a - 0.07) * r}L${ox + Math.cos(a + 0.07) * r} ${oy + Math.sin(a + 0.07) * r}Z`} fill="#fff" opacity={night ? 0.05 : 0.14} />;
        })}
      </g>
      <g style={cue('layerA', 'left')}>
        <Piece id={id} look={paper} d={cutPath([[14, h * 0.2], [figure * 0.62, 16], [figure + 60, h * 0.09], [figure + 40, h - 16], [14, h - 20]], 2, 3)} fill={sheetA} />
      </g>
      {layers > 0 && (
        <g style={cue('layerB', 'up')}>
          <Piece id={id} look={paper} d={cutPath([[12, h * 0.68], [figure * 0.34, h * 0.56], [figure * 0.72, h * 0.66], [figure + 50, h * 0.58], [figure + 50, h - 14], [12, h - 14]], 4, 3)} fill={dept.sheetB[k]} lift={0.8} />
        </g>
      )}
      <g style={cue('decor', 'drop')}>
        <g transform={`scale(${h / 620})`} opacity={layers === 0 ? 0.75 : 1}>
          <Decor id={id} paper={paper} night={night} dept={dept} />
        </g>
      </g>
      {urgent && (
        <g style={cue('decor', 'left', 80)}>
          <Piece id={id} look={paper} d={cutPath([[-8, -8], [150, -8], [-8, 150]], 8, 1)} fill={night ? '#a93e2c' : '#b8432f'} lift={0.9} />
          {[0, 1, 2].map((i) => <path key={i} d={`M${34 + i * 34} -6h15L-6 ${49 + i * 34}v-15Z`} fill="#f2e6c8" opacity={0.9} />)}
        </g>
      )}
    </svg>
  );
}

/** The desk edge in front of the figure: hides the cut of the bust. */
export function Foreground({ dept, staging, theme, paper }: Omit<SceneProps, 'urgent' | 'tint'>) {
  const id = useId().replace(/:/g, '');
  const k = theme === 'night' ? 1 : 0;
  const { w, h, figure } = staging;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="pointer-events-none absolute inset-0 overflow-visible">
      <PaperDefs id={id} />
      <g style={cue('front', 'up')}>
        <Piece id={id} look={paper} d={cutPath([[-6, h - 44], [figure * 0.4, h - 54], [figure + 30, h - 40], [figure + 44, h + 4], [-6, h + 4]], 6, 2)} fill={dept.coatShade} edge={dept.coatLight} lift={0.7} />
        <Piece id={id} look={paper} d={cutPath([[-6, h - 20], [figure * 0.7, h - 28], [figure + 70, h - 14], [figure + 70, h + 4], [-6, h + 4]], 7, 1.5)} fill={dept.sheetB[k]} lift={0.5} />
      </g>
    </svg>
  );
}
