// A slider as HTML: the browser's own `<input type="range">`. It has the focus, the keys, and what a screen reader says and does with a
// number. But every browser draws another one, and none of them shows the line up to its knob in a color of its own. So it lies there
// see-through, on all of its box, and one sees what lies on it: a line, the bar on that, and the knob. Only the word `slider` brings this
// along.
import { handsOf, type Part } from "#engine/given";
import { type Cell, isSlider } from "#engine/page";
import { rangeOf, shareOf } from "#engine/slider";
import type { Color, Full } from "#skin/skin";
import { SLIDE } from "#skin/slider";
import { css } from "#twin/color";
import { offOf, WRONG, wrongOf } from "#twin/off";
import type { Attributes } from "#twin/says";

const px = (size: number): string => (size === 0 ? "0" : `${size}px`);

/** By this, what one sees knows how far its knob is from the left end. Without it, there's no knob yet. */
export const AT = "--at";
/** `says` is all that the element says about its box. A browser that loads a page once more would bring back what somebody has chosen last. */
export function sliderHtml(part: Part, cell: Cell, says: string): string {
  const given = part.given[cell.at];
  const [{ value }, share] = [handsOf(given), shareOf(given)];
  const [now, style] =
    share === undefined ? ["", ""] : [` value="${value}"`, ` style="${AT}:${share}"`];
  return `<input class="in" type="range" autocomplete="off"${says}${now}><i class="t" aria-hidden="true"${style}></i>`;
}
/**
 * Which numbers there are, as the element of a slider says it. That always has a number itself, and without one from code, it's the one in
 * the middle. So whoever listens hears a space in its place. Chrome would forget an empty text, and say that number.
 */
export function rangeSays(cell: Cell, given: unknown): Attributes | undefined {
  if (!isSlider(cell)) {
    return undefined;
  }
  const { least, most, step } = rangeOf(given);
  return {
    ...{ min: `${least}`, max: `${most}`, step: `${step}` },
    "aria-valuetext": shareOf(given) === undefined ? " " : undefined,
  };
}

/** It says more than the rules of a single box, which give each element its letters. */
const RANGE = ".qd input[type=range]";
const [LINE, BAR, KNOB] = [">.t", ">.t::before", ">.t::after"] as const;
/** What a browser draws of one itself. A rule with a name in it that a browser doesn't know counts for nothing there. */
const NATIVE = [
  ["-webkit-slider-runnable-track", "-moz-range-track"],
  ["-webkit-slider-thumb", "-moz-range-thumb"],
].map((names, k) =>
  names.map(
    (name) =>
      `${RANGE}::${name}{appearance:none;border:0;background:none;height:100%${k === 0 ? "" : `;width:${px(SLIDE.knob)}`}}`,
  ),
);
/**
 * What holds for all of them. A finger that goes up or down scrolls the page, and one that goes to the side pulls the knob. Firefox makes
 * such an element higher with its letters, although it has none. What one sees takes no room and no press away from the element, and it
 * needs no `position` for that, by which a browser would draw it after its neighbors. On paper, a browser leaves out all fills. But these say
 * which number it is.
 */
export const RULES: readonly string[] = [
  `${RANGE}{font-size:0;touch-action:pan-y;-webkit-tap-highlight-color:transparent}${RANGE}:enabled{cursor:pointer}`,
  ...NATIVE.flat(),
  `.qd .t{flex:none;width:0;min-width:100%;margin-left:-100%;align-self:center;height:${px(SLIDE.line)};border-radius:${px(SLIDE.line / 2)};display:flex;align-items:center;pointer-events:none;print-color-adjust:exact}`,
  `.qd .t[style]::before{content:"";flex:none;width:calc(var(${AT})*max(0px,100% - ${px(SLIDE.knob)}) + ${px(SLIDE.knob / 2)});height:100%;border-radius:inherit}`,
  `.qd .t[style]::after{content:"";flex:none;width:${px(SLIDE.knob)};height:${px(SLIDE.knob)};margin-left:${px(-SLIDE.knob / 2)};border-radius:50%}`,
];
/** The room at both sides belongs to the element as well. So one can press there, and gets the first number or the last one. */
export const ownRules = (me: string, { look: { padX } }: Cell): string =>
  padX === 0
    ? ""
    : `${me}${LINE}{min-width:calc(100% - ${px(padX * 2)});margin:0 ${px(padX)} 0 calc(${px(padX)} - 100%)}`;

const rule = (where: string, says: readonly string[]): string =>
  says.length === 0 ? "" : `${where}{${says.join(";")}}`;
const edgeOf = (line: number, color: Color, where = "inset "): string =>
  `box-shadow:${line > 0 && color % 256 > 0 ? `${where}0 0 0 ${px(line)} ${css(color)}` : "none"}`;
/** Its colors in a look that has nothing but those. The engine says the same (`putSlide` in src/engine/slider.ts). */
export function colorsOf(me: string, cell: Cell): string {
  const { fill, edge, line, pressed, on, off, wrong } = cell.slide as Full;
  const inkOf = (color: Color): readonly string[] => [`background:${css(color)}`];
  const [bad, dead] = [`${me}${wrongOf(cell)}`, `${me}${offOf(cell)}`];
  return [
    rule(me + LINE, [...inkOf(fill), edgeOf(line, edge)]),
    rule(me + BAR, inkOf(on.fill)),
    rule(me + KNOB, inkOf(on.edge)),
    pressed === fill ? "" : rule(`${me}:active${LINE}`, inkOf(pressed)),
    rule(bad + LINE, [...inkOf(wrong.fill), edgeOf(wrong.line, wrong.edge, "")]),
    rule(bad + KNOB, inkOf(wrong.edge)),
    rule(dead + LINE, [...inkOf(off.fill), edgeOf(line, off.edge)]),
    rule(`${dead + BAR},${dead + KNOB}`, inkOf(off.edge)),
  ].join("");
}
/** For whoever gives everything colors of their own (contrast.ts). */
export const CONTRAST: readonly string[] = [
  ".qd .t{background:Canvas!important;outline:1px solid CanvasText;outline-offset:-1px}",
  ".qd .t::before{background:Highlight!important}",
  ".qd .t::after{background:CanvasText!important}",
  `.qd ${WRONG}+.t{outline-width:3px;outline-offset:0}`,
  ".qd :disabled+.t{outline-color:GrayText}",
  ".qd :disabled+.t::before,.qd :disabled+.t::after{background:GrayText!important}",
];
