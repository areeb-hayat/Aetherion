# Aetherion — Design Spec ("Calm Brutal")

> Map look and corners have since changed: square corners, contour paper map. See docs/HANDOVER.md section 3, which wins.

Approved by the owner. A neobrutalist, game-y look that stays easy on the eyes because the game is information-dense. Two themes: **Day** (warm parchment) and **Night** (neutral true dark, no brown tint). Same shapes in both; only the tints change.

All values live in `codebase/src/config/tokens.ts` and are injected as CSS variables by `cssVars.ts`. **No component hard-codes a hex, radius, shadow or duration.** Add a token, then use it. Theme switch = a `data-theme="day|night"` attribute that swaps the variable set.

## 1. Principles
1. **Loudness is rationed.** Heavy outline + offset shadow only on *containers* (panels, cards, dossiers) and *the one main action per panel*. Rows inside are flat: 1px hairline dividers, no outlines, no shadows.
2. **Colour means something, never decoration.** teal = good/allied/healthy; brick = war/negative/danger; blue = info/friendly unit; ochre = the main action and highlights; grey = neutral.
3. **Dense but legible.** Names in plain text; numbers in monospace, right-aligned; status as small tinted chips; at most 3 type sizes per panel.
4. **Readable armies.** Units are small flat tokens with a 2px outline and a NATO-style echelon mark (I, II, III, X, XX, XXX…). Friendly = blue, hostile = brick, allied = teal, neutral = grey. Shape and mark are identical in both themes.
5. **Quiet motion.** 120–160ms ease on hover/press/open only. No glow, no pulsing, no parallax. Respect `prefers-reduced-motion`.
6. **Diplomacy is paper.** Treaties, talks and trade offers render as dossier cards (header strip, clauses as rows, a signature/stamp area with SIGNED / REFUSED / PENDING stamps). Everything else is the panel style above.

## 2. Tokens

| Token | Day | Night |
|---|---|---|
| `--page` (map surround, scrim base) | `#ece4d2` | `#050505` |
| `--panel` | `#f6f0e1` | `#0e0e0e` |
| `--header` (panel title bar, footer bar) | `#e8dfc8` | `#171717` |
| `--ink` (text, strong outline) | `#2b2622` | `#ececec` |
| `--muted` (secondary text) | `#6d6252` | `#8a8a8a` |
| `--hair` (row divider) | `#d3c8ae` | `#222222` |
| `--shadow` (offset shadow colour) | `rgba(43,38,34,.85)` | `#2b2b2b` |
| `--action` (main button fill) | `#d9a23b` | `#f0b93a` |
| `--on-action` (text on action) | `#2b2622` | `#050505` |
| `--good` | `#3f8f86` | `#4cc2a8` |
| `--war` | `#c0563b` | `#ef6b52` |
| `--info` | `#4a78a8` | `#6ea8e0` |
| chip good bg / text | `#cfe6df` / `#1f5f56` | `#0d3b33` / `#8fe3d0` |
| chip info bg / text | `#d8e4f0` / `#2c5680` | `#12304d` / `#a9cdf2` |
| chip war bg / text | `#f2d6cc` / `#8a3a24` | `#4a1a12` / `#f6b3a2` |
| chip neutral bg / text | `#e9e1cc` / `#6d6252` | `#1e1e1e` / `#8a8a8a` |

Shape: `--radius: 4px` day, `3px` night (chips/tokens 2–3px); container outline `2px solid var(--ink)`; container shadow `4px 4px 0 var(--shadow)` (cards 3px); button shadow `2px 2px 0` (night: `var(--ink)`); row dividers `1px var(--hair)`; progress bars 8px high, 2px outline, flat fill.

Type: a sturdy UI sans for text; the existing mono for numbers and codes; a serif only for dossier titles. Sizes: 11 (labels/chips), 12 (rows), 14 (panel titles), 18+ (screen titles). Sentence case; small-caps labels only at 10px.

Spacing: 4px base; row padding 5×10; panel header 6×10; gap between panels 12.

## 3. Components (build once, reuse everywhere)
`Panel` (header, body, footer) · `Row` (name, chip, number) · `Chip` · `Button` (primary = ochre, secondary = outline only, danger = brick) · `UnitToken` (echelon, nation tint, strength %) · `StackBadge` (count over map) · `Meter` (supply, morale, stability, exhaustion) · `Dossier` (diplomacy paper card) · `Stamp` · `Tabs` (flat, underline = 2px ink) · `Tooltip` (panel style) · `Toast` (panel style, severity chip) · `Modal` (panel on a 60% scrim) · `Table` (rows, sortable header) · `Slider` (square thumb) · `Toggle`.

## 4. Map overlay rules
Province fills stay muted; borders thin and neutral; nation colours are the existing palette de-saturated 15% so unit tokens (saturated, outlined) always sit on top and stay readable. Selected thing = 2px ink outline plus offset shadow, never a glow.

## 5. Open-source we may use (check licence and maintenance first)
`milsymbol` (NATO APP-6 SVG symbols, for unit icons), `@xyflow/react` (alliance and relations graph), `framer-motion` (the quiet motion), Radix primitives (accessible menus, dialogs, tooltips). Study only, do not copy: Athena Crisis (`nkzw-tech/athena-crisis`). Arwes and SCIFICN are sci-fi styled and do not fit this language except possibly on intel and orbit views.
