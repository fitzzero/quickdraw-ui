// The colors of a page as CSS, in two style sheets: what a browser always draws by itself, such as a cursor, and all others. While the
// engine draws, the second one is off. Sizes and places are in css.ts, so nothing moves when it comes or goes.
import { aboutTaking } from "#bones/takes";
import { type Box, isSearchChoice, isUsed, looksLikeField } from "#bones/tree";
import { hasInk } from "#engine/around";
import {
  canBePressed,
  type Cell,
  hasCheck,
  hasOffInk,
  isFace,
  isHollow,
  isRolling,
  isRowList,
  isScroller,
  isSlider,
  isToggle,
  type Page,
} from "#engine/page";
import type { Color, Off, Skin } from "#skin/skin";
import { css } from "#twin/color";
import { cellsOf, choicesOf, hasFaces, hasPicked, sheetOf, slidersOf } from "#twin/css";
import { HINT, hintOf, ITSELF, offOf, WRONG, wrongOf } from "#twin/off";
import { inkRules, ringRule, swatchRule } from "#twin/picked";
import { CHOSEN, SHOWS } from "#twin/shown";

const px = (size: number): string => `${size}px`;
const rule = (where: string, says: readonly string[]): string =>
  says.length === 0 ? "" : `${where}{${says.join(";")}}`;
const edgeOf = (line: number, color: Color): string => `inset 0 0 0 ${px(line)} ${css(color)}`;
const alphaOf = (color: Color, by: number): Color => ((color & ~255) | Math.round(by * 255)) >>> 0;

/** By these, a field tells that a browser has filled it in, and that what stands there isn't from the browser any more. */
export const [COMES, GOES] = ["qd-filled", "qd-open"] as const;
const FILLED = [
  ...[COMES, GOES].map((name) => `@keyframes ${name}{from{opacity:1}}`),
  // A browser gives it a ground of its own, and no rule is stronger than that. But one can say that it takes long to get there.
  `.qd :is(input,textarea):autofill{animation:${COMES} 1ms;transition:background-color 1ms 1e6s}`,
  `.qd [data-filled]:not(:autofill){animation:${GOES} 1ms}`,
];
/** The ring around the focus, marked words, scroll bars, and the field that somebody types in. */
export function hands(page: Page): string {
  const { paper, flesh } = page.skin;
  const drawn = `.qd>canvas:not([hidden])~.b${page.cells[0]?.id} `;
  const marked = [`background:${css(paper.mark)}`];
  return [
    rule(".qd label:has(>.e:focus-visible),.qd :focus-visible", [
      `outline-color:${css(paper.ring)}`,
    ]),
    // Everything in the page gets this from it. In older browsers, each element needs it from a rule. There,
    // Chrome works out a second look for every row when a dialog opens. Whoever knows `base-select` is new.
    rule(".qd::selection", marked),
    `@supports not (appearance:base-select){${rule(".qd ::selection", marked)}}`,
    rule(".qd :focus::placeholder", [`color:${css(paper.hint)}`]),
    rule(".qd-tip", [
      `background:${css(paper.ink)}`,
      `color:${css(paper.ground)}`,
      `box-shadow:inset 0 0 0 1px ${css(alphaOf(paper.ground, 0.14))},0 4px 12px ${css(alphaOf(paper.shadow ?? 0x000000ff, 0.22))}`,
      "text-shadow:none",
    ]),
    choicesOf(page)?.listRule(page.skin),
    ...([...cellsOf(page)].some(([{ box }]) => canFill(box)) ? FILLED : []),
    hasPicked(page) ? ringRule(paper.ring) : "",
    // Below a dialog nobody can scroll, and the bar would shine through it, because it lies on the picture.
    // Phones hide it by themselves. There, this rule would only cost time. The color goes on to everything
    // inside. So without the second rule, every row would get another look as well.
    `@media(hover:hover){${rule(".qd [inert] .v,.qd .v[inert],.qd [inert] textarea", ["scrollbar-color:transparent transparent"])}${rule(".qd .v>.in", ["scrollbar-color:auto"])}}`,
    ...[...cellsOf(page)].map(([cell]) => handsOf(cell, paper.hint)),
    ...[...cellsOf(page)].map(([cell]) => flesh?.css.turned?.(`.b${cell.id}`, cell)),
    ...[...cellsOf(page)].map(([cell]) =>
      flesh?.css.side?.(`${drawn}.b${cell.id}`, cell, page.skin),
    ),
  ]
    .filter(Boolean)
    .join("\n");
}
function handsOf(cell: Cell, hint: Color): string {
  const { id, look, box, holds } = cell;
  const bar = [`scrollbar-color:${css(look.edge)} transparent`];
  if (box.scrolls && holds) {
    return rule(`.b${id}>.v`, bar);
  }
  if (isSearchChoice(box) && !holds) {
    const me = `.b${id}`;
    const off = `${me}${offOf(cell)}`;
    return (
      rule(`${me} input:focus`, [`color:${css(look.ink)}`, "text-shadow:none"]) +
      (hasOffInk(cell)
        ? rule(`${off} input:focus,${off} input:focus::placeholder`, [`color:${css(look.off.ink)}`])
        : "")
    );
  }
  if (box.kind !== "field" || holds) {
    return "";
  }
  if (cell.picks) {
    const offInk = hasOffInk(cell) ? look.off.ink : undefined;
    return inkRules(`.b${id}`, cell, hint, offInk);
  }
  // The field itself has the focus, or it stands one step further in. Code can turn it off meanwhile.
  const me = `.b${id}:focus-within`;
  const off = `${me}${offOf(cell)}`;
  return (
    rule(me, [`color:${css(look.ink)}`, "text-shadow:none"]) +
    (canFill(box) ? filledRule(cell) : "") +
    (hasOffInk(cell) ? rule(`${off},${hintOf(off, cell)}`, [`color:${css(look.off.ink)}`]) : "") +
    (isRolling(cell) ? rule(`.b${id}>.in`, bar) : "")
  );
}

