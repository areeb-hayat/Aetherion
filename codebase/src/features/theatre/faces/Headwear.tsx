/** What goes on the head: uniform caps, the office's hat, and regional dress.
 *  Each is drawn whole and proper; uniformed wearers get it in service colours
 *  with the cap badge. */
import type { Look } from '../CharacterRegistry';
import type { Department } from '../DepartmentRegistry';
import { c, INK, P, sym, type Pt } from './geo';
import type { Headwear as Kind } from './cultures';

export type Worn = Kind | 'peaked' | 'police' | 'hat';

/** Which covering this person wears in this office. */
export function wornBy(look: Look, dept: Department): Worn {
  const own = look.headwear;
  // faith and custom coverings are worn with any office, uniform included
  if (own === 'turban' || own === 'hijab') return own;
  if (dept.outfit === 'uniform') return own === 'beret' ? 'beret' : dept.headgear ?? 'none';
  if (dept.outfit === 'police') return dept.headgear ?? 'none';
  if (own === 'keffiyeh' || own === 'kufi' || own === 'headwrap' || own === 'shawl' || own === 'furhat') return own;
  return dept.headgear === 'hat' ? 'hat' : own;
}

/** Coverings that hide the hair altogether. */
export const hidesHair = (w: Worn) => w === 'hijab' || w === 'keffiyeh' || w === 'headwrap';

const Badge = ({ dept, y }: { dept: Department; y: number }) => (
  <>
    <P fill={dept.metal} d={c([[0, y - 16], [8, y - 4], [20, y], [9, y + 6], [0, y + 18], [-9, y + 6], [-20, y], [-8, y - 4]])} />
    <P fill={dept.accent} d={c([[0, y - 6], [6, y + 2], [0, y + 10], [-6, y + 2]])} />
  </>
);

/** Drawn before the face, for the parts that fall behind it. */
export function HeadwearBack({ worn, dept, look }: { worn: Worn; dept: Department; look: Look }) {
  const w = look.face.w;
  if (worn === 'hijab') {
    const cloth = clothOf(worn, dept, look);
    return <P fill={cloth[1]} d={sym(c([[-20, 46], [-w - 16, 84], [-w - 24, 190], [-w - 44, 290], [-20, 306]]))} />;
  }
  if (worn === 'keffiyeh') return (<><P fill="#d9d4c6" d={sym(c([[-24, 52], [-w - 14, 86], [-w - 30, 220], [-w - 46, 300], [-w - 2, 292]]))} /></>);
  if (worn === 'shawl') {
    const cloth = clothOf(worn, dept, look);
    return <P fill={cloth[1]} d={sym(c([[-26, 60], [-w - 12, 100], [-w - 28, 250], [-w - 20, 320], [-w + 8, 240]]))} />;
  }
  return null;
}

/** Cloth colours: service colours in uniform, otherwise drawn from the person. */
function clothOf(worn: Worn, dept: Department, look: Look): [string, string] {
  if (dept.outfit === 'uniform' || dept.outfit === 'police') return [dept.coat, dept.coatShade];
  const sets: [string, string][] = [['#2f4858', '#203440'], ['#6d3b47', '#4e2832'], ['#3d5a45', '#2a4031'], ['#b5864a', '#8d6534'], ['#3a3540', '#27232c'], ['#d8cdb4', '#b5a98d']];
  return worn === 'turban' && look.headwear === 'turban' ? sets[(look.build + look.face.w) % sets.length] : sets[(look.build + look.nose.tip) % sets.length];
}

