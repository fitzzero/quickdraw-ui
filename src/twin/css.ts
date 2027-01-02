// The look of a page as CSS, in three style sheets: sizes and places, which are in here, then what a browser always
// draws by itself, and all other colors (colors.ts). While the engine draws a page, the last one is off, and the twin
// lies on top of the picture unseen.
//
// The first one is the rule for sizes of a drawing: across, a box fills the box around it. Along,
// it's as big as what is inside. In a row, a button and its like stand in the middle instead, which
// `sits` says already. A size, `rest` or a place says otherwise. The browser follows it
// here, and the engine follows the same rule by itself.
import { isInput, isOpenChoice } from "#bones/tree";
import { letteringOf } from "#engine/face";
import { choiceKit, sliderKit, tableKit } from "#engine/kits";
import { highWith } from "#engine/lines";
import {
  type Cell,
  type Cells,
  hasCheck,
  isBlock,
  isChoice,
  isFace,
  isHanging,
  isHollow,
  isRolling,
  isRowList,
  isScroller,
  isSlider,
  type Page,
  scrollWay,
} from "#engine/page";
import { type Letters, RADIO, type Sign, type Skin, SWITCH, TICK } from "#skin/skin";
import { standRules } from "#twin/beside";
import { ownRules, PICKED } from "#twin/picked";
import { gridFlow, isFlatRowList, longRow, placeIn } from "#twin/room";
import { HIGH, SHOWS } from "#twin/shown";

const px = (size: number): string => `${size}px`;
const rule = (where: string, says: readonly string[]): string =>
  says.length === 0 ? "" : `${where}{${says.join(";")}}`;
/** How letters look, for a rule, and for whoever wants to know how wide a word is. */
export const fontOf = ({ font, size, weight, line, track, caps }: Letters): string =>
  `font:${weight} ${px(size)}/${px(line)} ${font}` +
  (track ? `;letter-spacing:${px(track)}` : "") +
  (caps ? ";text-transform:uppercase" : "");

/** Every box of a page with the one around it, and the list that it's in. The boxes of its rows too. */
export function* cellsOf(
  list: Cells,
  outer?: Cell,
): Generator<readonly [Cell, around: Cell | undefined, list: Cells]> {
  const { cells } = list;
  for (const cell of cells) {
    const around = cells[cell.up] ?? outer;
    yield [cell, around, list];
    if (cell.rows) {
      yield* cellsOf(cell.rows, cell);
    }
  }
}

// --- sizes and places

/** Whether code can give a picture to one of its boxes. */
export const hasFaces = (page: Page): boolean => [...cellsOf(page)].some(([cell]) => isFace(cell));
const hasChecks = (page: Page): boolean => [...cellsOf(page)].some(([cell]) => hasCheck(cell));
/** Whether somebody can choose a day, a time or a color on it. */
export const hasPicked = (page: Page): boolean => [...cellsOf(page)].some(([{ picks }]) => picks);
/** What only a choice needs in a style sheet, for a page that has one. */
export const choicesOf = (page: Page): ReturnType<typeof choiceKit>["twin"] =>
  [...cellsOf(page)].some(([cell]) => isChoice(cell)) ? choiceKit().twin : undefined;
/** And what only a slider does. */
export const slidersOf = (page: Page): ReturnType<typeof sliderKit>["twin"] =>
  [...cellsOf(page)].some(([cell]) => isSlider(cell)) ? sliderKit().twin : undefined;

export const sheetOf = (all: readonly (string | undefined)[]): string =>
  all.filter(Boolean).join("\n");
/** The rules for sizes and places. They always hold. */
export const sizes = (page: Page): string =>
  sheetOf([
    ...BASE,
    tipFont(page.skin),
    ...(hasChecks(page) ? CHECKS : []),
    ...namesOf(page.skin),
    ...(hasFaces(page) ? FACES : []),
    ...(choicesOf(page)?.RULES ?? []),
    ...(slidersOf(page)?.RULES ?? []),
    ...(hasPicked(page) ? PICKED : []),
    ...[...cellsOf(page)].map(
      ([cell, around, list]) =>
        sizesOf(cell, around, list) +
        (tableKit().sheet?.rulesOf(list, cell) ?? "") +
        (cell.stands ? standRules(`.b${cell.id}`, list, cell) : "") +
        nameRule(`.b${cell.id}`, cell, page.skin),
    ),
  ]);

