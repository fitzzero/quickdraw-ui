// The colors of a page as CSS, in two style sheets: what a browser always draws by itself, such as a cursor, and all others. While the
// engine draws, the second one is off. Sizes and places are in css.ts, so nothing moves when it comes or goes.
import { aboutTaking } from "#bones/takes";
import { type Box, isUsed, looksLikeField } from "#bones/tree";
import { hasInk } from "#engine/around";
import {
  canBePressed,
  type Cell,
  hasOffInk,
  isFace,
  isHollow,
  isRolling,
  isScroller,
  type Page,
} from "#engine/page";
import type { Color, Off, Skin } from "#skin/skin";
import { css } from "#twin/color";
import { cellsOf, choicesOf, hasFaces, sheetOf } from "#twin/css";
import { hintOf, ITSELF, offOf, WRONG, wrongOf } from "#twin/off";
import { CHOSEN, SHOWS } from "#twin/shown";

const px = (size: number): string => `${size}px`;
const rule = (where: string, says: readonly string[]): string =>
  says.length === 0 ? "" : `${where}{${says.join(";")}}`;
const edgeOf = (line: number, color: Color): string => `inset 0 0 0 ${px(line)} ${css(color)}`;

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
    rule(".qd :focus-visible", [`outline-color:${css(paper.ring)}`]),
    // Everything in the page gets this from it. In older browsers, each element needs it from a rule. There,
    // Chrome works out a second look for every row when a dialog opens. Whoever knows `base-select` is new.
    rule(".qd::selection", marked),
    `@supports not (appearance:base-select){${rule(".qd ::selection", marked)}}`,
    rule(".qd :focus::placeholder", [`color:${css(paper.hint)}`]),
    choicesOf(page)?.listRule(page.skin),
    ...([...cellsOf(page)].some(([{ box }]) => canFill(box)) ? FILLED : []),
    // Below a dialog nobody can scroll, and the bar would shine through it, because it lies on the picture.
    // Phones hide it by themselves. There, this rule would only cost time. The color goes on to everything
    // inside. So without the second rule, every row would get another look as well.
    `@media(hover:hover){${rule(".qd [inert] .v,.qd .v[inert],.qd [inert] textarea", ["scrollbar-color:transparent transparent"])}${rule(".qd .v>.in", ["scrollbar-color:auto"])}}`,
    ...[...cellsOf(page)].map(([cell]) => handsOf(cell)),
    ...[...cellsOf(page)].map(([cell]) => flesh?.css.turned?.(`.b${cell.id}`, cell)),
    ...[...cellsOf(page)].map(([cell]) =>
      flesh?.css.side?.(`${drawn}.b${cell.id}`, cell, page.skin),
    ),
  ]
    .filter(Boolean)
    .join("\n");
}
function handsOf(cell: Cell): string {
  const { id, look, box, holds } = cell;
  const bar = [`scrollbar-color:${css(look.edge)} transparent`];
  if (box.scrolls && holds) {
    return rule(`.b${id}>.v`, bar);
  }
  if (box.kind !== "field" || holds) {
    return "";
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
  return sheetOf([
    flesh?.css.before,
    rule(".qd", [ground, `color:${css(paper.ink)}`, "text-shadow:none"]),
    rule(".qd ::placeholder", [`color:${css(paper.hint)}`]),
    choicesOf(page)?.hintRule(page.skin),
    rule(".qd dialog.o", [`background:${css(paper.shade)}`]),
    ...(hasFaces(page) ? SEEN : []),
    ...[...cellsOf(page)].map(([cell, , { cells }]) =>
      cell.rows
        ? ""
        : colorsOf(cell, page.skin) + inkRule(cell, cells[cell.inkFrom ?? -1], page.skin),
    ),
  ]);
}
/** Where its picture is, one sees nothing of a box but its edge, its shadow and its light. */
const SEEN = [
  ".qd img{opacity:1}",
  ".qd [data-picture=coming] img{opacity:0}",
  `.qd ${SHOWS}{background:none!important}`,
];
function colorsOf(cell: Cell, { paper: { names }, flesh }: Skin): string {
  const { id, look, box, holds } = cell;
  const me = `.b${id}`;
  if (box.kind === "toggle" && !holds) {
    return flesh ? flesh.css.toggle(me, cell) : toggleRules(me, cell);
  }
  const name = nameColors(me, cell, names);
  if (flesh && !look.crossed) {
    return flesh.css.box(me, cell) + name;
  }
  const edge =
    look.line > 0 && look.edge % 256 > 0 ? [`box-shadow:${edgeOf(look.line, look.edge)}`] : [];
  const fill = fillOf(cell);
  const isApart = isScroller(cell) || isFace(cell);
  return [
    rule(me, [
      ...fill,
      ...(isApart ? [] : edge),
      ...(hasInk(cell) ? [`color:${css(look.ink)}`] : []),
    ]),
    isApart ? rule(`${me}::after`, edge) : "",
    name,
    box.kind === "button" || box.kind === "link" ? turnedRules(me, cell) : pressRule(me, cell),
    isUsed(box.kind) ? offRules(me, cell) : "",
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
const turnedOf = ({ box }: Cell): string =>
  `[${box.kind === "link" ? "aria-current" : "aria-pressed=true"}]`;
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
  const isField = looksLikeField(box.kind);
  return (
    (isField ? rule(`${me}${wrongOf(cell)}`, inState(cell, look.wrong)) : "") +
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
/** A toggle has no box around it, only its switch and its words. */
function toggleRules(me: string, cell: Cell): string {
  const { line, fill, edge, ink, pressed, off, wrong } = cell.look;
  return [
    rule(me, [`color:${css(ink)}`]),
    rule(`${me}::before`, [`background:${css(fill)}`, `box-shadow:${edgeOf(line, edge)}`]),
    rule(`${me}::after`, [`background:${css(edge)}`]),
    rule(`${me}[aria-checked=true]::before`, [`background:${css(pressed)}`]),
    rule(`${me}${WRONG}::before`, [`box-shadow:${edgeOf(wrong.line, wrong.edge)}`]),
    rule(`${me}${WRONG}::after`, [`background:${css(wrong.edge)}`]),
    rule(`${me}:disabled`, [`color:${css(off.ink)}`]),
    rule(`${me}:disabled::before`, [
      ...[`background:${css(off.fill)}`, `box-shadow:${edgeOf(line, off.edge)}`],
    ]),
    rule(`${me}:disabled::after`, [`background:${css(off.edge)}`]),
  ].join("");
}