export function Headwear({ worn, dept, look, rank }: { worn: Worn; dept: Department; look: Look; rank: number }) {
  const w = look.face.w;
  const [cloth, shade] = clothOf(worn, dept, look);
  const uniform = dept.outfit === 'uniform' || dept.outfit === 'police';
  switch (worn) {
    case 'peaked':
    case 'police': {
      const police = worn === 'police';
      const top = police ? 36 : 26;
      return (
        <g>
          <P fill={dept.coat} d={sym(c([[-34, top], [-74, top + 22], [-70, top + 42], [-58, 100]]))} />
          <P fill={dept.coatLight} d={c([[-34, top], [-74, top + 22], [-46, top + 26], [-8, top + 6]])} />
          <P fill={dept.coatShade} d={c([[34, top], [74, top + 22], [70, top + 42], [58, 100], [36, 96], [48, top + 26]])} />
          <P fill={police ? '#e9e4d4' : dept.accent} d={c([[-58, 94], [58, 94], [59, 114], [-59, 114]])} />
          {police && [-42, -14, 14, 42].map((x) => <P key={x} fill={dept.coatShade} d={c([[x - 7, 94], [x + 7, 94], [x + 7, 104], [x - 7, 104]])} />)}
          {rank >= 3 && <P fill={dept.metal} d={c([[-58, 108], [58, 108], [58, 112], [-58, 112]])} />}
          <P fill={INK} d={c([[-62, 112], [62, 112], [50, 127], [24, 132], [-24, 132], [-50, 127]])} />
          <P fill="#fff" opacity={0.18} d={c([[-54, 115], [-8, 115], [-22, 124], [-46, 122]])} />
          <Badge dept={dept} y={78} />
        </g>
      );
    }
    case 'beret':
      return (
        <g>
          <P fill={uniform ? dept.accent : cloth} d={c([[-w - 6, 108], [-w - 16, 78], [-36, 50], [30, 46], [w + 30, 66], [w + 26, 90], [w + 2, 108]])} />
          <P fill="#000" opacity={0.2} d={c([[20, 47], [w + 30, 66], [w + 26, 90], [w + 2, 108], [30, 80]])} />
          <P fill={INK} d={c([[-w - 6, 104], [w + 2, 104], [w + 2, 114], [-w - 6, 114]])} />
          {uniform && <Badge dept={dept} y={84} />}
        </g>
      );
    case 'hat':
      return (
        <g>
          <P fill={dept.coatShade} d={c([[-48, 46], [-16, 36], [0, 44], [18, 36], [48, 48], [60, 104], [-60, 104]])} />
          <P fill={dept.coat} d={c([[-48, 46], [-16, 36], [0, 44], [-10, 104], [-60, 104]])} />
          <P fill={dept.accent} d={c([[-58, 90], [58, 90], [61, 106], [-61, 106]])} />
          <P fill={dept.coat} d={c([[-96, 116], [-62, 102], [62, 102], [100, 110], [70, 126], [-70, 128]])} />
          <P fill={dept.coatShade} d={c([[-96, 116], [-70, 128], [70, 126], [100, 110], [40, 118], [-40, 120]])} />
        </g>
      );
    case 'turban':
      return (
        <g>
          <P fill={cloth} d={c([[-w - 4, 118], [-w - 14, 84], [-w, 52], [-22, 30], [6, 24], [34, 34], [w + 4, 58], [w + 13, 88], [w + 3, 118], [34, 100], [0, 88], [-34, 100]])} />
          <P fill={shade} d={c([[6, 24], [34, 34], [w + 4, 58], [w + 13, 88], [w + 3, 118], [34, 100], [20, 92], [30, 58]])} />
          {/* the folds cross at the brow */}
          <P fill={shade} d={c([[-w - 10, 92], [0, 56], [6, 62], [-w - 6, 104]])} />
          <P fill={shade} d={c([[-w, 62], [0, 40], [8, 44], [-w - 8, 76]])} />
          <P fill={cloth} d={c([[w + 8, 74], [2, 84], [-4, 92], [w + 10, 90]])} />
          {uniform && <Badge dept={dept} y={58} />}
        </g>
      );
    case 'hijab':
      return (
        <g>
          <P fill={cloth} d={c([[-w + 2, 178], [-w - 14, 150], [-w - 14, 90], [-34, 50], [0, 42], [34, 50], [w + 14, 90], [w + 14, 150], [w - 2, 178], [w - 1, 130], [w - 14, 100], [20, 86], [-20, 86], [-w + 14, 100], [-w + 1, 130]])} />
          <P fill={shade} d={c([[0, 42], [34, 50], [w + 14, 90], [w + 14, 150], [w - 2, 178], [w - 1, 130], [w - 14, 100], [20, 86]])} />
          {/* drawn under the chin */}
          <P fill={cloth} d={c([[-w - 12, 140], [-w + 4, 178], [-24, look.face.chin + 6], [0, look.face.chin + 12], [24, look.face.chin + 6], [w - 4, 178], [w + 12, 140], [w + 26, 236], [w + 8, 280], [0, 300], [-w - 8, 280], [-w - 26, 236]])} />
          <P fill={shade} d={c([[24, look.face.chin + 6], [w - 4, 178], [w + 12, 140], [w + 26, 236], [w + 8, 280], [0, 300]])} />
          {uniform && <Badge dept={dept} y={66} />}
        </g>
      );
    case 'keffiyeh':
      return (
        <g>
          <P fill="#f1ede2" d={c([[-w - 2, 200], [-w - 14, 120], [-w - 6, 72], [-28, 46], [28, 46], [w + 6, 72], [w + 14, 120], [w + 2, 200], [w - 4, 112], [26, 96], [-26, 96], [-w + 4, 112]])} />
          <P fill="#d9d4c6" d={c([[28, 46], [w + 6, 72], [w + 14, 120], [w + 2, 200], [w - 4, 112], [26, 96]])} />
          {[76, 87].map((y) => <P key={y} fill="#231f1d" d={c([[-w - 6, y + 4], [-30, y - 5], [30, y - 5], [w + 6, y + 4], [w + 6, y + 10], [30, y + 2], [-30, y + 2], [-w - 6, y + 10]])} />)}
        </g>
      );
    case 'kufi':
      return (
        <g>
          <P fill={cloth} d={c([[-w, 98], [-w + 6, 70], [-26, 56], [26, 56], [w - 6, 70], [w, 98], [0, 88]])} />
          <P fill={shade} d={c([[26, 56], [w - 6, 70], [w, 98], [20, 89]])} />
          {[-32, -10, 12, 34].map((x) => <P key={x} fill="#e8dfc4" d={c([[x - 5, 78], [x, 72], [x + 5, 78], [x, 84]])} />)}
        </g>
      );
    case 'headwrap': {
      const second = '#d9a23b';
      return (
        <g>
          <P fill={cloth} d={c([[-w + 4, 112], [-w - 8, 84], [-w - 2, 46], [-48, 14], [-10, 30], [18, 6], [48, 22], [w + 10, 56], [w + 8, 92], [w - 4, 112], [24, 92], [-24, 92]])} />
          <P fill={shade} d={c([[18, 6], [48, 22], [w + 10, 56], [w + 8, 92], [w - 4, 112], [24, 92], [30, 52]])} />
          <P fill={second} d={c([[-w - 4, 74], [0, 58], [w + 6, 70], [w + 8, 84], [0, 72], [-w - 8, 90]])} />
          <P fill={second} d={c([[-10, 30], [18, 6], [14, 40]])} />
        </g>
      );
    }
    case 'shawl':
      return (
        <g>
          <P fill={cloth} d={c([[-w - 6, 190], [-w - 14, 96], [-30, 52], [30, 52], [w + 14, 96], [w + 6, 190], [w - 4, 112], [20, 74], [-20, 74], [-w + 4, 112]])} />
          <P fill={shade} d={c([[30, 52], [w + 14, 96], [w + 6, 190], [w - 4, 112], [20, 74]])} />
        </g>
      );
    case 'flatcap':
      return (
        <g>
          <P fill={cloth} d={c([[-w - 6, 102], [-w - 4, 74], [-20, 56], [40, 60], [w + 16, 92], [w, 106]])} />
          <P fill={shade} d={c([[20, 58], [40, 60], [w + 16, 92], [w, 106], [24, 92]])} />
          <P fill={shade} d={c([[-w, 98], [w, 98], [w - 8, 112], [-w + 8, 112]])} />
        </g>
      );
    case 'furhat': {
      const d: Pt[] = c([[-w - 8, 112], [-w - 14, 96], [-w - 10, 74], [-w - 14, 60], [-w + 4, 48], [-30, 36], [-10, 40], [6, 32], [28, 40], [w - 6, 46], [w + 14, 62], [w + 10, 78], [w + 14, 96], [w + 8, 112]]);
      return (
        <g>
          <P fill="#5a4636" d={d} />
          <P fill="#3f3026" d={c([[6, 32], [28, 40], [w - 6, 46], [w + 14, 62], [w + 10, 78], [w + 14, 96], [w + 8, 112], [24, 104]])} />
          {uniform && <Badge dept={dept} y={70} />}
        </g>
      );
    }
    default:
      return null;
  }
}