/** Whether a browser may fill in a field. */
const canFill = ({ takes }: Box): boolean =>
  takes !== undefined && aboutTaking(takes).fills !== "off";
/** Then it draws the words there as well, and they have the color that all others have. */
const filledRule = (cell: Cell): string => {
  const field = `.b${cell.id}${isHollow(cell) ? ">*" : ""}:autofill`;
  return rule(field, [`-webkit-text-fill-color:${css(cell.look.ink)}`, "text-shadow:none"]);
};

// --- colors

/** All other colors. They're off while the engine draws. */
export function colors(page: Page): string {
  const { paper, flesh } = page.skin;
  const ground = flesh?.css.behind(paper) ?? `background:${css(paper.ground)}`;
  const sliders = slidersOf(page);
  return sheetOf([
    flesh?.css.before,
    rule(".qd", [ground, `color:${css(paper.ink)}`, "text-shadow:none"]),
    rule(".qd ::placeholder", [`color:${css(paper.hint)}`]),
    choicesOf(page)?.hintRule(page.skin),
    hasPicked(page) ? rule(`.qd ${HINT}`, [`color:${css(paper.hint)}`]) : "",
    rule(".qd dialog.o", [`background:${css(paper.shade)}`]),
    ...(hasFaces(page) ? SEEN : []),
    ...[...cellsOf(page)].map(([cell, , { cells }]) =>
      isRowList(cell)
        ? ""
        : (isSlider(cell)
            ? (flesh?.css.slider ?? sliders?.colorsOf)?.(`.b${cell.id}`, cell)
            : colorsOf(cell, page.skin)) +
          inkRule(cell, cells[cell.inkFrom ?? -1], page.skin) +
          (cell.picks === "color" ? swatchRule(`.b${cell.id}`) : ""),
    ),
  ]);
}
/** Where its picture is, one sees nothing of a box but its edge, its shadow and its light. */
const SEEN = [
  ".qd img{opacity:1}",
  ".qd [data-picture=coming] img{opacity:0}",
  `.qd ${SHOWS}{background:none!important}`,
];
const isTurnedBox = (cell: Cell): boolean =>
  cell.box.kind === "button" || cell.box.kind === "link" || hasCheck(cell);

