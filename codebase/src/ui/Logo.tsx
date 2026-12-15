/**
 * Aetherion brand mark — the "Hex token" (owner pick): a board-game piece with
 * an A and a pin on the map. Flat, 2px-style outline, theme-aware through the
 * --th-* variables (ink, panel, info). No glow, no gradient.
 *
 *   <Logo />            mark only (default 24px)
 *   <Logo size={96} />  seal for menus and loading
 *   <Wordmark />        mark + AETHERION, for the top bar and menus
 */
interface LogoProps {
  size?: number;
  className?: string;
}

export function Logo({ size = 24, className }: LogoProps) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} role="img" aria-label="Aetherion">
      <path d="M60 14L104 38V82L60 106L16 82V38Z" fill="var(--th-panel)" stroke="var(--th-ink)" strokeWidth="6" strokeLinejoin="miter" />
      <path d="M60 34L78 80H66L60 64L54 80H42Z" fill="var(--th-ink)" />
      <circle cx="60" cy="88" r="5.5" fill="var(--th-info)" stroke="var(--th-ink)" strokeWidth="3" />
    </svg>
  );
}

export function Wordmark({ size = 20, className }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ''}`}>
      <Logo size={size} />
      <span className="font-display font-bold tracking-[0.28em]">AETHERION</span>
    </span>
  );
}
