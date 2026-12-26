/**
 * The film that plays while the game opens. Its picture and words stand in index.html, so they are there before the game is read; this starts the film and
 * takes the whole thing away again. One round is 32.6 seconds and its last picture runs on into its first, so it goes round without a seam: the daisy in the
 * wind, the petals, the missile, the blast, and the way back to the daisy over its dust, behind one petal. Once the world is read, any key or click ends it: the film
 * melts into a second, short one in which the wind dies down and the camera draws back until the picture is the one behind the home screen, and the menu comes
 * in over it. There is no cut anywhere. Another key goes straight there. When the page starts again (a save was opened), or for somebody who asked their
 * computer for less motion, only the picture stands, for as long as the loading takes. The films are made by scripts/art/film-scenes.cjs.
 */
const FILM = '/film/daisy.mp4', LAST = '/film/rest.mp4', SEEN = 'aetherion.opening-seen';
/** In seconds. `not`: when "They love us not." is there, from the petals falling until daisies stand up out of the dust. `home`: the camera of the last film has all but come to rest. */
const AT = { not: [9.65, 27.9], home: 2.45 } as const;

let over: () => void = () => undefined;
/** No film is running (it has ended, or never began): the picture on the screen stands still. */
export const filmOver = new Promise<void>((r) => { over = r; });

let box = typeof document === 'undefined' ? null : document.getElementById('opening'), plays = false, ready = false, last: HTMLVideoElement | null = null, ends = false;
const page = () => document.documentElement.dataset;

function pressed(e: Event) {
  if (e instanceof KeyboardEvent && (e.repeat || ['Alt', 'Control', 'Shift', 'Meta', 'Tab'].includes(e.key) || /^F\d/.test(e.key))) return;
  e.preventDefault(); e.stopPropagation(); // this press was for the film, not for the menu behind it
  if (ends || !last) return leave('skip');
  ends = true; const v = last;
  v.requestVideoFrameCallback(() => box?.classList.add('back')); // it melts in only once its first picture is there
  const each = () => { if (!box) return; if (v.currentTime >= AT.home) leave('rest'); else v.requestVideoFrameCallback(each); };
  v.requestVideoFrameCallback(each); v.addEventListener('ended', () => leave('rest'));
  void v.play().catch(() => leave('skip'));
}
function leave(how: 'rest' | 'skip') {
  const was = box; if (!was) return;
  box = null; window.removeEventListener('keydown', pressed, true); was.removeEventListener('click', pressed);
  was.classList.add('over', how); setTimeout(() => { clear(was); over(); }, 1300);
  if (page().opening) { page().opening = how; setTimeout(() => { delete page().opening; }, 3000); } // the home screen comes in (index.css, .home)
}
function clear(was: HTMLElement) { was.querySelectorAll('video').forEach((v) => { v.pause(); URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load(); }); was.remove(); }
/** A film is read whole before it plays: the app cannot hand out a piece of a file, and going round means going back to the first piece. */
const whole = async (v: HTMLVideoElement, file: string) => { v.src = URL.createObjectURL(await (await fetch(file)).blob()); };

function start() {
  if (!box) return over();
  const [v, end] = box.querySelectorAll('video'), first = !sessionStorage.getItem(SEEN); sessionStorage.setItem(SEEN, '1');
  if (!first || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { box.classList.add('not'); return over(); }
  plays = true; page().opening = 'on';
  const fails = () => { plays = false; box?.classList.remove('plays'); if (ready) leave('skip'); };
  v.addEventListener('playing', () => box?.classList.add('plays'));
  const each = () => { if (!box) return; box.classList.toggle('not', v.currentTime >= AT.not[0] && v.currentTime < AT.not[1]); v.requestVideoFrameCallback(each); };
  v.requestVideoFrameCallback(each); v.addEventListener('error', fails);
  whole(v, FILM).then(() => v.play()).then(() => whole(end, LAST)).then(() => { end.addEventListener('canplaythrough', () => { last = end; }, { once: true }); end.load(); }).catch(() => { if (v.paused) fails(); });
}

/** The world is read and the menu, or the campaign, stands behind the film. */
export function openingReady() {
  if (!box || ready) return;
  ready = true; if (!plays) return leave('skip');
  box.classList.add('ready'); box.querySelector('.state span')!.textContent = 'Press any key';
  window.addEventListener('keydown', pressed, true); box.addEventListener('click', pressed);
}
/** Something went wrong and the player must see it: no film in front of it. */
export function openingGone() { over(); if (!box) return; const was = box; box = null; clear(was); delete page().opening; }

start();