function colorsOf(cell: Cell, { paper: { names }, flesh }: Skin): string {
  const { id, look, box } = cell;
  const me = `.b${id}`;
  if (cell.sign) {
    return flesh ? flesh.css.sign(me, cell) : signRules(me, cell);
  }
  if (isToggle(cell)) {
    return flesh ? flesh.css.toggle(me, cell) : toggleRules(me, cell);
  }
  const name = nameColors(me, cell, names);
  if (flesh && !look.crossed) {
    return flesh.css.box(me, cell) + name;
  }
  return flatColorsOf(me, cell, name) + (isUsed(box.kind) && !cell.rows ? offRules(me, cell) : "");
}
function flatColorsOf(me: string, cell: Cell, name: string): string {
  const { look } = cell;
  const edge =
    look.line > 0 && look.edge % 256 > 0 ? [`box-shadow:${edgeOf(look.line, look.edge)}`] : [];
  const isApart = isScroller(cell) || isFace(cell);
  return [
    rule(me, [
      ...fillOf(cell),
      ...(isApart ? [] : edge),
      ...(hasInk(cell) ? [`color:${css(look.ink)}`] : []),
    ]),
    isApart ? rule(`${me}::after`, edge) : "",
    name,
    isTurnedBox(cell) ? turnedRules(me, cell) : pressRule(me, cell),
  ].join("");
}
/**
 * Words have the ink of the button, the link or the row that they stand in while that is on or off. In flat colors, also while
 * somebody holds it down. The engine does the same (`inkAround` in src/engine/part.ts).
 */
function inkRule({ id }: Cell, from: Cell | undefined, { flesh }: Skin): string {
  if (!from) {
    return "";
  }
  const { box, look } = from;
  const isLive = isUsed(box.kind);
  const isFlat = !flesh || look.crossed;
  const states = [
    isLive ? turnedOf(from) : CHOSEN,
    ...(isLive ? [offOf(from)] : []),
    ...(isFlat ? [isLive ? ":active" : `[data-press]:active${ITSELF}`] : []),
  ];
  return rule(`.b${from.id}:is(${states.join(",")}) .b${id}`, ["color:inherit"]);
}
/** A name has the color of its own box behind it, so it reads as a part of it. And so has a letter on a cross. */
function nameColors(me: string, cell: Cell, names: Color): string {
  const { named, look } = cell;
  const [canShow, behind] = [isFace(cell), `background:${css(look.fill)}`];
  const name = `${me}${canShow ? "[data-middle]" : ""}::before`;
  return (
    (named ? rule(name, [`color:${css(names)}`, behind]) : "") +
    (canShow && look.crossed ? rule(`${me}[data-letter]::before`, [behind]) : "")
  );
}
function fillOf({ look: { fill, edge, line, crossed } }: Cell): string[] {
  if (crossed) {
    return [
      `background:${["right", "left"].map((side) => crossOf(side, line, css(edge))).join(",")},${css(fill)}`,
    ];
  }
  return fill % 256 === 0 ? [] : [`background:${css(fill)}`];
}
/** A line from one corner to the other. */
function crossOf(side: string, line: number, color: string): string {
  const at = (by: number): string => `calc(50% ${by < 0 ? "-" : "+"} ${px(Math.abs(by))})`;
  // Half of its color is where the line ends, as everywhere else.
  const [soft, full] = [line / 2 + 0.25, line / 2 - 0.25];
  return `linear-gradient(to top ${side},transparent ${at(-soft)},${color} ${at(-full)},${color} ${at(full)},transparent ${at(soft)})`;
}
/** When it's the one that they have chosen, as a selector. */
const turnedOf = (cell: Cell): string =>
  hasCheck(cell)
    ? ":has(>.e:checked)"
    : `[${cell.tab ? "aria-selected=true" : cell.box.kind === "link" ? "aria-current" : "aria-pressed=true"}]`;