const CHECKS = [
  ".qd label>.in{display:block}",
  ".qd label>.e{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:inherit;pointer-events:auto}",
  ".qd label:has(>.e:focus-visible){outline:2px solid;outline-offset:2px}",
  ".qd :is(.v,.w) label:has(>.e:focus-visible){outline-offset:-2px}",
  ".qd label>.e:focus-visible{outline:none}",
];

const BASE = [
  // Its own layers: nothing on the page around it can come between them. And without `will-change`,
  // Chrome gives letters colored edges on some screens, which the engine doesn't.
  ".qd{position:relative;isolation:isolate;will-change:transform;overflow:hidden;-webkit-text-size-adjust:none;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}",
  // Words can't be seen until the sheet with the colors says so. Without the shadow, Safari would
  // leave color emoji behind.
  ".qd{color:transparent;text-shadow:0 0 0 transparent}",
  ":where(.qd,.qd *){box-sizing:border-box;margin:0}",
  ":where(.qd button,.qd input,.qd textarea,.qd select,.qd dialog){appearance:none;border:0;padding:0;background:none;color:inherit;font:inherit;border-radius:0;text-align:start;text-shadow:inherit}",
  // Where larger letters have no room, the player gives a hint smaller ones (src/web/fields.ts).
  ":where(.qd input,.qd textarea)::placeholder{color:inherit;opacity:1;font-size:calc(1em*var(--hint,1))}",
  // The bar only takes room while there are more lines than fit.
  ":where(.qd textarea){display:block;resize:none;overflow:hidden auto;scrollbar-width:thin;white-space:pre-wrap;overflow-wrap:anywhere}",
  // What the engine draws.
  ".qd>canvas{position:absolute;left:0;top:0;pointer-events:none}",
  ":where(.qd h1,.qd h2,.qd p,.qd label,.qd span:not(.in),.qd button,.qd a){white-space:pre-wrap;overflow-wrap:anywhere;text-decoration:none;color:inherit}",
  ".qd [hidden]{display:none!important}",
  ".qd button,.qd a,.qd label,.qd [data-press]{cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}",
  // A finger that goes up or down scrolls the page, and all others are for what lies below it.
  ".qd :is([data-used],[data-pointed]){touch-action:pan-y}.qd [data-used]{-webkit-user-select:none;user-select:none}",
  // An iPhone shows what nobody can use half as strong. Here the skin says how it looks.
  ".qd :disabled,.qd [aria-disabled=true]{cursor:default;opacity:1}",
  // The cell of a table around a button. Whoever listens hears of it, and one sees only the button.
  ":where(.qd .c){display:contents}",
  // A spacer. It gets nothing while a box beside it takes the rest.
  ".qd .s{flex:1 1 0%}",
  // Inside of what scrolls, a ring would be cut off at the sides.
  ".qd :focus-visible{outline:2px solid;outline-offset:2px}",
  ".qd :is(.v,.w) :focus-visible,.qd :is(.v,.w):focus-visible,.qd-behind:focus-visible{outline-offset:-2px}",
  // It only gets the focus when nothing in it can.
  ".qd dialog.o:focus-visible{outline:none}",
  // What lies on top has all of the box below it, and is only where it sits.
  ".qd .o{position:absolute;z-index:3;inset:0;width:100%;height:100%;max-width:none;max-height:none;overflow:visible;display:flex;flex-direction:column;pointer-events:none}",
  ".qd>:not(canvas)>.o{padding-bottom:var(--qd-cover,0px)}",
  ".qd .o>:not([data-through]),.qd dialog.o{pointer-events:auto}",
  ".qd dialog.o:not([open]){display:none}",
  ".qd [role=switch]{position:relative}",
  // A menu at its button has its place in the box below by itself, because it has to find its button in there.
  ".qd .n{display:contents}",
  ".qd .n>*{position:absolute;z-index:3}",
  ".qd-tip{position:absolute;z-index:4;max-width:min(360px,calc(100% - 16px));padding:6px 10px;border-radius:6px;white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:auto;user-select:text}",
  `.qd [role=switch]::before{content:"";position:absolute;left:0;top:calc(50% - ${px(SWITCH.high / 2)});width:${px(SWITCH.wide)};height:${px(SWITCH.high)};border-radius:${px(SWITCH.high / 2)}}`,
  `.qd [role=switch]::after{content:"";position:absolute;left:3px;top:calc(50% - ${px(SWITCH.high / 2 - 3)});width:${px(SWITCH.high - 6)};height:${px(SWITCH.high - 6)};border-radius:${px(SWITCH.high / 2)}}`,
  `.qd [role=switch][aria-checked=true]::after{left:${px(SWITCH.wide - SWITCH.high + 3)}}`,
  // On paper, the twin draws the whole page over as many sheets as it takes, including what scrolls.
  [
    "@media print{",
    "html:has(.qd),body:has(.qd),.qd{height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important;will-change:auto!important}",
    "body:has(.qd){display:block!important}",
    ".qd{max-width:100%!important;margin-inline:auto!important;border-radius:0!important}",
    ".qd>canvas{display:none!important}",
    ".qd>:not(canvas){position:relative!important;inset:auto!important;height:auto!important}",
    ".qd :has(>.v,>.w){flex:none!important;height:auto!important;max-height:none!important;overflow:visible!important}",
    ".qd .v,.qd .w{display:block!important;flex:1 1 auto!important;height:auto!important;max-height:none!important;overflow:visible!important;will-change:auto!important}",
    ".qd :is(.v,.w)>.in{height:auto!important;min-height:0!important}",
    // So does a field, for all that somebody has written there.
    ".qd textarea{field-sizing:content!important;max-height:none!important;overflow:hidden!important}",
    ".qd [role=list]{padding-bottom:0!important}",
    ".qd .r{contain:none!important;break-inside:avoid}",
    ".qd-tip{display:none!important}",
    "}",
  ].join(""),
];

