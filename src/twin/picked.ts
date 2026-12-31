// A day, a time, a color or files as HTML: the browser's own element. It has the press, the keys, the parts of a date that somebody types,
// and the calendar, the wheel or the window that a device opens for it. But every browser shows something else in there. So one only sees it
// where somebody types, and otherwise what lies on it: the hint, or what is chosen, and a sign at the end.
import type { Picks } from "#bones/tree";
import { type Part, typedIn } from "#engine/given";
import type { Cell } from "#engine/page";
import { type Color, SIGN, signFor, SWATCH } from "#skin/skin";
import { css } from "#twin/color";
import { offOf } from "#twin/off";

const px = (size: number): string => `${size}px`;

/** Those of them in which somebody can type. */
export const TYPED = ":is([type=date],[type=time])";
/** All others are only for a press, and nobody has a cursor in there. */
export const CHOSEN = ":is([type=color],[type=file])";
/** Whether it's one of these. HTML knows no way to wait for them. */
export const isPressed = (picks: Picks | undefined): boolean =>
  picks === "color" || picks === "file";
/**
 * What stands in the element of a color as long as nobody has chosen one. A browser knows no empty one, and would take black for that. Then
 * nobody could choose black first, because that's no change, and no code would hear of it. This is a gray that nobody looks for.
 */
export const NO_COLOR = "#807f7f";
/** A color goes into the HTML as it is, and any server can have sent it. So it has to be one. */
export const colorIn = (value: string): string | undefined =>
  /^#[\da-f]{6}$/i.test(value) ? value : undefined;

/**
 * What one reads on such an element, as a word in its `data-reads`: the hint, or the browser's own words. That's so for a day until the page
 * runs, because no build knows how the reader writes one. Without either, one reads what is chosen. And by the attribute itself, one finds
 * all of these elements, whatever their `type` is by now.
 */
const NATIVE = "[data-reads]";
export const HINTS = "hint";
export const OWNS = "own";
/** A page that runs says "our" before that. It knows what somebody has chosen, and until then, the hint would still lie on that. */
export const OUR = "our";
export const readsAt = ({ picks }: Cell, value: string): string | undefined =>
  picks === "color" ? (colorIn(value) ? "" : HINTS) : picks && (value === "" ? HINTS : OWNS);
/** What lies on the element, with the hint as HTML has it. */
export function readHtml(part: Part, cell: Cell, hint: string): string {
  const value = typedIn(cell, part.given[cell.at]);
  const reads = readsAt(cell, value);
  const [words, style = ""] =
    reads === ""
      ? [value, ` style="--c:${value}"`]
      : [reads === HINTS ? hint.replaceAll(/[\r\n]/g, "") : ""];
  return `<i class="p" aria-hidden="true"${style}><span>${words}</span></i>`;
}

/** Then the browser shows its own words: it has filled them in, somebody has chosen them before the page runs, or nobody has any others. */
export const ITS_OWN = `:is(:autofill,[data-reads~=${OWNS}],:user-valid[data-reads=${HINTS}])`;
/**
 * With the ink as a shadow, one sees the words, but no sign that a browser has beside them. The part in which somebody types keeps the colors
 * that the browser gives it.
 */
const showing = (own: string): string =>
  `${own}{opacity:1;text-shadow:0 0 0 var(--ink)}${own}+.p>span{visibility:hidden}`;
/**
 * What holds for all of them. Whatever a browser puts into its element, that's as high as a line of words. A color has a height of its own
 * in there, so nobody could press the lower part of its field.
 */
export const PICKED: readonly string[] = [
  `.qd ${NATIVE}{contain:size;height:auto;opacity:0;color:transparent;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}`,
  // One sees the ring around it. Nobody types there, so it has nothing else to show. What a browser says of files, such as "No file chosen",
  // would come back in somebody's own colors, so it has no size.
  `.qd ${CHOSEN}:focus{opacity:1}`,
  ".qd .in[type=file]{font-size:0}",
  ".qd ::-webkit-calendar-picker-indicator,.qd ::-webkit-color-swatch-wrapper{display:none}",
  ".qd ::-moz-color-swatch,.qd ::file-selector-button{display:none}",
  ".qd ::-webkit-date-and-time-value{margin:0;text-align:start}",
  // It lies on all of the element, and takes no room itself. Nothing needs a `position` for that, by which a browser would draw it after its
  // neighbors.
  ".qd .p{flex:none;width:0;min-width:100%;margin-left:-100%;border-radius:inherit;display:flex;align-items:center;pointer-events:none}",
  ".qd .p>span{flex:1 1 0%;min-width:0;overflow-x:clip;white-space:pre;font-size:calc(1em*var(--hint,1))}",
  `.qd .p::after{content:"${SIGN.says}";flex:none;width:${px(SIGN.wide)};display:flex;justify-content:center}`,
  `.qd [type=file]+.p::after{content:"${signFor("file")}"}`,
  // Somebody types into the parts of a day on a computer. A phone has none, so there our words stay. A tablet can have some that nobody uses,
  // and one doesn't see those either. When the focus goes, Safari only looks anew at what goes by the box around it.
  `@media(hover:hover){${showing(`.qd :focus-within>${TYPED}`)}}`,
  showing(`.qd ${TYPED}${ITS_OWN}`),
  // Of what it fills in, a browser says the color itself.
  `.qd ${TYPED}:autofill{-webkit-text-fill-color:transparent}`,
];
/**
 * For a single one of them. `font` says how its letters look. The room at both sides belongs to what stands there: with a padding, all of it
 * would make its box wider where that is as wide as its content.
 */
export function ownRules(me: string, cell: Cell, font: string): string {
  const { padY, padX } = cell.look;
  const { size, gap } = SWATCH;
  const isColor = cell.picks === "color";
  const round = `;content:"";width:${px(size)};height:${px(size)};border-radius:50%`;
  return [
    `${me}>.p{padding:${px(padY)} 0;gap:${px(isColor ? gap : SIGN.gap)};${font}}`,
    `${me}>.p>span{margin-left:${px(padX)}}`,
    `${me}>.p::after{margin-right:${px(padX)}${isColor ? round : ""}}`,
  ].join("");
}
/** Safari only draws a ring around a day when we ask for one. Where nobody sees the element, it's around what lies on it. */
export function ringRule(ring: Color): string {
  const around = (one: string): string =>
    `.qd ${one}{outline:2px solid ${css(ring)};outline-offset:2px}.qd :is(.v,.w) ${one}{outline-offset:-2px}`;
  return `${around(`${TYPED}:focus`)}@media(hover:none){${around(`${TYPED}:focus+.p`)}}`;
}
/** In which ink the browser shows its own words, also while the engine draws the page. As long as they aren't all there, they are pale. */
export function inkRules(me: string, cell: Cell, hint: Color, offInk: Color | undefined): string {
  return [
    `${me}>.in{--ink:${css(cell.look.ink)}}`,
    `${me}>.in[data-reads^="${OUR} ${HINTS}"]{--ink:${css(hint)}}`,
    offInk === undefined ? "" : `${me}${offOf(cell)}>.in{--ink:${css(offInk)}}`,
  ].join("");
}
/** The round of a color. While nothing is chosen, one only sees where it's going to be. */
export const swatchRule = (me: string): string =>
  `${me}>.p::after{background:var(--c);box-shadow:inset 0 0 0 1px color-mix(in srgb,currentcolor ${SWATCH.edge * 100}%,transparent)}`;
