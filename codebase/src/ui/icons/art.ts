/**
 * THE ICONS: one family of small painted objects (docs/SPEC_SHIP.md 6). A 32 x 32 field, light from the top left, two or three tones
 * of each thing's own colour. The edge round each is drawn by `Painted` (ui/icons/Painted.tsx), light on the bars and dark on paper.
 * All drawn for this game.
 */
const S = '#cbd5db', S2 = '#8c9aa3', S3 = '#5f6d76', RED = '#d6382f', RED2 = '#8f1f1a', GOLD = '#f2c14c', GOLD2 = '#c98f1f', GREEN = '#5f9a4a', GREEN2 = '#3c6b32', BLUE = '#3f8fbf', BLUE2 = '#2a6389', SKIN = '#e0aa7c', SKIN2 = '#a8683f', PAPER = '#f4ead0', PAPER2 = '#d9c592', INK = '#2c3034', WOOD = '#b8792b', WOOD2 = '#7d4f1a', BRICK = '#b8553a', BRICK2 = '#8c3d28', KHAKI = '#8b9a61', KHAKI2 = '#5a6839';
const p = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}"${more && ` ${more}`}/>`;
const l = (d: string, stroke: string, w = 2) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const c = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const e = (x: number, y: number, rx: number, ry: number, fill: string, turn = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${turn && ` transform="rotate(${turn})"`}/>`;
/** A person from the shoulders up: a head and a coat. */
const who = (x: number, y: number, k: number, coat: string, skin = SKIN) => p(`M${x - 7 * k} ${y + 12 * k}q0-${9 * k} ${7 * k}-${9 * k}t${7 * k} ${9 * k}z`, coat) + c(x, y, 4 * k, skin);
const flameAt = (x: number, y: number, k: number) => p(`M${x} ${y - 9 * k}q${7 * k} ${7 * k} ${5 * k} ${12 * k}-${1 * k} ${5 * k}-${5 * k} ${5 * k}t-${5 * k}-${5 * k}q0-${4 * k} ${3 * k}-${6 * k} 0 ${3 * k} ${1.5 * k} ${3 * k} ${2 * k}-${4 * k} ${0.5 * k}-${9 * k}z`, '#f07a2b') + p(`M${x} ${y - 1 * k}q${3 * k} ${4 * k} ${2 * k} ${6 * k}-${1 * k} ${2.5 * k}-${2 * k} ${2.5 * k}t-${2 * k}-${2.5 * k}q-${1 * k}-${2 * k} ${2 * k}-${6 * k}z`, '#ffd257');
const fist = (up: number, shade = 0) => `<g transform="translate(${shade} ${up})">` + p('M12 24v-7q-4-2-4-6l1-4q1-2 3-1 1-2 4-1 2-1 4 0 3 0 4 2l1 5q0 4-4 6v6z', SKIN) + p('M12 24v-7q-4-2-4-6l1-4q1-2 3-1l0 6q3 3 3 12z', '#f2c79f') + l('M12.500 7v4M16 6v5M20 7v4M9 13q5 2 9 0', SKIN2, 1.3) + '</g>';
const works = (body: string, dark: string) => p('M4 28V16l7-4v4l7-4v4l7-4v16z', body) + p('M22 3h4v11h-4z', dark) + p('M4 28V16l7-4v4l-4 2v10z', '#ffffff33') + p('M8 20h4v4H8zM15 20h4v4h-4z', '#f4d27a');
const globe = c(16, 16, 12, BLUE) + p('M8 7q6-3 8 0t-2 5-3 5-5-1-1-5 3-4zM19 14q5-2 8 1l-2 7-5 3q-3-2-1-5t0-6zM11 21l4 1-1 4-3-2z', GREEN) + p('M16 4a12 12 0 00-8 21q-3-11 8-21z', '#ffffff30');
const dome = p('M4 14h24v3H4z', PAPER2) + p('M6 17h4v8H6zM14 17h4v8h-4zM22 17h4v8h-4z', PAPER) + p('M3 25h26v3H3z', PAPER2) + p('M7 14q1-9 9-9t9 9z', '#7fa9b8') + p('M7 14q1-9 9-9-5 3-5 9z', '#b5d2dc') + p('M15 2h2v4h-2z', GOLD);

/** Laid over the lower right of a thing: it is forbidden, or it is allowed again. */
const no = c(23, 23, 7.5, RED2) + c(22.500, 22.500, 6.800, RED) + l('M19 19l7 7M26 19l-7 7', '#fff', 2.4);
const yes = c(23, 23, 7.5, GREEN2) + c(22.500, 22.500, 6.800, GREEN) + l('M19 23l2.500 3 5-6', '#fff', 2.4);
const crate = p('M3 9h20v17H3z', WOOD) + p('M3 9h20v4H3zM3 22h20v4H3z', '#dba25a') + p('M7 13h3v9H7zM16 13h3v9h-3z', WOOD2) + p('M3 9l4-4h20l-4 4z', '#ecba74') + p('M23 9l4-4v16l-4 5z', WOOD2);
const plane = p('M14 2q3 0 3 6l11 7v4l-11-4-.500 7 4 3v2.500l-6.500-1.500-6.500 1.500V25l4-3-.500-7-11 4v-4l11-7q0-6 3-6z', S2) + p('M14 2q-3 0-3 6L0 15v4l11-4 .500 7-4 3v2.500L14 26z', '#dfe7eb');
const coinHeap = e(13, 22, 10, 4.500, '#a87516') + e(13, 19, 10, 4.500, '#e2a62b') + e(13, 16, 10, 4.500, '#a87516') + e(13, 12, 10, 4.500, '#f4c84f') + l('M10 12h6', '#a87516', 1.8);
const pistol = p('M2 8h25v7H15l-2 5H9l1-5H7q-1 5-1 10H1q0-9 2-12H2z', '#5a656d') + p('M2 8h25v2.500H2z', S) + p('M2.500 15h4q-1 5-1 9H1q0-6 1.500-9z', WOOD);
const paper = p('M5 3h17l5 5v21H5z', PAPER) + p('M22 3l5 5h-5z', PAPER2);
const flagOn = (body: string, light: string) => l('M6 29V3', WOOD, 2.6) + p('M7 4q6-3 11 0t11 0v13q-6 3-11 0T7 17z', body) + p('M7 4q6-3 11 0t11 0v4q-6 3-11 0T7 8z', light);

export const ART = {
  /* -- what one country does to another -- */
  warm: p('M16 28Q3 19 3 11q0-7 6.500-7 4.500 0 6.500 4 2-4 6.500-4Q29 4 29 11q0 8-13 17z', RED) + p('M16 28Q3 19 3 11q0-7 6.500-7 2 0 3.500 1Q5 8 7 14q2 7 9 14z', '#f0766a') + e(9, 10, 2, 3, '#ffd0c8', '30 9 10'),
  envoy: who(12, 9, 1.35, '#39465a') + p('M10 15h4l-2 8z', '#fff') + p('M11.300 16h1.500l.700 5-1.500 2-1.300-2z', RED) + p('M17 18h13v11H17z', WOOD) + p('M17 18h13v4H17z', '#dba25a') + l('M21 18v-2.500h5V18', WOOD2, 1.8) + p('M22.500 21h2.500v3h-2.500z', GOLD),
  pledge: paper + l('M9 9h9M9 13h13', '#8a7c5a', 1.6) + p('M10 27V16h4v11z', S2) + p('M9 18.500h6v2H9z', GOLD2) + c(21, 21, 4.500, RED) + c(20, 20, 1.700, '#f0766a') + p('M18.500 24l-1 6 3.500-2 3.500 2-1-6z', RED2),
  denounce: p('M4 12h7l13-8v22l-13-8H4z', RED) + p('M4 12h7l13-8v7L11 15H4z', '#f0766a') + p('M7 18h5l2 10H9z', RED2) + l('M27 11q3 4 0 8M28.500 7q5 8 0 16', GOLD, 1.8),
  sanction: coinHeap + no, sanctionOff: coinHeap + yes,
  embargo: crate + no, embargoOff: crate + yes,
  armsStop: pistol + no, armsAllow: pistol + yes,
  borderShut: p('M2 28V8h6v20z', S3) + p('M2 8h3v20H2z', S2) + p('M4 11h27v6H4z', PAPER) + p('M8 11h5l-3 6H5zM17 11h5l-3 6h-5zM26 11h5l-3 6h-5z', RED) + p('M27 17h3v11h-3z', S3) + c(5, 7, 3, RED),
  borderOpen: p('M2 28V14h6v14z', S3) + p('M2 14h3v14H2z', S2) + p('M4 16L23 2l4 5L8 20z', PAPER) + p('M9 12l4-3 3 5-4 3zM17 6.500l4-3 3 5-4 3z', RED) + c(5, 13, 3, GREEN) + p('M14 25h10v-4l7 5.500-7 5.500v-4H14z', GREEN),
  skyShut: plane + no, skyOpen: plane + yes,
  smugglers: p('M2 17h27l-5 9H7z', '#4a3a2a') + p('M2 17h27l-1.500 2.500H3.500z', '#8a6b45') + p('M10 11h7v6h-7zM18 13h5v4h-5z', WOOD) + p('M10 11h7v2h-7z', '#dba25a') + p('M22 3a5 5 0 105 6 4 4 0 01-5-6z', '#f7e6a8') + p('M1 25q5-3 10 0t10 0 10 0v5H1z', BLUE2),
  tiesCut: l('M11 12l-4 4q-3 4 0 7t7 0l3-3', S, 4) + l('M21 20l4-4q3-4 0-7t-7 0l-3 3', S2, 4) + l('M9 4l2 4M4 9l4 2M23 28l-2-4M28 23l-4-2', RED, 2.200),
  tiesBack: l('M14 11l-6 6q-3 4 0 7t7 0l4-4', S, 4) + l('M18 21l6-6q3-4 0-7t-7 0l-4 4', GOLD, 4) + l('M12.500 19.500l7-7', GOLD2, 3),
  ambush: p('M21 2l5 4-9 15-5-4z', '#dfe7eb') + p('M26 6l-9 15-2.500-2z', S2) + p('M8 15l11 9-2 3-11-9z', GOLD2) + p('M9 21l4 3-5 7-4-3z', WOOD2) + p('M24 17q5 6 0 9-5-3 0-9z', RED) + p('M29 25q3 3.500 0 5-3-1.500 0-5z', RED),
  gift: p('M4 14h24v15H4z', RED) + p('M4 14h8v15H4z', '#ee6a5e') + p('M2 9h28v6H2z', RED2) + p('M2 9h28v2H2z', RED) + p('M13 9h6v20h-6z', GOLD) + p('M16 9Q6 9 8 4t8 5Q22-1 24 4t-8 5z', '#fbe08e'),
  aid: p('M3 13Q5 2 16 2t13 11q-3.500-3-6.500 0-3-3-6.500 0-3.500-3-6.500 0-3-3-6.500 0z', '#f4f1e6') + p('M9.500 13Q11 2 16 2t6.500 11q-3-3-6.500 0-3.500-3-6.500 0z', '#e2703a') + l('M4 13l8 7M28 13l-8 7M16 13v7', PAPER2, 1.200) + p('M9 19h14v11H9z', WOOD) + p('M9 19h14v3H9z', '#dba25a') + p('M14.500 22h3v7h-3zM12.500 24h7v3h-7z', '#fff'),
  exchange: p('M3 5q7 3 14 0v9q0 8-7 11-7-3-7-11z', '#f7d264') + p('M3 5q4 2 7 2v18q-7-3-7-11z', '#fdeab0') + l('M6 11h2.500M12 11h2M6.500 16q4 4 7 0', '#8a5f12', 1.800) + p('M16 11q7 3 13 0v8q0 8-6.500 11Q16 27 16 19z', BLUE) + l('M19 17.500h2M25 17h2M19.500 25q3-4 6.500 0', '#15384f', 1.800),
  summit: who(7, 9, 0.95, BLUE2, SKIN2) + who(25, 9, 0.95, RED2) + e(16, 22, 13, 5.500, WOOD2) + e(16, 20, 13, 5.500, '#c98435') + e(13, 19, 7, 2.200, '#e8b06a') + l('M16 20V9', S, 1.500) + p('M16 9h7l-2 2.500 2 2.500h-7z', GOLD),
  shareIntel: p('M2 6h10l3 3h13v17H2z', GOLD2) + p('M2 11h26v15H2z', '#f2d98c') + p('M6 18.500q9-8 18 0-9 8-18 0z', '#fff') + c(15, 18.500, 3.600, BLUE2) + c(14, 17.500, 1.200, '#fff'),
  recognise: flagOn(BLUE, '#8fc4e0') + yes, unrecognise: flagOn(BLUE, '#8fc4e0') + no,
  askHelp: '<circle cx="16" cy="16" r="9.500" fill="none" stroke="#f4f1e6" stroke-width="7"/>' + p('M12.500 3h7v7.500h-7zM12.500 21.500h7V29h-7zM3 12.500h7.500v7H3zM21.500 12.500H29v7h-7.500z', RED) + p('M12.500 3h3v7.500h-3zM3 12.500h7.500v3H3z', '#f0766a'),
  pact: p('M16 2l12 4v9q0 10-12 15Q4 25 4 15V6z', GOLD2) + p('M16 5l9 3v7q0 7.500-9 12z', BLUE) + p('M16 5L7 8v7q0 7.500 9 12z', '#e8ddc0') + p('M7 15l4-2 5 2 5-2 4 2-2 5-7 3-7-3z', SKIN) + p('M16 15l5-2 4 2-2 5-7 3z', SKIN2),
  passage: p('M10 3h12l8 26H2z', '#5b646b') + p('M10 3h3L6 29H2z', '#7d8b94') + p('M15 4h2v4h-2zM14.700 11h2.600v5h-2.600zM14.300 19.500h3.400v7h-3.400z', GOLD) + p('M1 13h7V9l6 6-6 6v-4H1z', GREEN) + p('M31 23h-7v4l-6-6 6-6v4h7z', BLUE),
  asylum: p('M5 3h16v26H5z', WOOD2) + p('M8 6h10v23H8z', '#ffe9a8') + p('M18 6l8 4v22l-8-3z', WOOD) + p('M18 6l3 1.500v23l-3-1.500z', '#dba25a') + c(23.500, 20, 1.200, GOLD) + p('M9.500 29q-1-9 3.500-9t3.500 9z', '#39465a') + c(13, 16.500, 2.800, SKIN2) + p('M2 29h28v2H2z', GREEN),
  cuffs: '<circle cx="9" cy="20" r="6" fill="none" stroke="#8c9aa3" stroke-width="3.600"/><circle cx="23" cy="20" r="6" fill="none" stroke="#cbd5db" stroke-width="3.600"/>' + p('M5 9h8v6H5zM19 9h8v6h-8z', S3) + l('M13 11q3-5 6 0', S, 2.200) + c(9, 12, 1, INK) + c(23, 12, 1, INK),
  expel: p('M2 13h18v15H2z', WOOD) + p('M2 13h18v5H2z', '#dba25a') + l('M7 13V9h8v4', WOOD2, 2.200) + p('M5 13h2v15H5zM15 13h2v15h-2z', GOLD2) + p('M17 8h6V3l8 8-8 8v-5h-6z', RED) + p('M17 8h6V3l8 8H17z', '#f0766a'),
  showForce: [[16, 3, S], [7, 13, S2], [25, 13, S2]].map(([x, y, k]) => p(`M${x} ${y}l2 5 5 4v2l-5-1-.500 3h-3l-.500-3-5 1v-2l5-4z`, String(k))).join('') + l('M16 18v11M7 27v3M25 27v3', RED, 2.600) + l('M16 18v3M7 27v.500M25 27v.500', '#f4a62a', 2.600),

  /* -- laws, services and works -- */
  police: p('M16 2l4 4 6-1 0 6 4 5-4 5 0 6-6-1-4 4-4-4-6 1 0-6-4-5 4-5 0-6 6 1z', GOLD2) + p('M16 2l-4 4-6-1 0 6-4 5 4 5L20 6z', GOLD) + c(16, 16, 6.500, BLUE2) + p('M16 11l1.500 3.500 3.500.200-2.700 2.300 1 3.500-3.300-2-3.300 2 1-3.500-2.700-2.300 3.500-.200z', '#fff'),
  guard: p('M6 14Q6 3 16 3t10 11v4H6z', '#39465a') + p('M6 14Q6 3 16 3 10 6 10 18H6z', '#6b7c94') + p('M8 15h16v6q0 8-8 9-8-1-8-9z', '#26313d') + p('M9 14h14v5H9z', '#8fd0e8') + p('M9 14h7l-4 5H9z', '#d8f3fb'),
  camera: p('M4 7l20-3 2 9-20 5z', '#dfe7eb') + p('M4 7l20-3 .700 3L5 10.500z', '#fff') + p('M24 3l5 1 1 8-4 2z', S3) + c(27.500, 8.500, 2, RED) + p('M10 16l5-1 1 6h9v4H12z', S2) + p('M25 18h4v11h-4z', S3),
  siren: p('M7 24V14q0-9 9-9t9 9v10z', RED) + p('M7 24V14q0-9 9-9-5 4-5 19z', '#f0766a') + p('M4 24h24v5H4z', '#39465a') + p('M14 14h4v10h-4z', '#ffe08a') + l('M16 1v1M4 6l1.500 1.500M28 6l-1.500 1.500M1.500 14H3M29 14h1.500', '#f4a62a', 2.200),
  apc: p('M2 12h19l8 5v5H2z', KHAKI2) + p('M2 12h19l3 2H4z', KHAKI) + p('M8 7h8v5H8z', KHAKI) + l('M16 9h11', KHAKI2, 2.200) + p('M22 15l5 2.500h-5z', '#bfe0ea') + [7, 15, 23].map((x) => c(x, 23, 4, '#3f474d') + c(x, 23, 1.600, S2)).join(''),
  growth: p('M3 4h26v24H3z', PAPER) + l('M7 23l6-7 4 3 8-11', GREEN, 2.800) + p('M27 5l-1 7-6-4z', GREEN2) + l('M6 25.500h20', PAPER2, 1.600),
  debt: paper + l('M9 9h9M9 13h12M9 17h8', '#8a7c5a', 1.600) + e(20, 26, 8, 3.500, '#a87516') + e(20, 23, 8, 3.500, '#f4c84f') + p('M16 21.800h8v2.400h-8z', RED),
  fear: c(16, 16, 12.500, '#a99bd6') + p('M16 3.500a12.500 12.500 0 00-9 21Q5 10 16 3.500z', '#cdc3ec') + c(11.500, 13, 3.400, '#fff') + c(20.500, 13, 3.400, '#fff') + c(11.500, 13.500, 1.400, INK) + c(20.500, 13.500, 1.400, INK) + p('M12 24q0-5 4-5t4 5z', INK) + p('M27 14q3 4 0 6-3-2 0-6z', BLUE),
  machines: c(12, 13, 8, S3) + l('M12 2.500v21M1.500 13h21M4.500 5.500l15 15M19.500 5.500l-15 15', S3, 3.400) + c(12, 13, 7, S) + c(12, 13, 3, INK) + l('M24 17v13M17.500 23.500h13M19.500 19l9 9M28.500 19l-9 9', GOLD2, 2.600) + c(24, 23.500, 4.600, GOLD) + c(24, 23.500, 1.800, INK),
  shopping: p('M5 11h22l2 18H3z', '#e2703a') + p('M5 11h8l-3 18H3z', '#f4a273') + l('M11 14V8q0-5 5-5t5 5v6', PAPER, 2.200) + p('M11 19h10v5H11z', PAPER),
  missile: p('M27 2q2 7-4 13L12 26l-6-6L17 9q4-6 10-7z', '#dfe7eb') + p('M27 2q2 7-4 13L12 26l-3-3L21 11z', S2) + p('M27 2q1 4-.500 7.500l-6-6Q23 2.500 27 2z', RED) + p('M8 13l4 1-5 5-4-1zM19 24l-1-4-5 5 1 4z', RED2) + p('M6 20l6 6-3 1-1 3-2-2-3 1 1-3-2-2 3-1z', '#f4a62a'),
  cruise: p('M2 14h22q6 0 7 3-1 3-7 3H2z', S) + p('M2 14h22q6 0 7 3H2z', '#eef3f6') + p('M10 13l5-9h4l-1 9zM10 21l5 8h4l-1-8z', S3) + p('M2 14L0 8h4l4 6zM2 20h6l-2 4H2z', RED) + p('M26 14.300q4 .700 5 2.700-1 2-5 2.700z', RED2),
  glider: p('M30 9L4 15l-2 6 10 1z', '#4d5a63') + p('M30 9L4 15l3 3z', '#a3b1ba') + p('M30 9L12 22l8-1z', '#2c3034') + l('M1 25q6 1 10 0M3 29q7 1 12-1', '#f07a2b', 2.200),

  /* -- the eleven stocks -- */
  OIL: p('M7 6h18v20q0 2-9 2t-9-2z', '#343c42') + p('M8 7h4v20q-4-.5-4-1.500z', '#66737b') + e(16, 6, 9, 2.5, '#93a1a9') + l('M7 11h18M7 22h18', '#b9c4ca', 1.5) + p('M16 12.500q6 5.500 0 8.500-6-3 0-8.500z', '#ffb02e'),
  FOOD: l('M16 29V9', '#a86f1c') + e(16, 6, 2.5, 4, '#f7d264') + [11, 17, 23].map((y) => e(11.5, y, 2.3, 4, '#f7d264', `-30 11.500 ${y}`) + e(20.5, y, 2.3, 4, '#dba32c', `30 20.500 ${y}`)).join(''),
  POWER: p('M3 28l3-7 6-3 5 3 2 7z', '#2c3034') + p('M6 21l6-3 1 6-6 2z', '#555d63') + p('M20 28q-7-3-5-11 1-3 4-5 0 3 2 4 3-6 0-12 9 6 8 16-1 8-9 8z', '#3f9fe0') + p('M21 27q-3-2-1-6l2-3q4 4 2 7-1 2-3 2z', '#c9eaff'),
  AMMO: [6, 13, 20].map((x) => p(`M${x} 14q0-6 3-9 3 3 3 9z`, '#c8693a') + p(`M${x} 14h6v14h-6z`, '#e3b23c') + p(`M${x} 14h2v14h-2z`, '#f8dc86') + p(`M${x} 25h6v3h-6z`, '#a87516')).join(''),
  STEEL: p('M3 22l6-6h20l-5 6z', '#dfe7eb') + p('M3 22h21v5H3z', '#8c9aa3') + p('M24 22l5-6v5l-5 6z', '#66737b') + p('M8 14l5-5h14l-4 5z', '#cbd5db') + p('M8 14h15v2H8z', '#7d8b94'),
  METAL: p('M3 25l5-12 9-5 9 6 4 11-13 4z', '#a4643c') + p('M8 13l9-5 1 10-9 5z', '#d08a58') + p('M17 8l9 6-8 4z', '#bd7647') + c(22, 20, 2, '#f1c9a2') + c(12, 25, 1.5, '#f1c9a2'),
  RARE: p('M16 3l9 9-9 17L7 12z', '#9b6fe0') + p('M16 3l-9 9h9z', '#d3b9ff') + p('M16 12h9l-9 17z', '#6c42b0'),
  BLAST: p('M5 11h7v18H5zM20 11h7v18h-7z', '#c2332b') + p('M12 9h8v20h-8z', '#e0523f') + p('M5 11h2v18H5zM12 9h2.500v20H12z', '#ff9b86') + p('M4 17h24v5H4z', '#f0e3c0') + l('M16 9q0-5 6-5', PAPER2) + c(24, 4, 2.5, '#ffb02e'),
  ALLOY: p('M9 6h14l2 3v17l-2 2H9l-2-2V9z', '#b9d3e6') + p('M9 6h5v22H9l-2-2V9z', '#eef7fc') + p('M7 13h18v7H7z', '#4e88b4') + p('M7 13h7v7H7z', '#79aed4'),
  CHIPS: l('M10 3v26M16 3v26M22 3v26M3 10h26M3 16h26M3 22h26', '#d6b04e') + '<rect x="7" y="7" width="18" height="18" rx="2" fill="#1f7a55"/><rect x="11" y="11" width="10" height="10" fill="#123f2e"/>' + p('M7 9q0-2 2-2h14L7 23z', '#ffffff2e'),
  URANIUM: c(16, 16, 13, '#e8d53a') + p('M16 3a13 13 0 00-9 22.500q-4-14 9-22.500z', '#fff3a0') + c(16, 16, 2.5, '#2a2a1a') + p('M16 12l-4.500-7.500a13 13 0 019 0zM19.500 18l8.800.200a13 13 0 01-4.600 7.700zM12.500 18l-8.800.200a13 13 0 004.600 7.700z', '#2a2a1a'),

  /* -- the state of the country -- */
  money: e(16, 23, 11, 5, '#a87516') + e(16, 20, 11, 5, '#e2a62b') + e(16, 17, 11, 5, '#a87516') + e(16, 13, 11, 5, '#f4c84f') + l('M13 13h6M16 10.500v5', '#a87516', 1.8),
  people: who(10, 11, 1, BLUE, SKIN2) + who(21, 11, 1.25, '#e2703a'),
  support: p('M4 18q8 1 9-7 7 1 8 6l7-3-4 6q-3 7-11 7-6 0-9-9z', '#f4f1e6') + p('M4 18q3 9 9 9 6 0 9-4-9 1-12-5z', '#cfcab6') + l('M22 19q4 3 6 7', '#5c9a4a') + e(26, 21, 1.6, 2.6, '#5c9a4a', '40 26 21'),
  prestige: p('M16 3l4 9 9 1-7 6 2 10-8-5-8 5 2-10-7-6 9-1z', '#f7d264') + p('M16 3v21l8 5-2-10 7-6-9-1z', '#d49a24'),
  soldiers: p('M4 20q0-13 12-13t12 13l2 3H2z', '#6f7d4a') + p('M4 20q0-13 12-13-7 3-7 13z', '#9aa970') + p('M2 23h28v3H2z', '#4d5832'),
  calm: c(16, 16, 11, '#8fb996') + l('M11 18q5 4 10 0', '#2f5a3b') + c(12, 13, 1.5, '#2f5a3b') + c(20, 13, 1.5, '#2f5a3b'),
  grumbling: p('M4 6h24v15H15l-6 6v-6H4z', '#f2d98c') + p('M4 6h24L4 21z', '#fff0bd') + l('M10 14h.1M16 14h.1M22 14h.1', '#8a5f12', 3),
  protest: l('M9 29V12', WOOD, 2.5) + p('M2 3h15v10H2z', PAPER) + l('M5 6h9M5 9.500h6', '#a8322c', 1.6) + `<g transform="translate(8 6)">${fist(0).replace(/#f2c79f/g, '#f2c79f')}</g>` + p('M20 27h9v3h-9z', RED),
  riot: flameAt(23, 17, 1.25) + `<g transform="translate(-4 5)">${fist(0)}</g>` + p('M7 26h10v4H7z', RED2),
  revolt: l('M8 30V3', WOOD, 2.6) + p('M9 4h19l-4 4 5 3-6 3 4 4-7-1-3 4-3-4-5 2z', RED) + p('M9 4h19l-4 4L9 9z', '#f0695d') + c(16, 11, 2.4, INK),

  /* -- the panels and views -- */
  map: p('M4 8l8-3 8 3 8-3v19l-8 3-8-3-8 3z', PAPER) + p('M12 5v19l-8 3V8zM20 8l8-3v19l-8 3z', PAPER2) + l('M8 20q5-9 9-4t8-6', RED),
  country: l('M7 29V3', WOOD, 2.5) + p('M8 4q6-3 10 0t10 0v13q-6 3-10 0T8 17z', RED) + p('M8 8.500q6-3 10 0t10 0v4.500q-6 3-10 0T8 13z', PAPER) + c(7, 3, 1.8, GOLD),
  build: l('M9 29V5M9 6h19M9 6l-4 5', GOLD2, 2.4) + l('M9 11l9-5M24 6v7', GOLD, 1.6) + p('M20 13h8v6h-8z', BRICK) + p('M4 27h12v3H4z', S2) + p('M18 23h11v7H18z', '#c9a477') + p('M18 23h4v7h-4z', '#e6c89c'),
  stocks: p('M3 16h12v12H3z', WOOD) + p('M3 16h12v3H3zM3 25h12v3H3z', '#dba25a') + l('M4 24l10-5', WOOD2, 1.5) + p('M17 16h12v12H17z', '#a86a22') + p('M17 16h12v3H17zM17 25h12v3H17z', '#c98f45') + p('M10 4h12v11H10z', '#c98435') + p('M10 4h12v3H10zM10 12h12v3H10z', '#ecba74'),
  research: p('M12 3h8v2h-1v8l8 13q1 3-2 3H7q-3 0-2-3l8-13V5h-1z', '#d9ecf2') + p('M9.500 20h13l4.500 7q0 2-2 2H7q-2 0-2-2z', '#37a37f') + p('M13 5h2v9L8 26q-1 2 1 3H7q-3 0-2-3l8-13z', '#ffffff99') + c(14, 24, 1.6, '#c4f2df') + c(19, 22, 1.2, '#c4f2df'),
  forces: p('M16 3l11 4v8q0 9-11 14Q5 24 5 15V7z', KHAKI) + p('M16 3v26Q5 24 5 15V7z', '#b3c184') + p('M16 9l2 5 5 .5-4 3 1.500 5L16 20l-4.500 2.500 1.500-5-4-3 5-.5z', GOLD),
  recruit: who(13, 10, 1.2, KHAKI) + p('M7.500 9q0-6 5.500-6t5.500 6z', KHAKI2) + p('M22 17h4v4h4v4h-4v4h-4v-4h-4v-4h4z', '#5fb06a') + p('M22 17h2v12h-2z', '#a6dcab'),
  war: p('M5 4l4 1 14 16-3 3L6 9z', '#dfe7eb') + p('M27 4l-4 1L9 21l3 3L26 9z', '#b3bfc6') + p('M6 21l5 5-4 3-4-4zM26 21l-5 5 4 3 4-4z', WOOD),
  world: globe,
  countries: globe + l('M22 30V15', WOOD, 2) + p('M23 15h8l-2 3 2 3h-8z', RED),
  trade: p('M2 11h8l7 4-3 4-6-1H2z', SKIN) + p('M30 11h-8l-9 5 2 5 5 2 6-5h4z', SKIN2) + p('M0 10h4v9H0z', BLUE) + p('M28 10h4v9h-4z', '#d6453d'),
  council: dome,
  chronicle: p('M5 5q6-2 11 1 5-3 11-1v21q-6-2-11 1-5-3-11-1z', PAPER) + p('M16 6q5-3 11-1v21q-6-2-11 1z', PAPER2) + l('M8 10h5M8 14h5M8 18h4M19 10h5M19 14h5', WOOD2, 1.4),
  goal: l('M8 29V4', WOOD, 2.4) + p('M9 5h18l-4 5 4 5H9z', GOLD) + p('M9 5h9v10H9z', '#fbe08e') + p('M3 27h12v3H3z', GREEN),
  waiting: p('M3 8h26v18H3z', PAPER) + p('M3 8l13 11L29 8z', '#fffaf0') + l('M3 8l13 11L29 8', WOOD, 1.5) + c(26, 8, 5, RED) + l('M26 5.500v3M26 11v.1', '#fff', 1.8),
  notice: p('M16 3q8 1 8 10 0 7 3 10H5q3-3 3-10 0-9 8-10z', GOLD) + p('M16 3Q9 5 11 23H5q3-3 3-10 0-9 8-10z', '#fbe08e') + c(16, 26, 3, GOLD2),

  /* -- what is asked of a unit or a country -- */
  move: p('M3 12h14V5l12 11-12 11v-7H3z', '#5fa8d8') + p('M3 12h14V5l12 11H3z', '#a5d2ee'),
  attack: p('M4 3l5 1 15 17-4 4L5 9z', '#dfe7eb') + p('M4 3l5 1 15 17-2 2z', '#fff') + p('M16 24l8-8 3 3-8 8z', GOLD2) + l('M24 24l5 5', WOOD, 3.2) + p('M3 20l7 2-1 7-3-2-4 2 2-4z', RED),
  strike: c(16, 18, 11, '#8f1f1a') + p('M16 4l3 9 9-3-6 7 7 6-9-1-1 8-5-7-7 5 2-8-8-3 9-2-3-8 7 5z', '#f08a2b') + p('M16 11l2 5 5 0-4 3 2 5-5-3-4 3 1-5-4-3h5z', '#ffe08a'),
  dig: p('M2 21q14-8 28 0v8H2z', '#7a5a34') + p('M2 21q14-8 28 0l-2 1q-12-6-24 0z', '#a98350') + p('M8 14h7v5H8zM17 14h7v5h-7zM12 9h8v5h-8z', '#cbb27a') + p('M8 14h7v2H8zM17 14h7v2h-7zM12 9h8v2h-8z', '#ead9ab'),
  port: c(16, 6, 3.4, S2) + c(16, 6, 1.4, INK) + p('M14.500 9h3v18h-3z', S) + p('M9 12h14v3H9z', S2) + p('M4 17l5 3-2 1q1 6 9 7 8-1 9-7l-2-1 5-3q1 12-12 14Q3 29 4 17z', S2) + p('M4 17l5 3-2 1q1 6 9 7v3Q3 29 4 17z', S),
  mines: l('M16 3v26M3 16h26M7 7l18 18M25 7L7 25', S3, 2.4) + c(16, 16, 9, '#3f474d') + c(13, 13, 3.5, '#79858d') + c(16, 16, 2, RED),
  patrol: p('M16 4a12 12 0 0112 12h3l-5 7-5-7h3a8 8 0 10-8 8v4a12 12 0 010-24z', '#5fa8d8') + p('M16 4a12 12 0 00-10 18q-1-14 10-14z', '#a5d2ee'),
  escort: p('M4 24h15l3-6H2z', S2) + p('M7 12h6v6H7z', S) + p('M18 3l10 4v7q0 6-10 10V3z', KHAKI) + p('M18 3v21Q9 20 9 14V7z', '#b3c184'),
  base: p('M3 28V14L16 5l13 9v14z', KHAKI2) + p('M3 14L16 5l13 9z', KHAKI) + p('M10 28V17h12v11z', INK) + p('M10 17h12v3H10zM10 22h12v2H10z', S2) + l('M16 5V1', S, 1.6),
  carrier: p('M1 18h30l-4 9H6z', '#6d7a82') + p('M1 18h30l-1 2H2z', '#cbd5db') + p('M19 9h6l2 9h-9z', '#8c9aa3') + p('M4 15l8-3 1 3 3 1-3 1H5z', '#dfe7eb') + p('M4 25q6-3 12 0t12 0v4H4z', '#2a6389'),
  aim: c(16, 16, 13, RED) + c(16, 16, 9.5, '#fff') + c(16, 16, 6, RED) + c(16, 16, 2.4, '#fff') + p('M16 3a13 13 0 00-11 20Q6 8 16 3z', '#ffffff40'),
  halt: p('M10 3h12l7 7v12l-7 7H10l-7-7V10z', RED) + p('M10 3h12L3 22V10z', '#ee6a5e') + p('M8 14h16v5H8z', '#fff'),
  talk: p('M2 5h19v13H11l-5 5v-5H2z', '#f4ead0') + p('M12 12h18v12h-3v5l-5-5H12z', '#5fa8d8') + p('M12 12h18L12 22z', '#a5d2ee') + l('M16 17h10M16 20h7', '#1f4f70', 1.5),
  ally: p('M2 10l6-3 8 2 8-2 6 3-4 11-8 5-6-2-6-3z', SKIN) + p('M16 9l-6 5 3 3 4-2 7 7 2-1 4-11-6-3z', SKIN2) + p('M0 9l3-1 4 12-3 1zM32 9l-3-1-4 12 3 1z', BLUE),
  threaten: p('M16 3l14 25H2z', GOLD) + p('M16 3L2 28h8z', '#fbe08e') + p('M14.500 11h3l-.6 9h-1.800z', INK) + c(16, 24, 1.8, INK),
  land: p('M2 20h28v9H2z', '#2a6389') + p('M4 13h18l6 6-3 6H7z', '#6d7a82') + p('M4 13h18l2 2H5z', S) + p('M9 7h5v6H9zM16 8h4v5h-4z', KHAKI) + c(11.5, 5.5, 2, SKIN) + l('M2 25q4-3 7 0t7 0 7 0 7 0', '#bfe0f2', 1.8),
  drop: p('M4 14Q5 3 16 3t12 11q-3-2-6 0-3-2-6 0-3-2-6 0-3-2-6 0z', '#e8dcc0') + p('M10 14Q10 6 16 3 5 3 4 14q3-2 6 0z', '#fff8e4') + l('M4 14l11 9M28 14l-11 9M10 14l5 9M22 14l-5 9', S3, 1) + p('M12 22h8v7h-8z', KHAKI),
  shell: p('M3 26h9l1-4 14-9-3-5-15 9-5 3z', KHAKI2) + p('M12 17l12-9 2 3-13 8z', '#9aa970') + c(9, 25, 4.5, '#3f474d') + c(9, 25, 1.8, S2) + p('M26 5l4-3-1 4 3 1-4 2-1 3-1-4-3-1z', '#ffb02e'),
  supply: p('M6 9h16v19H6z', RED) + p('M6 9h5v19H6z', '#ee6a5e') + p('M10 5h9v4h-9z', RED2) + p('M20 9l7-4 2 3-7 6z', '#b32c25') + l('M9 13l10 11M19 13L9 24', '#fff3', 2) + l('M9 13l10 11M19 13L9 24', '#ffd9d2', 1.6),
  pay: p('M3 9h26v15H3z', '#5fb06a') + p('M3 9h26L3 20z', '#9bd6a2') + c(16, 16.5, 4.5, '#e4f5e4') + l('M16 14v5M14 16.500h4', '#2f6b3a', 1.4),
  spy: p('M3 12h26l-3-2-2-6q-4-2-8 0-4-2-8 0l-2 6z', '#3a4147') + p('M7 10q9 2 18 0l-.6-2H7.600z', RED) + c(10, 19, 4.5, S) + c(22, 19, 4.5, S) + c(10, 19, 2.6, INK) + c(22, 19, 2.6, INK) + l('M14.500 18.500q1.500-1 3 0', S) + p('M9 29q7-6 14 0z', '#6d5a45'),
  law: p('M15 4h2v22h-2z', GOLD2) + p('M9 26h14v3H9z', GOLD) + l('M5 9q11-5 22 0', GOLD, 2.4) + p('M1 18l4-9 4 9q-4 4-8 0zM23 18l4-9 4 9q-4 4-8 0z', '#f4d58a') + p('M1 18h8q-4 4-8 0zM23 18h8q-4 4-8 0z', GOLD2),
  vote: p('M4 14h24v14H4z', '#5b7fa8') + p('M4 14h24v4H4z', '#8fb1d6') + p('M10 15h12v2H10z', INK) + p('M11 3l10 2-2 11h-9z', PAPER) + l('M13 9l2 2 4-4', GREEN2, 2),
  spark: p('M18 2L6 18h8l-2 12 14-18h-8z', '#ffb02e') + p('M18 2L6 18h8z', '#ffe08a'),
  rail: p('M2 20h23q5 0 5-4-2-7-11-8H2z', '#eef3f6') + p('M2 20h23q5 0 5-4H2z', '#3f8fbf') + p('M20 10q5 1 7 5h-7zM5 11h4v4H5zM11 11h4v4h-4z', '#2c4a5e') + l('M1 25h30', S3, 2) + l('M4 28h24', WOOD, 1.6),

  /* -- the units, small -- */
  infantry: who(16, 10, 1.35, KHAKI) + p('M9.500 9.500Q10 3 16 3t6.500 6.500z', KHAKI2) + l('M24 29L27 8', S3, 2.2),
  armour: p('M3 21h26l-3 6H6z', '#3f474d') + p('M4 16h23l3 5H2z', KHAKI2) + p('M9 10h11l2 6H8z', KHAKI) + p('M20 11h11v2H20z', KHAKI2) + [8, 13, 18, 23].map((x) => c(x, 24, 2, S2)).join(''),
  gun: p('M4 24h7l18-15-2-3L9 18z', KHAKI) + p('M9 18L27 6l1 1.500L10 21z', '#b3c184') + c(11, 24, 5, '#3f474d') + c(11, 24, 2, S2),
  airdef: p('M7 27h18v3H7z', S3) + p('M15 17h3v10h-3z', S2) + p('M6 6q0 13 14 14Z', S) + p('M6 6q8 3 14 14Z', '#eef3f6') + l('M13 13l7-6', S2, 1.6) + c(21, 6, 2, RED),
  jet: p('M30 5L19 13 8 12l-4 3 9 4-3 5-4 0-2 2 6 2 2 4 2-2 1-4 5-3 4 8 3-4-1-11z', S2) + p('M30 5L19 13 8 12l-4 3 9 4z', '#dfe7eb'),
  ship: p('M1 19h30l-5 8H6z', '#6d7a82') + p('M1 19h30l-1 2H2z', S) + p('M9 12h11v7H9zM13 7h4v5h-4z', S2) + p('M22 15h6v4h-6z', S3) + l('M15 7V3', S, 1.4) + p('M4 25q6-3 12 0t12 0v4H4z', '#2a6389'),
  sub: p('M2 19q2-5 9-5h11q7 0 8 5-1 5-8 5H11q-7 0-9-5z', '#4d5a63') + p('M2 19q2-5 9-5h11q7 0 8 5z', '#7d8b94') + p('M13 8h6l1 6h-8z', '#5f6d76') + l('M17 8V4h3', S, 1.6),
  drone: p('M14 5h4l1 22h-6z', S) + p('M1 13h30v4H1z', '#dfe7eb') + p('M1 15.500h30V17H1z', S2) + p('M10 25h12v3H10z', S2) + c(16, 7, 1.8, INK),

  /* -- crises -- */
  drought: p('M2 18h28v11H2z', '#c98f4e') + p('M2 18h28v3H2z', '#e6b477') + l('M7 21l3 4-2 4M16 20l-2 5 3 4M25 21l-3 3 2 5', '#6e4417', 1.5) + c(16, 10, 6.5, '#f4a62a') + l('M16 1v1M6 4l1 1M26 4l-1 1M3 11h2M27 11h2', '#f4a62a', 2),
  flood: p('M6 13l10-8 10 8v10H6z', '#c98f4e') + p('M4 13L16 4l12 9-2 1-10-7-10 7z', BRICK) + p('M1 19q4-3 8 0t8 0 7 0 7 0v11H1z', '#3f8fbf') + l('M2 24q4-3 7 0t7 0 7 0 7 0', '#bfe0f2', 1.8),
  strikeAction: works(BRICK, BRICK2) + c(22, 9, 7.5, RED) + l('M19 6l6 6M25 6l-6 6', '#fff', 2.6),
  sickness: c(16, 16, 8, '#8fb84a') + c(13, 13, 3, '#c5e088') + l('M16 3v5M16 24v5M3 16h5M24 16h5M7 7l3 3M22 22l3 3M25 7l-3 3M7 25l3-3', '#5f8a26', 2.4) + c(19, 18, 1.6, '#4e741d') + c(14, 20, 1.3, '#4e741d'),
  refugees: who(9, 13, 1, BRICK, SKIN2) + who(20, 9, 1.25, BLUE2) + p('M24 20h7v9h-7z', WOOD) + l('M25.500 20v-2h4v2', WOOD2, 1.4),
  scandal: p('M5 4h18l4 5v20H5z', PAPER) + p('M23 4l4 5h-4z', PAPER2) + l('M9 11h12M9 15h9', '#8a7c5a', 1.5) + p('M8 19l17-3 1 6-17 3z', RED) + l('M11 22l12-2', '#fff', 1.6),
  coup: dome + p('M14 13h13l3 9H15z', KHAKI2) + p('M14 13h13l1 3H14z', KHAKI) + p('M4 15h12v2H4z', INK),
  hunger: p('M3 16h26q-1 11-13 11T3 16z', '#8a9aa6') + p('M3 16h26l-.4 3H3.400z', '#cfdae1') + p('M8 27h16v2H8z', S3) + l('M9 12L6 4M16 12V3', S, 2.2) + l('M23 12l3-8', WOOD, 2.4),
  blackout: p('M10 21q-5-4-4-10Q8 3 16 3t10 8q1 6-4 10v3H10z', '#6f7780') + p('M10 21q-5-4-4-10Q8 3 16 3 9 7 12 21z', '#9aa3ab') + p('M11 24h10v2H11zM12 27h8v2h-8z', S) + l('M4 28L28 4', RED, 3),
  hacking: p('M3 5h26v18H3z', '#26323a') + p('M5 7h22v14H5z', '#123f2e') + l('M9 11l3 3-3 3M15 17h6', '#7ff0a8', 1.8) + p('M10 25h12v3H10z', S2),
  crash: p('M3 4h26v24H3z', PAPER) + l('M7 9l6 5 4-3 8 12', RED, 2.8) + p('M27 25l-7-1 5-5z', RED) + l('M6 25h10', PAPER2, 1.6),
  leak: p('M5 10h9v18H5z', S2) + p('M5 10h3v18H5z', S) + p('M14 13h9q4 0 4 4h-4q0-1-1-1h-8z', S2) + p('M25 20q5 6 0 9-5-3 0-9z', '#2c3034'),

  /* -- national projects -- */
  p_rail: p('M2 25h28v2H2z', '#7d6a4a') + p('M2 10h14q10 1 14 10l-2 4H2z', '#e9eef1') + p('M2 18h27.500l.5 2-2 4H2z', '#c9343c') + p('M18 12q6 1 8.500 5H18z', '#2f4a5e') + p('M4 12h3v4H4zM9 12h3v4H9z', '#2f4a5e') + p('M2 10h14l3 .5H2z', '#fff'), p_canal: p('M3 4h9v25H3zM20 4h9v25h-9z', '#b89a63') + p('M3 4h9v3H3zM20 4h9v3h-9z', '#e2cb98') + p('M12 4h8v25h-8z', BLUE) + l('M13 9h6M13 15h6M13 21h6', '#bfe0f2', 1.5) + p('M13 12h6v7l-3 3-3-3z', RED),
  p_capital: p('M3 28V15h6v13zM23 28V12h6v16z', '#8fa7b5') + p('M10 28V9l6-6 6 6v19z', '#dbe5ea') + p('M10 28V9l6-6v25z', '#fff') + p('M13 13h2v3h-2zM17 13h2v3h-2zM13 19h2v3h-2zM17 19h2v3h-2z', '#3b6a86') + p('M1 28h30v2H1z', GREEN),
  p_dam: p('M2 5h28l-4 23H6z', '#b8bfc3') + p('M2 5h28l-1 4H3z', '#e6ebee') + p('M9 11h4v17H9zM19 11h4v17h-4z', '#5fa8d8') + p('M9 11h1.500v17H9zM19 11h1.500v17H19z', '#c9eaff') + p('M3 26q6-3 13 0t13 0v4H3z', BLUE2),
  p_solar: c(24, 8, 5, '#f4a62a') + c(23, 7, 2, '#ffe08a') + p('M5 14h18l5 11H2z', '#28527a') + p('M5 14h9l-1 11H2z', '#3f78ab') + l('M4 19.500h22M11 14l-2 11M17.500 14l2 11', '#cfe3f3', 1.2) + p('M14 25h3v4h-3z', S3),
  p_nuclear: p('M5 28q4-10 1-19h11q-3 9 1 19z', '#dbe5ea') + p('M5 28q4-10 1-19h4q2 9-1 19z', '#fff') + p('M20 28q2-6 1-11h7q-1 5 1 11z', '#b8c4cb') + p('M6 7q-2-4 3-5 5-1 5 2 4-1 4 2 0 2-2 2z', '#e9edef') + p('M2 28h28v2H2z', GREEN2),
  p_chips: p('M16 3a13 13 0 1 0 .01 0z', '#8a94c8') + p('M16 5a11 11 0 1 0 .01 0z', '#b9a7e0') + p('M10 9h5v5h-5zM17 9h5v5h-5zM10 16h5v5h-5zM17 16h5v5h-5z', '#5b6bb5') + p('M10 9h5v1.500h-5zM17 9h5v1.500h-5zM10 16h5v1.500h-5zM17 16h5v1.500h-5z', '#e6defa') + p('M14 25h4v2h-4z', '#5b6bb5'), p_space: p('M16 2q7 6 6 17H10Q9 8 16 2z', '#eef3f6') + p('M16 2Q9 8 10 19h3Q12 9 16 2z', '#fff') + p('M10 13l-5 8 5-1zM22 13l5 8-5-1z', RED) + c(16, 11, 2.4, BLUE) + flameAt(16, 25, 0.62),
  p_fair: l('M16 16L8 29M16 16l8 13', S2, 2) + c(16, 14, 11, 'none') + `<circle cx="16" cy="14" r="10" fill="none" stroke="${GOLD}" stroke-width="2"/>` + l('M16 4v20M6 14h20M9 7l14 14M23 7L9 21', PAPER2, 1.1) + [[16, 4], [26, 14], [6, 14], [23, 7], [9, 7], [9, 21], [23, 21], [16, 24]].map(([x, y], i) => c(x, y, 2.3, [RED, BLUE, GREEN, GOLD2][i % 4])).join(''),
  p_fund: p('M4 12L16 4l12 8z', GOLD) + p('M4 12L16 4v8z', '#fbe08e') + p('M6 13h4v11H6zM14 13h4v11h-4zM22 13h4v11h-4z', PAPER) + p('M3 24h26v4H3z', GOLD2),
  p_school: p('M16 5l15 7-15 7L1 12z', '#39465a') + p('M16 5L1 12l15 0z', '#5d6f8a') + p('M8 16v7q8 5 16 0v-7l-8 4z', '#2a3444') + l('M28 13v9', GOLD, 1.8) + c(28, 23.5, 2, GOLD),
  p_health: p('M5 9h22v18H5z', '#f4f1e6') + p('M5 9h22v3H5z', '#fff') + p('M12 5h8v4h-2V7h-4v2h-2z', S2) + p('M14 13h4v4h4v4h-4v4h-4v-4h-4v-4h4z', RED),
  p_homes: p('M3 28V13h11v15z', '#d08a58') + p('M3 13h4v15H3z', '#eab088') + p('M16 28V6h13v22z', '#c9d3d8') + p('M16 6h4v22h-4z', '#eef3f6') + p('M6 16h2v3H6zM10 16h2v3h-2zM6 22h2v3H6zM10 22h2v3h-2zM19 10h2.500v3H19zM24 10h2.500v3H24zM19 16h2.500v3H19zM24 16h2.500v3H24zM19 22h2.500v3H19zM24 22h2.500v3H24z', '#3b5a70') + p('M1 28h30v2H1z', GREEN),
  p_land: p('M2 14q14-7 28 0v15H2z', '#7aa648') + p('M2 14q14-7 28 0l-3 2Q15 11 4 17z', '#a7cd6f') + l('M10 14L5 29M16 12v17M22 14l5 15', '#4e741d', 1.8) + p('M3 5h8v7H3z', '#e6c89c') + p('M2 6l5-4 5 4z', BRICK),
  p_moon: c(16, 15, 13, '#c4ccd2') + p('M16 2a13 13 0 000 26q-7-13 0-26z', '#e6ebee') + c(22, 9, 2.6, '#9ba7af') + c(11, 8, 1.8, '#b3bdc4') + c(24, 16, 1.6, '#9ba7af') + p('M2 24q14-6 28 0v6H2z', '#8c9aa3') + p('M9 25a7 7 0 0114 0z', '#f4f1e6') + p('M9 25a7 7 0 017-7q-4 3-4 7z', '#fff') + p('M14 21h4v4h-4z', BLUE) + l('M25 24v-8', S3, 1.4) + p('M25 15h5v4h-5z', RED),
  p_fusion: c(16, 16, 13, '#39465a') + c(16, 16, 10, '#1d2733') + `<circle cx="16" cy="16" r="7" fill="none" stroke="#c85bd8" stroke-width="4"/><circle cx="16" cy="16" r="7" fill="none" stroke="#ffd9ff" stroke-width="1.6"/>` + c(16, 16, 2.6, '#ffe08a') + l('M16 2v5M16 25v5M2 16h5M25 16h5M6 6l3.500 3.500M26 26l-3.500-3.500M26 6l-3.500 3.500M6 26l3.500-3.500', S, 2.4),
  p_cure: p('M12 3h8v3h-1v6l7 13q1 4-3 4H9q-4 0-3-4l7-13V6h-1z', '#dbe9ee') + p('M10 18h12l4 7q1 4-3 4H9q-4 0-3-4z', '#5fb36a') + p('M10 18h12l1.500 2.500h-15z', '#a5dfab') + p('M14.500 20h3v2.500H20v3h-2.500V28h-3v-2.500H12v-3h2.500z', '#fff') + p('M13 6h2v6l-4 7H9.500l3.500-7z', '#ffffff90'),
  p_port: p('M2 21h28v8H2z', BLUE2) + p('M2 21h28v2H2z', BLUE) + p('M12 17h18l-3 7H14z', '#2f3b46') + p('M16 12h4v5h-4zM20.500 12h4v5h-4z', RED) + p('M16 12h2v5h-2z', '#f07a6a') + p('M18 7h4v5h-4z', GOLD) + p('M25 11h4v6h-4z', PAPER) + l('M5 28V4M5 5h12M5 9l6-4M17 5v3M2.500 28h6', S2, 2.2) + c(5, 4, 1.6, GOLD),
  p_rocket: flameAt(16, 27, 0.55) + p('M16 1q6 6 5 16l-1 5h-8l-1-5Q10 7 16 1z', '#eef3f6') + p('M16 1q6 6 5 16l-1 5h-3q2-12-1-21z', '#b8c4cb') + p('M16 1q3 3 4 6h-8q1-3 4-6z', RED) + c(16, 12, 2.4, BLUE2) + c(15.500, 11.500, 1, '#bfe0f2') + p('M11 15l-5 7v4l6-4zM21 15l5 7v4l-6-4z', RED2),
};
export type PaintedName = keyof typeof ART;