/**
 * A picture that code gives lies on all of its box, and has its corners. Below it stands a letter, until the player says
 * that one sees the picture. As long as it's still coming, or never does, nobody sees what a browser would show for that.
 */
const FACES = [
  ".qd [data-letter]{display:flex;justify-content:center}",
  '.qd [data-letter]::before{content:attr(data-letter) / "";position:absolute;align-self:center;letter-spacing:normal;white-space:nowrap;pointer-events:none}',
  `.qd ${SHOWS}::before{content:none}`,
  ".qd img{position:absolute;inset:0;width:100%;height:100%;max-width:none;max-height:none;border-radius:inherit;object-fit:cover;opacity:0}.qd img[data-fit]{object-fit:contain}",
  // On paper, what takes the rest of a page has nothing left to take. So what code draws there is as high as it was on the screen.
  `@media print{.qd [data-picture]{break-inside:avoid}.qd [data-picture] .qd-sketch{position:static!important;flex:none;height:var(${HIGH},0px)}}`,
];
/** The letter of a box, and its edge, which lies on the picture. Where there's a cross behind the letter, it ends beside it. */
function faceRules(me: string, cell: Cell): string {
  const patch = cell.look.crossed ? ["padding:0 3px", "border-radius:3px"] : [];
  return (
    rule(`${me}[data-letter]::before`, [fontOf(letteringOf(cell)), ...patch]) +
    rule(`${me}::after`, [
      ...['content:""', "position:absolute", "inset:0"],
      ...["border-radius:inherit", "pointer-events:none"],
    ])
  );
}

/**
 * The names. They take no room, and nothing around them has to be positioned for them, or it would
 * come to lie over things that it stands beside. The two quotes keep them from a screen reader,
 * which hears the real thing.
 */
