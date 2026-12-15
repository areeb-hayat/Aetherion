/** Small HUD button with hover/active feel. */
import type { ButtonHTMLAttributes } from 'react';

type Variant = 'default' | 'active' | 'ghost';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

const base =
  'rounded-sm px-2.5 py-1 font-mono text-xs uppercase tracking-wider transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] select-none';

const variants: Record<Variant, string> = {
  default: 'border border-th-hair bg-th-header text-th-ink hover:bg-th-header hover:text-th-ink active:scale-[0.97]',
  active: 'border border-th-ink bg-th-header text-th-ink shadow-[0_0_12px_rgba(184,134,11,0.35)]',
  ghost: 'text-th-muted hover:text-th-ink',
};

export function Button({ variant = 'default', className = '', ...rest }: Props) {
  return <button className={`${base} ${variants[variant]} ${className}`} {...rest} />;
}
