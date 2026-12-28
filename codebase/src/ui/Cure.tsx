/** The one button that puts a refusal right (store/cure), beside the words that refuse. */
import { cureOf, type At } from '@/store/cure';
import { Button } from '@/ui/kit';

export function Cure({ why, at, plain, onSaid, onGo }: { why: string | null | undefined; at?: At; /** On felt and paper of its own style. */ plain?: string; onSaid?: (says: string) => void; onGo?: () => void }) {
  const c = cureOf(why, at);
  if (!c) return null;
  const go = () => { const says = c.run(); if (says) onSaid?.(says); onGo?.(); };
  return plain !== undefined ? <button data-noorder data-plain data-testid="cure" className={plain} onClick={go}>{c.label}</button> : <Button data-noorder data-testid="cure" onClick={go}>{c.label}</Button>;
}