function namesOf({ words, names }: Skin): readonly string[] {
  if (!names) {
    return [];
  }
  const letters = { ...words, ...names };
  const places = ["edge", "top", "middle"].map((place) => `.qd [data-${place}]::before`);
  return [
    `${places.join(",")}{position:absolute;z-index:2;align-self:flex-start;padding:0 3px;border-radius:3px;letter-spacing:normal;text-transform:none;${fontOf(letters)};white-space:nowrap;pointer-events:none}`,
    ...["edge", "top", "middle"].map((place, k) =>
      rule(places[k] ?? "", [`content:attr(data-${place}) / ""`]),
    ),
    ".qd [data-middle]{display:flex;justify-content:center}",
    ".qd [data-middle]::before{align-self:center}",
  ];
}
/** From the corner of what is inside of a box to its name. */
function nameRule(me: string, cell: Cell, { words, names }: Skin): string {
  const { named, look } = cell;
  if (!names || !named || named === "middle") {
    return "";
  }
  const { line } = { ...words, ...names };
  // Where the padding stands one step further in, the corner is that of the box. In a table, it's a column of its own.
  const [padX, padY] = isHollow(cell) ? [0, 0] : [cell.lined ? 0 : look.padX, look.padY];
  const top = (named === "edge" ? -line / 2 : 2) - padY;
  return rule(`${me}::before`, [`margin:${px(top)} 0 0 ${px(8 - padX)}`]);
}

const isPlacedCell = (cell: Cell): boolean =>
  !cell.stands && (cell.carries || isFace(cell) || hasCheck(cell));
const extraSizesOf = (me: string, cell: Cell): string =>
  (isFace(cell) ? faceRules(me, cell) : "") + (cell.sign ? signSizes(me, cell, cell.sign) : "");

function sizesOf(cell: Cell, around: Cell | undefined, list: Cells): string {
  const { id, look, rows, lined } = cell;
  const me = `.b${id}`;
  const place = around
    ? [...(isPlacedCell(cell) ? ["position:relative"] : []), ...placeIn(cell, around, list)]
    : ["position:absolute", "inset:0"];
  // The corners stand here and not among the colors, because the ring around the focus follows them.
  const outside = [...place, ...(look.round > 0 ? [`border-radius:${px(look.round)}`] : [])];
  if (rows) {
    return listRules(me, cell, outside, around);
  }
  if (lined) {
    return rule(me, [...outside, ...(tableKit().sheet?.flowInRow(cell) ?? [])]);
  }
  const inside = [...(cell.holds ? flowOf(cell, list) : wordsOf(cell)), ...roomOf(cell)];
  const gaps = cell.holds && look.gap > 0 ? spacerRule(insideOf(me, cell), cell) : "";
  if (isScroller(cell)) {
    return scrollerRules(me, cell, outside, inside) + gaps;
  }
  if (cell.clamp !== undefined && !isHollow(cell)) {
    return clampBoxRules(me, cell, outside) + extraSizesOf(me, cell);
  }
  const own = isHollow(cell)
    ? hollowRules(me, cell, outside, inside)
    : rule(me, [...outside, ...inside]);
  return own + gaps + extraSizesOf(me, cell);
}
function tipFont({ words }: Skin): string {
  const size = Math.max(12, words.size - 2);
  const line = Math.max(16, words.line - 4);
  return rule(".qd-tip", [fontOf({ ...words, size, line })]);
}
const clampRules = (clamp: number): readonly string[] => [
  "display:-webkit-box",
  "-webkit-box-orient:vertical",
  `-webkit-line-clamp:${clamp}`,
  "overflow:hidden",
  ...(clamp === 1 ? ["white-space:pre", "text-overflow:ellipsis"] : []),
];
function clampBoxRules(me: string, cell: Cell, outside: readonly string[]): string {
  const { clamp = 1, look } = cell;
  const text = [...(look.middle ? ["text-align:center"] : []), fontOf(look.words)];
  return (
    rule(me, [...outside, "display:flex", "align-items:center", ...text, ...roomOf(cell)]) +
    rule(`${me}>.in`, ["flex:1 1 auto", "min-width:0", ...clampRules(clamp)])
  );
}
const CHECK_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'>" +
  "<path d='M4.32 9.54L7.74 12.96L13.86 5.58' fill='none' stroke='#000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/>" +
  "</svg>";
