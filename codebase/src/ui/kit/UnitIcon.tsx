/** Flat, sharp pictograms for unit counters: an aircraft for air units, a tank for armour, a helmet for infantry, and so on
 *  (keyed by the glyph config/units gives each type). 16 x 16, straight edges only, drawn in the colour of the text around them. */
import type { ReactNode } from 'react';

const P = (pts: string, extra?: string) => <polygon points={pts} fill="currentColor" {...(extra ? { opacity: 0.55 } : {})} />;
const Rect = (x: number, y: number, w: number, h: number, o = 1) => <rect x={x} y={y} width={w} height={h} fill="currentColor" opacity={o} />;

const AIRPLANE = P('8,1 9.4,6 15,9 15,10.6 9.4,9.6 9.2,13 11.2,14.4 11.2,15.6 8,14.8 4.8,15.6 4.8,14.4 6.8,13 6.6,9.6 1,10.6 1,9 6.6,6');
const SHIP = <>{P('1,10 15,10 13,13 3,13')}{P('5,6 11,6 11,10 5,10')}{Rect(7.4, 2.5, 1.2, 3.5)}</>;

const ICONS: Record<string, ReactNode> = {
  // land
  '⊠': <>{P('2,11 2,8 5,4 11,4 14,8 14,11')}{Rect(1, 11, 14, 2.4)}</>, // infantry: a helmet
  '⊠̸': <>{P('2,6 14,6 14,11 2,11')}{Rect(3, 12, 3, 2.5)}{Rect(10, 12, 3, 2.5)}{Rect(5, 8, 6, 1.4, 0.4)}</>, // mechanised: an armoured carrier
  '⬭': <>{P('2,10 14,10 13,13.5 3,13.5')}{P('5,6.5 10.5,6.5 11.5,10 4.5,10')}{Rect(10.5, 7.6, 5.5, 1.5)}</>, // armour: a tank
  '●': <>{P('3,11 9,11 9,13.4 3,13.4')}{P('6,9.4 15,5.4 15.8,7.2 7,11.4')}{Rect(2, 12, 3, 3)}</>, // artillery: a gun
  '⊠ᵛ': <>{P('2,7 8,2 14,7')}{Rect(7.6, 7, 0.8, 3)}{P('6.5,10 9.5,10 9.5,14 6.5,14')}</>, // airborne: a parachute
  SF: <>{P('8,1 10,6 15.5,6 11,9.4 12.8,15 8,11.6 3.2,15 5,9.4 0.5,6 6,6')}</>,
  '⊞': <>{P('2,3 14,3 14,14 2,14')}{Rect(7.4, 3, 1.2, 11, 0.35)}{Rect(2, 8, 12, 1.2, 0.35)}</>,
  // air
  '✈F': AIRPLANE, '✈A': AIRPLANE, '✈B': <>{AIRPLANE}{Rect(7.2, 4, 1.6, 7, 0.35)}</>, '✈E': <>{AIRPLANE}{Rect(4, 1, 8, 1.6)}</>, '✈T': AIRPLANE, '✈C': AIRPLANE, '✈S': AIRPLANE,
  '✈H': <>{Rect(1, 3, 14, 1.4)}{Rect(7.4, 3, 1.2, 4)}{P('4,7 11,7 12,11 4,11')}{Rect(11, 8, 4, 1.2)}{Rect(3, 12, 9, 1.2)}</>,
  // sea
  CV: <>{P('1,9 15,9 15,11 1,11')}{P('2,11 14,11 12,13.4 4,13.4')}{P('10,5.6 12.4,5.6 12.4,9 10,9')}</>,
  DD: SHIP, FF: SHIP, AO: SHIP, LH: <>{P('1,9 15,9 15,11.4 1,11.4')}{P('2,11.4 14,11.4 12,13.6 4,13.6')}{Rect(3, 6, 5, 3)}</>,
  SS: <>{P('2,9 14,9 15.4,10.4 14,11.8 2,11.8 0.6,10.4')}{P('6.6,6.2 9.4,6.2 9.4,9 6.6,9')}{Rect(8.6, 4.2, 1, 2)}</>,
  // missiles and defences
  '▲B': <>{P('8,1 10.2,4 10.2,11 8,12.4 5.8,11 5.8,4')}{P('3.6,12 5.8,8.6 5.8,12.4')}{P('12.4,12 10.2,8.6 10.2,12.4')}{Rect(7, 13, 2, 2.4, 0.5)}</>,
  '▲C': <>{P('1,8 11,6.4 15,8 11,9.6 1,9.4')}{P('4,9.4 6.4,9.4 5,13')}{P('4,6.4 6.4,6.6 5,3')}</>,
  '▲S': <>{P('1,8 11,6.4 15,8 11,9.6 1,9.4')}{Rect(1, 12, 14, 2.4, 0.6)}</>,
  '△L': <>{P('2,13 14,13 14,14.6 2,14.6')}{P('3,11 13,11 10,6 6,6')}{Rect(7.4, 2, 1.2, 4)}{Rect(5.6, 2, 4.8, 1.2)}</>,
  '△S': <>{P('3,13 13,13 13,14.6 3,14.6')}{P('4,11 12,11 9.6,7 6.4,7')}{Rect(7.4, 3.6, 1.2, 3.4)}</>,
  // drones and space
  '◇R': <>{P('3,3 5,3 8,6 11,3 13,3 13,5 10,8 13,11 13,13 11,13 8,10 5,13 3,13 3,11 6,8 3,5')}</>,
  '◇S': <>{P('3,3 5,3 8,6 11,3 13,3 13,5 10,8 13,11 13,13 11,13 8,10 5,13 3,13 3,11 6,8 3,5')}{Rect(7, 7, 2, 2, 0.4)}</>,
  '◉': <>{P('6,6 10,6 10,10 6,10')}{P('0.5,7 5,7 5,9 0.5,9')}{P('11,7 15.5,7 15.5,9 11,9')}</>,
  '◎': <>{P('6,6 10,6 10,10 6,10')}{P('0.5,7 5,7 5,9 0.5,9')}{P('11,7 15.5,7 15.5,9 11,9')}{Rect(7.4, 2, 1.2, 4)}</>,
  '⊗': <>{P('6,6 10,6 10,10 6,10')}{P('0.5,7 5,7 5,9 0.5,9')}{P('11,7 15.5,7 15.5,9 11,9')}{P('2,2 4,2 14,14 12,14')}</>,
  SR: <>{P('2,6 7,6 7,12 2,12')}{P('9,6 14,6 14,12 9,12')}{Rect(6.6, 8, 2.8, 1.4)}</>,
};

/** The glyph's picture; text glyphs we have no picture for stay text. */
export function UnitIcon({ glyph, size = 14 }: { glyph: string; size?: number }) {
  const body = ICONS[glyph];
  if (!body) return <span>{glyph}</span>;
  return <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden shapeRendering="crispEdges">{body}</svg>;
}
