/** The "done means" check of docs/UI_SIMPLIFY.md, run in the page (DEV: `__overflow()`):
 *  panels off screen, sideways scroll, and panels on top of each other. */
export function findOverflow(): string[] {
  const out: string[] = [];
  const name = (e: Element) => (e.getAttribute('data-hud-name') ?? e.textContent ?? '').trim().slice(0, 30);
  const hud = [...document.querySelectorAll('[data-hud]')].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && !e.parentElement?.closest('[data-hud]');
  });
  for (const e of hud) {
    const r = e.getBoundingClientRect();
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`off screen: ${name(e)}`);
    for (const c of [e, ...e.querySelectorAll('*')]) {
      const s = getComputedStyle(c);
      if (c.scrollWidth > c.clientWidth + 1 && (s.overflowX === 'auto' || s.overflowX === 'scroll')) out.push(`sideways scroll in ${name(e)}`);
    }
  }
  for (let i = 0; i < hud.length; i++)
    for (let j = i + 1; j < hud.length; j++) {
      const a = hud[i].getBoundingClientRect(), b = hud[j].getBoundingClientRect();
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`overlap: ${name(hud[i])} + ${name(hud[j])}`);
    }
  return [...new Set(out)];
}

if (import.meta.env.DEV && typeof window !== 'undefined') (window as never as { __overflow: unknown }).__overflow = findOverflow;