const CHECK_MASK = `url("data:image/svg+xml,${CHECK_SVG.replace(/[<>#]/g, encodeURIComponent)}") center/100% 100% no-repeat`;
function signSizes(me: string, { look: { padX } }: Cell, sign: Sign): string {
  if (sign === "radio") {
    const inset = (RADIO.size - RADIO.dot) / 2;
    return (
      rule(`${me}::before`, [
        'content:""',
        "position:absolute",
        `left:${px(padX)}`,
        `top:calc(50% - ${px(RADIO.size / 2)})`,
        `width:${px(RADIO.size)}`,
        `height:${px(RADIO.size)}`,
        "border-radius:50%",
      ]) +
      rule(`${me}::after`, [
        'content:""',
        "position:absolute",
        `left:${px(padX + inset)}`,
        `top:calc(50% - ${px(RADIO.dot / 2)})`,
        `width:${px(RADIO.dot)}`,
        `height:${px(RADIO.dot)}`,
        "border-radius:50%",
      ])
    );
  }
  const box = [
    'content:""',
    "position:absolute",
    `left:${px(padX)}`,
    `top:calc(50% - ${px(TICK.size / 2)})`,
    `width:${px(TICK.size)}`,
    `height:${px(TICK.size)}`,
  ];
  return (
    rule(`${me}::before`, [...box, `border-radius:${px(TICK.round)}`]) +
    rule(`${me}::after`, [...box, `mask:${CHECK_MASK}`])
  );
}
/**
 * The padding stands one step further in. A browser gives a box at least its padding, and several boxes that share the rest would
 * get unequal shares then.
 */
function hollowClampRules(me: string, cell: Cell, outside: readonly string[]): string {
  const { padY, padX, lead, tail, middle, words } = cell.look;
  const hasSpace = padY + padX + lead + tail > 0;
  const margin = hasSpace
    ? [
        `margin:${px(padY)} ${px(padX + tail)}${lead + tail > 0 ? ` ${px(padY)} ${px(padX + lead)}` : ""}`,
      ]
    : [];
  const text = [...(middle ? ["text-align:center"] : []), fontOf(words)];
  return (
    rule(me, [...outside, "display:flex", "align-items:center"]) +
    rule(insideOf(me, cell), [
      "flex:1 1 0%",
      "min-width:0",
      ...margin,
      ...text,
      ...clampRules(cell.clamp ?? 1),
    ])
  );
}
function hollowRules(
  me: string,
  cell: Cell,
  outside: readonly string[],
  inside: readonly string[],
): string {
  if (cell.clamp !== undefined) {
    return hollowClampRules(me, cell, outside);
  }
  const isField = isInput(cell.box.kind);
  const own = [
    // Safari doesn't hear of a list that it has no width at all, and would make it as wide as its widest option.
    ...(isField ? [isChoice(cell) ? "width:1px" : "width:0"] : []),
    // A field for many lines cuts them off there. And the picture of a box stands in there, with the same corners.
    ...(isField || isFace(cell) ? ["border-radius:inherit"] : []),
  ];
  // In a cell of a table, a browser would forget the padding when it asks how narrow that can get.
  const flex = `flex:1 1 ${cell.gives ? "auto" : "0%"}`;
  const where = insideOf(me, cell);
  return [
    rule(me, [...outside, "display:flex"]),
    rule(where, [flex, "min-width:0", ...own, ...inside]),
    isChoice(cell) ? choiceKit().twin?.ownRules(me, cell) : "",
    isSlider(cell) ? sliderKit().twin?.ownRules(me, cell) : "",
    cell.picks ? ownRules(me, cell, fontOf(cell.look.words)) : "",
    growRules(where, cell),
    paperRules(me, cell),
  ].join("");
}
/** A field that grows does so by itself. In older browsers, the player does it (src/web/fields.ts). */
const growRules = (inside: string, { upTo, look }: Cell): string =>
  upTo === undefined
    ? ""
    : rule(inside, ["field-sizing:content", `max-height:${px(highWith(upTo, look))}`]) +
      rule(`${inside}::placeholder`, ["white-space:nowrap"]);
