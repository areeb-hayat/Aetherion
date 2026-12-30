/** Going to what needs us: a click on its sign (features/war/WarMap), or Tab for the next of them. */
import { needs, type Need } from '@/store/needs';
import { openPage } from '@/store/pages';
import { showBattle, showPlace, showUnit } from '@/store/askOrder';

export const goNeed = (n: Need): void => (n.page ? openPage(n.page) : n.battle ? showBattle(n.pid) : n.unit ? showUnit(n.unit) : showPlace(n.pid));
let at = -1;
/** Tab: the next of them, and the hand on its card. */
export function nextNeed(dir: 1 | -1): boolean {
  const list = needs();
  if (!list.length) return false;
  at = (at + dir + list.length) % list.length;
  goNeed(list[at]);
  requestAnimationFrame(() => (document.querySelector('[data-testid="card"] button') as HTMLElement | null)?.focus());
  return true;
}