/** While somebody presses it, and when it's the one that they have chosen. */
const turnedRules = (me: string, cell: Cell): string => {
  const { look } = cell;
  const pressed = [`background:${css(look.pressed)}`];
  return (
    (look.pressed === look.fill ? "" : rule(`${me}:active`, pressed)) +
    rule(`${me}${turnedOf(cell)}`, inState(cell, look.on))
  );
};
/** Something is wrong with what stands there, or nobody can use it. */
function offRules(me: string, cell: Cell): string {
  const { box, look } = cell;
  const off = `${me}${offOf(cell)}`;
  const isField = looksLikeField(box.kind) && !cell.rows;
  const hasBoxWrong = isField || (hasCheck(cell) && !cell.sign);
  const wrongRule = hasBoxWrong
    ? rule(`${me}${wrongOf(cell)}`, inState(cell, look.wrong)) +
      (hasCheck(cell)
        ? rule(
            `${me}:has(>.e:checked)${wrongOf(cell)}`,
            inState(cell, { ...look.on, edge: look.wrong.edge, line: look.wrong.line }),
          )
        : "")
    : "";
  return (
    wrongRule +
    rule(off, inState(cell, look.off)) +
    (isField && hasOffInk(cell) ? rule(hintOf(off, cell), [`color:${css(look.off.ink)}`]) : "")
  );
}
const inState = (
  { look }: Cell,
  { fill, edge, ink, line = look.line }: Off & { readonly line?: number },
): string[] => [
  `background:${css(fill)}`,
  `color:${css(ink)}`,
  ...(line > 0 && edge % 256 > 0 ? [`box-shadow:${edgeOf(line, edge)}`] : []),
];
/** Another box that somebody can press. While they press something in it, only that one looks like it. */
const pressRule = (me: string, cell: Cell): string => {
  const { fill, pressed, on } = cell.look;
  const [isHeld, isChosen] = [pressed !== fill, on.fill !== fill].map(
    (is) => is && canBePressed(cell),
  );
  return (
    (isHeld ? rule(`${me}[data-press]:active${ITSELF}`, [`background:${css(pressed)}`]) : "") +
    (isChosen ? rule(`${me}:is(${CHOSEN})`, inState(cell, on)) : "")
  );
};
/** A toggle or a sign before the words, without a box around all of it. */
function markRules(me: string, cell: Cell, isSign: boolean): string {
  const { line, fill, edge, ink, pressed, on, off, wrong } = cell.look;
  const [checked, offAt] = isSign
    ? [":has(>.e:checked)", `${me}${offOf(cell)}`]
    : ["[aria-checked=true]", `${me}:disabled`];
  const rim = (width: number, color: Color): string =>
    isSign
      ? `border:${width > 0 && color % 256 > 0 ? `${width}px solid ${css(color)}` : "0"}`
      : `box-shadow:${edgeOf(width, color)}`;
  const clip = isSign ? ["box-sizing:border-box", "background-clip:padding-box"] : [];
  return [
    rule(me, [`color:${css(ink)}`]),
    rule(`${me}::before`, [...clip, `background:${css(fill)}`, rim(line, edge)]),
    isSign ? "" : rule(`${me}::after`, [`background:${css(edge)}`]),
    rule(`${me}${checked}::before`, [`background:${css(pressed)}`]),
    isSign ? rule(`${me}${checked}::after`, [`background:${css(on.edge)}`]) : "",
    rule(`${me}${wrongOf(cell)}::before`, [rim(wrong.line, wrong.edge)]),
    isSign ? "" : rule(`${me}${WRONG}::after`, [`background:${css(wrong.edge)}`]),
    rule(offAt, [`color:${css(off.ink)}`]),
    rule(`${offAt}::before`, [`background:${css(off.fill)}`, rim(line, off.edge)]),
    rule(`${offAt}${isSign ? checked : ""}::after`, [`background:${css(off.edge)}`]),
  ].join("");
}
const toggleRules = (me: string, cell: Cell): string => markRules(me, cell, false);
const signRules = (me: string, cell: Cell): string => markRules(me, cell, true);