/** On paper, a field is as high as what stands in it, but never lower than it was drawn. */
const paperRules = (me: string, cell: Cell): string => {
  const [, high] = cell.size;
  const open = ["height:auto", `min-height:${px(high)}`];
  return isRolling(cell) && high >= 0 ? `@media print{${rule(me, open)}}` : "";
};
const viewOf = ({ box }: Cell): string => (box.scrolls ? "v" : "w");
/** The element that the boxes or the words of a box stand in. */
export const insideOf = (me: string, cell: Cell): string =>
  isScroller(cell) ? `${me}>.${viewOf(cell)}>.in` : isHollow(cell) ? `${me}>.in` : me;

/** How the boxes in it follow each other. */
function flowOf(cell: Cell, list: Cells): readonly string[] {
  const grid = gridFlow(cell, list);
  if (grid) {
    return grid;
  }
  return [
    "display:flex",
    directionOf(cell),
    ...(cell.look.gap > 0 ? [`gap:${px(cell.look.gap)}`] : []),
  ];
}
const directionOf = ({ along, wraps, box }: Cell): string =>
  `flex-direction:${along === 0 ? "row" : "column"}${wraps ? `;flex-wrap:wrap${box.wraps ? ";align-content:flex-start" : ""}` : ""}`;
const roomOf = ({ look: { padY, padX, lead, tail }, foot = 0 }: Cell): string[] => [
  `padding:${px(padY)} ${px(padX + tail)}${lead + tail > 0 || foot !== 0 ? ` ${px(padY + foot)} ${px(padX + lead)}` : ""}`,
];
/** What somebody writes begins at the top. All other words stand in the middle of what is there. */
const wordsOf = (cell: Cell): string[] => [
  ...(isRolling(cell) ? [] : ["align-content:center"]),
  ...(cell.look.middle ? ["text-align:center"] : []),
  fontOf(cell.look.words),
];
/**
 * A spacer takes one gap back, because it isn't a box. A rule such as `* ~ *` would leave gaps too.
 * But then a browser looks at every element of the page again whenever a row comes or goes.
 */
const spacerRule = (inside: string, { along, look }: Cell): string =>
  rule(`${inside}>.s`, [`margin-${along === 0 ? "left" : "top"}:${px(-look.gap)}`]);

/** The box keeps its edge and its name. Only what is inside of it moves. */
function scrollerRules(
  me: string,
  cell: Cell,
  outside: readonly string[],
  inside: readonly string[],
): string {
  const { look, box } = cell;
  const isAcross = scrollWay(cell) === 0;
  // Backwards, a browser begins at the end and stays there, without any script. What is in it doesn't turn around,
  // because all of it stands in one element. From there up, the browser counts below zero.
  const [flow, own] = isHanging(cell)
    ? [["display:flex", `flex-direction:${isAcross ? "row" : "column"}-reverse`], ["flex:none"]]
    : [[], []];
  const view = isAcross
    ? ["overflow:auto hidden", "overscroll-behavior-x:contain", "scrollbar-width:none"]
    : [
        "overflow:hidden auto",
        // At its end, whatever keeps some room in a page that scrolls as well lets that go on.
        `overscroll-behavior-y:${cell.wants === undefined ? "contain" : "auto"}`,
        // The player keeps what one sees in its place, and in every browser the same way.
        "overflow-anchor:none",
        // Otherwise Chrome paints it into the page around it, where a pixel of the page is one of the screen.
        // When the player scrolls and rows come at once, it can then show the old ones at the new place.
        "will-change:scroll-position",
        ...(box.scrolls
          ? ["scrollbar-width:thin", "scrollbar-gutter:stable"]
          : ["scrollbar-width:none"]),
      ];
  // A table is as wide as its place, unless its columns need more (src/twin/table.ts).
  const whole = isAcross
    ? [...(cell.table ? [] : ["min-width:100%", "width:max-content"]), "height:100%"]
    : ["min-height:100%"];
  const tag = viewOf(cell);
  return [
    // First, so that a whole page that scrolls can still say `absolute`.
    rule(me, ["position:relative", ...outside, "display:flex"]),
    // Over the rows that pass below it, so the edge is in view all around.
    rule(`${me}::after`, [
      'content:""',
      "position:absolute",
      "inset:0",
      "z-index:1",
      "border-radius:inherit",
      "pointer-events:none",
    ]),
    // The names in it are placed, and only a placed box cuts those off.
    rule(`${me}>.${tag}`, [
      ...["position:relative", "flex:1 1 0%", "min-width:0"],
      // Whatever a browser brings into view gets as much room around it as everything else.
      ...[`border-radius:${px(look.round)}`, `scroll-padding:${px(look.padY)} ${px(look.padX)}`],
      ...view,
      ...flow,
    ]),
    rule(`${me}>.${tag}>.in`, [...own, ...whole, ...inside]),
  ].join("");
}

