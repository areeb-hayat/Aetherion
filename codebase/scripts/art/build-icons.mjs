/**
 * The signs of the interface (src/ui/icons/art.ts): one family, solid shapes in the ink of the page, nothing painted. Everyday things come from
 * Material Design Icons (Pictogrammers, Apache 2.0) and Material Symbols (Google, Apache 2.0), arms and trades from game-icons.net (CC BY 3.0,
 * by Lorc, Delapouite and others). Run: node scripts/art/build-icons.mjs
 */
import fs from 'node:fs';
const set = (n) => JSON.parse(fs.readFileSync(`node_modules/@iconify-json/${n}/icons.json`, 'utf8'));
const SETS = { mdi: set('mdi'), ms: set('material-symbols'), gi: set('game-icons') };
/** One sign for each thing that stands or is made in the world, no two alike (config/signs says which is whose): b_ buildings and bases, r_ the works on a raw resource, u_ units, l_ roads, s_ a province's own works, k_ kits, d_ missiles.
 *  "a@b": a with b at its corner; "a_b": a over b; "cart:Fe": a mine's cart with the metal's own letters. */
const THINGS = `
b_TRN03 gi:arch-bridge|b_TRN04 mdi:tunnel|b_TRN06 gi:wooden-crate|b_SEA01 gi:offshore-platform|b_SEA02 mdi:wind-turbine_mdi:waves|b_SEA03 gi:fishing-boat
b_PWR01 mdi:factory@mdi:fire|b_PWR07 mdi:gas-burner|b_PWR08 gi:oil-drum|b_PWR02 gi:nuclear-plant|b_PWR03 mdi:solar-panel-large|b_PWR04 mdi:wind-turbine|b_PWR05 mdi:hydro-power
b_PWR06 gi:refinery|b_MIL03 mdi:silo@gi:rocket|b_MIL04 gi:missile-launcher|b_MIL07 gi:energy-shield|b_MIL08 gi:lightning-dome|b_MIL09 gi:barbed-wire
b_MIL10 gi:bunker|b_MIL11 gi:block-house|b_MIL06 gi:heavy-bullets|b_MIL05 gi:radar-dish|b_IND01 gi:foundry-bucket|b_IND02 gi:furnace
b_IND03 gi:circuitry|b_IND04 mdi:factory@gi:dynamite|b_IND05 mdi:factory@gi:rocket|b_IND06 mdi:factory@mdi:airplane|b_IND07 gi:cargo-crane@mdi:ferry|b_IND08 mdi:factory@gi:battle-tank
b_CIV01 mdi:hospital-building|b_CIV02 gi:graduate-cap|b_CIV03 gi:camping-tent|b_SOC01 gi:huts-village|b_SOC02 mdi:home-city|b_SOC03 gi:hut
b_SOC04 mdi:city|b_GOV01 gi:capitol|b_GOV02 gi:indian-palace|b_GOV03 mdi:police-station|b_GOV04 gi:window-bars|b_GOV05 gi:bank
b_GOV06 gi:lock-spy|b_LIF01 gi:teacher|b_LIF02 mdi:store|b_LIF03 mdi:stadium|b_LIF04 gi:prayer|b_LIF05 gi:control-tower
b_NXT01 mdi:white-balance-sunny@mdi:atom|b_NXT02 gi:habitat-dome|b_NXT03 mdi:train-variant|b_NXT04 gi:greenhouse|b_NXT05 mdi:space-station|b_NXT06 gi:server-rack
b_NXT07 mdi:quadcopter@mdi:map-marker|b_NXT08 mdi:hydrogen-station|b_NXT09 mdi:molecule-co2|b_NXT10 mdi:satellite-uplink|b_AIR_BASE mdi:airplane-takeoff|b_NAVAL_YARD mdi:anchor_mdi:waves
b_CIV04 mdi:fire-truck|b_CIV05 mdi:shield-home|b_CIV06 mdi:water-pump|b_CIV07 mdi:hammer-wrench|b_CIV08 gi:pill|b_CIV09 mdi:water-sync|b_CIV10 mdi:wall_mdi:waves|b_SOC05 mdi:office-building-marker|b_SOC06 mdi:subway-variant
b_GOV07 gi:gavel|b_GOV08 mdi:broadcast|b_GOV09 mdi:translate|b_GOV10 mdi:finance|b_GOV11 mdi:passport|b_GOV12 gi:spy|b_LIF06 mdi:soccer|b_LIF07 gi:candle-flame|b_LIF08 gi:obelisk
b_MIL12 gi:guards|b_MIL13 gi:underground-cave|b_MIL14 gi:rank-3|b_MIL15 gi:target-dummy|b_MIL17 gi:sergeant|b_MIL18 gi:chemical-tank|b_MIL19 gi:nuclear-bomb|clock mdi:timer-sand|faith mdi:hands-pray|b_MIL16 gi:laser-turret|b_IND09 mdi:ruler-square-compass|b_IND10 gi:fertilizer-bag|b_IND11 mdi:robot
b_TRN07 gi:granary|b_TRN08 mdi:forklift|b_PWR09 mdi:battery-high|b_NXT12 mdi:microscope
b_ACADEMY gi:barracks-tent|r_wheat gi:wheat|r_rice gi:bowl-of-rice|r_maize gi:corn|r_livestock mdi:cow|r_fish gi:fishing-net
r_sugar gi:sugar-cane|r_phosphate cart:P|r_tea mdi:tea|r_coffee gi:coffee-beans|r_cocoa gi:chocolate-bar|r_cotton gi:cotton-flower
r_iron cart:Fe|r_bauxite cart:Al|r_nickel cart:Ni|r_zinc cart:Zn|r_tin cart:Sn
r_timber gi:circular-sawblade|r_rubber mdi:tire|r_rare_earths cart:Nd|r_lithium cart:Li|r_cobalt cart:Co|r_titanium cart:Ti
r_oil gi:oil-pump|r_gas mdi:gas-cylinder|r_coal gi:coal-wagon|r_uranium cart:U|r_gold gi:gold-nuggets|r_gems gi:gems
u_INFANTRY gi:ak47|u_MECHANISED gi:apc|u_ARMOURED gi:battle-tank|u_ARTILLERY gi:field-gun|u_AIRBORNE gi:parachute|u_SPECIAL_FORCES gi:night-vision
u_SUPPORT mdi:truck|u_FIGHTER gi:jet-fighter|u_STRIKE gi:bombing-run|u_BOMBER mdi:airplane@gi:falling-bomb|u_AEW mdi:airplane@mdi:radar|u_TANKER mdi:airplane@mdi:gas-station
u_HELICOPTER gi:helicopter|u_TRANSPORT mdi:airplane@gi:wooden-crate|u_CARRIER gi:carrier|u_DESTROYER gi:battleship|u_FRIGATE mdi:ferry|u_SUBMARINE gi:submarine
u_AMPHIBIOUS mdi:ferry@gi:battle-tank|u_AUXILIARY gi:cargo-ship|u_SAM_LONG gi:missile-launcher@mdi:airplane|u_SAM_MEDIUM gi:missile-pod|u_BALLISTIC gi:rocket-flight|u_CRUISE gi:incoming-rocket
u_COASTAL gi:missile-launcher@mdi:ferry|u_DRONE_ISR mdi:quadcopter@mdi:eye|u_DRONE_STRIKE mdi:quadcopter@mdi:target|u_RECON_SAT gi:satellite|u_SIGINT_AIRCRAFT mdi:airplane@mdi:ear-hearing|u_RECON_TEAM gi:binoculars
u_COMSAT gi:satellite-communication|u_ASAT gi:defense-satellite|l_1 mdi:road|l_2 mdi:highway|l_3 gi:rail-road|l_4 gi:river
l_way gi:suspension-bridge|s_infrastructure gi:steam-locomotive|s_industry mdi:robot-industrial|s_special gi:modern-city|s_port gi:harbor-dock|s_fortification gi:defensive-wall
s_airfield mdi:airport|k_RIFLES gi:lee-enfield|k_SMART_RIFLES gi:laser-sparks|k_ANTI_TANK gi:battle-tank@mdi:close-thick|k_BODY_ARMOUR gi:kevlar-vest|k_SQUAD_DRONES mdi:drone
k_INF04 gi:mortar|k_INF03 mdi:parachute|k_INF02 gi:night-vision@mdi:cog|k_FUT04 gi:robot-golem|d_ANTI_SHIP gi:rocket@mdi:ferry|d_FAST_CRUISE gi:supersonic-arrow
d_GLIDER gi:supersonic-bullet|d_SRBM gi:rocket-thruster|d_MRBM gi:missile-swarm@mdi:numeric-2|d_IRBM gi:missile-swarm@mdi:numeric-3|d_CRUISE gi:rocket@mdi:target|d_INTERCEPTOR mdi:shield@mdi:rocket-launch|d_bomb mdi:nuke
`;
const PICK = `
war mdi:sword-cross|envoy mdi:briefcase-account|pledge mdi:shield-check|denounce mdi:bullhorn|sanction mdi:cash-remove|embargo mdi:package-variant-closed-remove|armsStop mdi:pistol|borderShut mdi:boom-gate|borderOpen mdi:boom-gate-up
skyShut mdi:airplane-off|smugglers mdi:incognito|tiesCut mdi:link-variant-off|tiesBack mdi:link-variant|ambush mdi:crosshairs-question|gift mdi:gift|aid mdi:hospital-box|exchange mdi:swap-horizontal-bold|summit gi:round-table|shareIntel mdi:file-eye
recognise mdi:flag-plus|askHelp mdi:lifebuoy|pact mdi:file-sign|passage mdi:road-variant|asylum mdi:home-account|cuffs mdi:handcuffs|expel mdi:account-arrow-right|showForce gi:tank|police mdi:police-badge|guard mdi:shield-account
camera mdi:cctv|siren mdi:alarm-light|apc gi:apc|growth mdi:chart-line|debt mdi:file-percent|fear mdi:account-alert|machines mdi:cogs|shopping mdi:cart|missile gi:missile-swarm|cruise gi:rocket
OIL mdi:barrel|FOOD mdi:barley|POWER mdi:fire|AMMO gi:bullets|STEEL gi:i-beam|METAL mdi:pickaxe|RARE mdi:diamond-stone|BLAST gi:dynamite|ALLOY gi:metal-bar|CHIPS mdi:chip|URANIUM mdi:radioactive
money mdi:cash-multiple|people mdi:account-group|support mdi:thumb-up|prestige mdi:star|soldiers gi:brodie-helmet|calm mdi:bird|grumbling mdi:account-voice|protest mdi:bullhorn-variant|riot gi:molotov|revolt gi:fist
volt mdi:lightning-bolt|map mdi:map|country mdi:flag|build mdi:crane|stocks mdi:warehouse|research mdi:flask|forces mdi:chevron-triple-up|recruit mdi:account-plus|world mdi:earth|countries mdi:flag-variant|trade mdi:handshake|council mdi:bank|chronicle mdi:book-open-page-variant|goal mdi:trophy|waiting mdi:email|notice mdi:bell
move mdi:arrow-right-bold|attack mdi:target|strike gi:falling-bomb|dig mdi:shovel|port mdi:anchor|mines mdi:mine|patrol mdi:radar|escort mdi:shield-half-full|base mdi:tent|carrier gi:carrier|aim mdi:crosshairs-gps|halt mdi:hand-back-left|talk mdi:forum
ally mdi:account-multiple-check|threaten mdi:alert|land mdi:image-filter-hdr|drop mdi:parachute|shell gi:artillery-shell|supply mdi:truck|pay mdi:cash|spy mdi:eye|law mdi:scale-balance|vote mdi:vote|spark mdi:flash|rail mdi:train
infantry gi:rifle|armour gi:battle-tank|gun gi:field-gun|airdef gi:missile-launcher|jet gi:jet-fighter|ship gi:battleship|sub mdi:submarine|drone mdi:quadcopter
drought mdi:weather-sunny-alert|flood mdi:home-flood|strikeAction mdi:account-cancel|sickness mdi:virus|storm mdi:weather-hurricane|wildfire mdi:fire-alert|blizzard mdi:weather-snowy-heavy|quake gi:earth-crack|slide gi:falling-rocks|volcano mdi:volcano|winter mdi:snowflake|spring mdi:flower|summer mdi:sun-wireless|autumn mdi:leaf|rains mdi:weather-pouring|dry mdi:sun-thermometer|refugees mdi:walk|scandal mdi:newspaper-variant|coup mdi:chess-king|hunger mdi:bowl-mix|blackout mdi:lightbulb-off|hacking mdi:bug|crash mdi:chart-line-variant|leak mdi:file-alert
influence mdi:account-tie-voice|p_rail mdi:train@mdi:fast-forward|p_capital gi:flying-flag|p_dam gi:dam|p_solar mdi:solar-power|p_nuclear mdi:lightning-bolt@mdi:radioactive|p_chips mdi:memory|p_fair mdi:ferris-wheel|p_fund mdi:safe|p_school mdi:book-education|p_health mdi:stethoscope|p_homes mdi:home-group|p_land mdi:sprout|p_moon mdi:moon-waning-crescent|p_fusion mdi:atom|p_cure mdi:needle|p_port gi:lighthouse|p_rocket mdi:rocket-launch|p_wonder mdi:pillar|p_canal mdi:waves
warm mdi:hand-heart|sanctionOff mdi:cash-check|embargoOff mdi:package-variant|armsAllow mdi:ammunition|skyOpen mdi:airplane|unrecognise mdi:flag-remove
${THINGS}`.trim().split(/[|\n]/).filter((s) => s.trim()).map((s) => s.trim().split(' '));
const miss = [];
function one(ref, box = 32, x = 0, y = 0) {
  const [s, id] = ref.split(':'), S = SETS[s], hit = S.icons[id] ?? (S.aliases?.[id] && S.icons[S.aliases[id].parent]); if (!hit) { miss.push(ref); return ''; }
  const w = hit.width ?? S.width ?? (s === 'gi' ? 512 : 24), pad = s === 'gi' ? box * 0.05 : 0, n = (v) => +v.toFixed(3); // the solid arms are a little heavy at the same size, so they get air
  return `<g transform="${x + pad || y + pad ? `translate(${n(x + pad)} ${n(y + pad)})` : ''}scale(${+((box - 2 * pad) / w).toFixed(5)})">${hit.body.replaceAll("'", '&#39;')}</g>`;
}
function sign(name, ref) {
  if (ref.startsWith('cart:')) return `<text x="16" y="14.5" text-anchor="middle" font-weight="700" font-size="${ref.length > 6 ? 16 : 18}" fill="currentColor">${ref.slice(5)}</text><path fill="currentColor" d="M2 17h28l-4 9H6zM10 27.2a2.4 2.4 0 1 1 0 4.8a2.4 2.4 0 0 1 0-4.8M22 27.2a2.4 2.4 0 1 1 0 4.8a2.4 2.4 0 0 1 0-4.8"/>`;
  if (ref.includes('_')) { const [a, b] = ref.split('_'); return one(a, 24, 4, 0) + one(b, 20, 6, 14); }
  if (ref.includes('@')) { const [a, b] = ref.split('@'); return `<mask id="cut-${name}"><rect width="32" height="32" fill="#fff"/><circle cx="23" cy="23" r="11" fill="#000"/></mask><g mask="url(#cut-${name})">${one(a, 26)}</g>${one(b, 18, 14, 14)}`; }
  return one(ref);
}
const out = PICK.map(([name, ref]) => `  ${name}: '${sign(name, ref)}',`);
if (miss.length) { console.error('not found:', miss.join(', ')); process.exit(1); }
fs.writeFileSync('src/ui/icons/art.ts', `/** GENERATED by scripts/art/build-icons.mjs: the signs of the interface, solid shapes in the colour of the words beside them, on a 32 grid. Sources and licences there and in the credits. */\nexport const ART = {\n${out.join('\n')}\n} as const satisfies Record<string, string>;\nexport type PaintedName = keyof typeof ART;\n`);
console.log(out.length, 'icons');