/**
 * A list. Down, its rows are plain blocks: a browser finds out faster where those stand. On its way, one of them lies over
 * the others, but never over what comes after the list.
 */
function listRules(
  me: string,
  cell: Cell,
  around: readonly string[],
  parent: Cell | undefined,
): string {
  const { look } = cell;
  if (isFlatRowList(cell, parent)) {
    return (
      rule(`${me}:not(:empty),${me}>.r`, ["display:contents"]) +
      rule(`${me}:empty`, ["display:none"]) +
      rule(`${me}>.r>*`, ["isolation:isolate"])
    );
  }
  const outside = [...around, "isolation:isolate"];
  const grid = gridFlow(cell);
  if (grid) {
    return gridListRules(me, cell, outside, grid);
  }
  if (!isBlock(cell)) {
    // In a row of a table, each of its rows has a column of that.
    const flow =
      cell.column && isRowList(cell)
        ? ["display:grid", "grid:minmax(0,1fr)/subgrid"]
        : [
            "display:flex",
            directionOf(cell),
            `gap:${px(look.gap)}`,
            ...(isOpenChoice(cell.box) ? roomOf(cell) : []),
          ];
    const hidesEmpty = isRowList(cell) && cell.box.wraps === true;
    return (
      rule(hidesEmpty ? `${me}:not(:empty)` : me, [...outside, ...flow]) +
      (hidesEmpty ? rule(`${me}:empty`, ["display:none"]) : "") +
      rule(`${me}>.r`, ["display:contents"]) +
      // Every row is a thing of its own, as the others are by `contain`.
      rule(`${me}>.r>*`, ["isolation:isolate"]) +
      // Code gives nobody a place on paper. There can be more of them than one line has room for.
      (cell.box.placed
        ? `@media print{${rule(me, ["flex:0 1 auto", "min-width:0", "flex-wrap:wrap"])}}`
        : "")
    );
  }
  return (
    rule(me, [...outside, `margin-bottom:${px(-look.gap)}`]) +
    rule(`${me}>.r`, [
      // Only with this, it can say over which others it lies. A layer of its own it is already, by `contain`.
      "position:relative",
      "display:flex",
      "flex-direction:column",
      "contain:layout style",
      `padding-bottom:${px(look.gap)}`,
    ]) +
    // Only the rows of a long list say which one they are. There, all of them are equally high.
    rule(`${me}>.r[aria-posinset]>*`, longRow(cell))
  );
}
function gridListRules(
  me: string,
  cell: Cell,
  outside: readonly string[],
  grid: readonly string[],
): string {
  const virtual =
    cell.pitch === undefined
      ? ""
      : rule(`${me}[data-cols]`, ["display:block", "position:relative"]) +
        rule(`${me}[data-cols]>.r`, [
          "position:absolute",
          "display:grid",
          "grid:1fr/minmax(0,1fr)",
          `height:${px(cell.pitch - cell.look.gap)}`,
          "contain:layout style",
        ]) +
        rule(`${me}>.r[aria-posinset]>*`, longRow(cell)) +
        `@media print{${rule(`${me}[data-cols]`, ["display:grid!important", "height:auto!important"])}${rule(`${me}[data-cols]>.r`, ["display:contents!important"])}}`;
  return (
    rule(`${me}:not(:empty),${me}[data-cols]`, [...outside, ...grid]) +
    rule(`${me}:empty:not([data-cols])`, ["display:none"]) +
    rule(`${me}:not([data-cols])>.r`, ["display:contents"]) +
    rule(`${me}>.r>*`, ["isolation:isolate"]) +
    virtual
  );
}
