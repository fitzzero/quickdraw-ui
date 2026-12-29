// The look of a page as CSS, in three style sheets: sizes and places, what a browser always draws by
// itself, and all other colors. While the engine draws a page, the last one is off, and the twin
// lies on top of the picture unseen.
//
// The first one is the rule for sizes of a drawing: across, a box fills the box around it. Along,
// it's as big as what is inside. In a row, a button and its like stand in the middle instead, which
// `sits` says already. A size, `rest` or a place says otherwise. The browser follows it
// here, and the engine follows the same rule by itself.
import type { Sits, Way } from "#bones/place";
import { isUsed } from "#bones/tree";
import { letteringOf } from "#engine/face";
import { highWith } from "#engine/lines";
import {
  canBePressed,
  type Cell,
  type Cells,
  hasOffInk,
  isBlock,
  isFace,
  isHanging,
  isHollow,
  isLifted,
  isRolling,
  isScroller,
  leastOf,
  type Page,
} from "#engine/page";
import { type Color, type Letters, type Off, type Skin, SWITCH } from "#skin/skin";
import { standRules } from "#twin/beside";
import { css } from "#twin/color";
import { hintOf, ITSELF, offOf } from "#twin/off";
import { HIGH, SHOWS } from "#twin/shown";

const px = (size: number): string => `${size}px`;
const rule = (where: string, says: readonly string[]): string =>
  says.length === 0 ? "" : `${where}{${says.join(";")}}`;
const edgeOf = (line: number, color: Color): string => `inset 0 0 0 ${px(line)} ${css(color)}`;
const fontOf = ({ font, size, weight, line, track, caps }: Letters): string =>
  `font:${weight} ${px(size)}/${px(line)} ${font}` +
  (track ? `;letter-spacing:${px(track)}` : "") +
  (caps ? ";text-transform:uppercase" : "");

/** Every box of a page with the one around it, and the list that it's in. The boxes of its rows too. */
function* cellsOf(
  list: Cells,
  outer?: Cell,
): Generator<readonly [Cell, around: Cell | undefined, list: Cells]> {
  const { cells } = list;
  for (const cell of cells) {
    const around = cells[cell.up] ?? outer;
    yield [cell, around, list];
    if (cell.rows) {
      yield* cellsOf(cell.rows, around);
    }
  }
}

// --- sizes and places

/** Whether code can give a picture to one of its boxes. */
const hasFaces = (page: Page): boolean => [...cellsOf(page)].some(([cell]) => isFace(cell));

const sheetOf = (all: readonly (string | undefined)[]): string => all.filter(Boolean).join("\n");
/** The rules for sizes and places. They always hold. */
export const sizes = (page: Page): string =>
  sheetOf([
    ...BASE,
    ...namesOf(page.skin),
    ...(hasFaces(page) ? FACES : []),
    ...[...cellsOf(page)].map(
      ([cell, around, list]) =>
        sizesOf(cell, around) +
        (cell.stands ? standRules(`.b${cell.id}`, list, cell) : "") +
        nameRule(`.b${cell.id}`, cell, page.skin),
    ),
  ]);

const BASE = [
  // Its own layers: nothing on the page around it can come between them. And without `will-change`,
  // Chrome gives letters colored edges on some screens, which the engine doesn't.
  ".qd{position:relative;isolation:isolate;will-change:transform;overflow:hidden;-webkit-text-size-adjust:none;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}",
  // Words can't be seen until the sheet with the colors says so. Without the shadow, Safari would
  // leave color emoji behind.
  ".qd{color:transparent;text-shadow:0 0 0 transparent}",
  ":where(.qd,.qd *){box-sizing:border-box;margin:0}",
  ":where(.qd button,.qd input,.qd textarea,.qd dialog){appearance:none;border:0;padding:0;background:none;color:inherit;font:inherit;border-radius:0;text-align:start;text-shadow:inherit}",
  ":where(.qd input,.qd textarea)::placeholder{color:inherit;opacity:1}",
  // The bar only takes room while there are more lines than fit.
  ":where(.qd textarea){display:block;resize:none;overflow:hidden auto;scrollbar-width:thin;white-space:pre-wrap;overflow-wrap:anywhere}",
  // What the engine draws.
  ".qd>canvas{position:absolute;left:0;top:0;pointer-events:none}",
  ":where(.qd h1,.qd h2,.qd p,.qd span:not(.in),.qd button,.qd a){white-space:pre-wrap;overflow-wrap:anywhere;text-decoration:none;color:inherit}",
  ".qd [hidden]{display:none!important}",
  ".qd button,.qd a,.qd [data-press]{cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}",
  // A finger that goes up or down scrolls the page, and all others are for what lies below it.
  ".qd :is([data-used],[data-pointed]){touch-action:pan-y}.qd [data-used]{-webkit-user-select:none;user-select:none}",
  // An iPhone shows what nobody can use half as strong. Here the skin says how it looks.
  ".qd :disabled,.qd [aria-disabled=true]{cursor:default;opacity:1}",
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
  ".qd .o>*{pointer-events:auto}",
  ".qd dialog.o{pointer-events:auto}",
  ".qd dialog.o:not([open]){display:none}",
  ".qd [role=switch]{position:relative}",
  // A menu at its button has its place in the box below by itself, because it has to find its button in there.
  ".qd .n{display:contents}",
  ".qd .n>*{position:absolute;z-index:3}",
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
  // Where the padding stands one step further in, the corner is that of the box.
  const [padX, padY] = isHollow(cell) ? [0, 0] : [look.padX, look.padY];
  const top = (named === "edge" ? -line / 2 : 2) - padY;
  return rule(`${me}::before`, [`margin:${px(top)} 0 0 ${px(8 - padX)}`]);
}

function sizesOf(cell: Cell, around: Cell | undefined): string {
  const { id, look, rows } = cell;
  const me = `.b${id}`;
  const isPlaced = cell.carries || isFace(cell);
  const place = around
    ? [...(isPlaced ? ["position:relative"] : []), ...placeIn(cell, around)]
    : ["position:absolute", "inset:0"];
  // The corners stand here and not among the colors, because the ring around the focus follows them.
  const outside = [...place, ...(look.round > 0 ? [`border-radius:${px(look.round)}`] : [])];
  if (rows) {
    return listRules(me, cell, outside);
  }
  const inside = cell.holds
    ? [...flowOf(cell), ...roomOf(cell)]
    : [...wordsOf(cell), ...roomOf(cell)];
  const gaps = cell.holds && look.gap > 0 ? spacerRule(insideOf(me, cell), cell) : "";
  const face = isFace(cell) ? faceRules(me, cell) : "";
  if (isScroller(cell)) {
    return scrollerRules(me, cell, outside, inside) + gaps;
  }
  if (isHollow(cell)) {
    // The padding stands one step further in. A browser gives a box at least its padding, and
    // several boxes that share the rest would get unequal shares then.
    const { kind } = cell.box;
    const own = [
      ...(kind === "field" ? ["width:0"] : []),
      // A field for many lines cuts them off there. And the picture of a box stands in there, with the same corners.
      ...(kind === "field" || isFace(cell) ? ["border-radius:inherit"] : []),
    ];
    return (
      rule(me, [...outside, "display:flex"]) +
      rule(insideOf(me, cell), ["flex:1 1 0%", "min-width:0", ...own, ...inside]) +
      growRules(insideOf(me, cell), cell) +
      paperRules(me, cell) +
      gaps +
      face
    );
  }
  return rule(me, [...outside, ...inside]) + gaps + face;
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
const insideOf = (me: string, cell: Cell): string =>
  isScroller(cell) ? `${me}>.${viewOf(cell)}>.in` : isHollow(cell) ? `${me}>.in` : me;

/** How the boxes in it follow each other. */
const flowOf = ({ along, look }: Cell): string[] => [
  "display:flex",
  `flex-direction:${along === 0 ? "row" : "column"}`,
  ...(look.gap > 0 ? [`gap:${px(look.gap)}`] : []),
];
const roomOf = ({ look: { padY, padX, lead } }: Cell): string[] => [
  `padding:${px(padY)} ${px(padX)}${lead > 0 ? ` ${px(padY)} ${px(padX + lead)}` : ""}`,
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
  const { along, look, box } = cell;
  const isAcross = box.scrolls !== undefined && along === 0;
  // Backwards, a browser begins at the end and stays there, without any script. What is in it doesn't turn around,
  // because all of it stands in one element. From there up, the browser counts below zero.
  const [flow, own] = isHanging(cell)
    ? [["display:flex", `flex-direction:${isAcross ? "row" : "column"}-reverse`], ["flex:none"]]
    : [[], []];
  const view = isAcross
    ? ["overflow:auto hidden", "overscroll-behavior-x:contain", "scrollbar-width:none"]
    : [
        "overflow:hidden auto",
        "overscroll-behavior-y:contain",
        // The player keeps what one sees in its place, and in every browser the same way.
        "overflow-anchor:none",
        // Otherwise Chrome paints it into the page around it, where a pixel of the page is one of the screen.
        // When the player scrolls and rows come at once, it can then show the old ones at the new place.
        "will-change:scroll-position",
        ...(box.scrolls
          ? ["scrollbar-width:thin", "scrollbar-gutter:stable"]
          : ["scrollbar-width:none"]),
      ];
  const whole = isAcross
    ? ["min-width:100%", "width:max-content", "height:100%"]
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
function listRules(me: string, cell: Cell, around: readonly string[]): string {
  const { along, look } = cell;
  const outside = [...around, "isolation:isolate"];
  if (!isBlock(cell)) {
    const flow = `flex-direction:${along === 0 ? "row" : "column"}`;
    return (
      rule(me, [...outside, "display:flex", flow, `gap:${px(look.gap)}`]) +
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
    ])
  );
}

const SIDE: Readonly<Record<Sits, string>> = {
  fill: "stretch",
  start: "flex-start",
  middle: "center",
  end: "flex-end",
};
const WORDS = [
  ["width", "min-width", "max-width"],
  ["height", "min-height", "max-height"],
] as const;
/** Far more than the 1 of a spacer. */
const REST = 1_000_000;

/** How big a box is in the one around it, and where it sits there. */
const placeIn = (cell: Cell, around: Cell): readonly string[] =>
  cell.stands
    ? []
    : ([0, 1] as const).flatMap((way) =>
        !isLifted(cell) && around.along === way ? alongRules(cell, way) : acrossRules(cell, way),
      );
/** A browser gives a field a width of its own, which no drawing knows about. */
const isLoose = ({ box }: Cell, way: Way): boolean => box.kind === "field" && way === 0;

function alongRules(cell: Cell, way: Way): string[] {
  const [size, min] = WORDS[way];
  if (cell.box.rest) {
    // Where the field stands one step further in, it says that itself, and the box around it is as wide as its padding.
    const width = isLoose(cell, way) && !isHollow(cell) ? ["width:0"] : [];
    return [`flex:${REST} 1 0%`, `${min}:0`, ...width];
  }
  const shrinks = way === 1 && cell.shrinks;
  const flex = shrinks ? "flex:0 1 auto" : "flex:none";
  const given = cell.size[way];
  if (given >= 0) {
    return [flex, `${size}:${px(given)}`, ...(shrinks ? [`${min}:0`] : [])];
  }
  const least = leastOf(cell, way);
  return [
    flex,
    ...(least > 0
      ? [`${isLoose(cell, way) ? size : min}:${px(least)}`]
      : shrinks
        ? [`${min}:0`]
        : []),
  ];
}
function acrossRules(cell: Cell, way: Way): string[] {
  const [, min, max] = WORDS[way];
  const [given, sits] = [cell.size[way], cell.sits[way]];
  const isDown = isLifted(cell) && way === 1;
  const least = leastOf(cell, way);
  if (given >= 0) {
    return givenAcross(cell, way, isDown, least);
  }
  const width = isLoose(cell, way) ? [sits === "fill" ? "width:100%" : `width:${px(least)}`] : [];
  const filled =
    isDown && sits === "fill" ? ["flex:1 1 0%", ...(least > 0 ? [] : [`${min}:0`])] : [];
  return [
    ...(sits === "fill" ? filled : [`${max}:100%`, ...(isDown ? downRules(sits) : [])]),
    ...width,
    ...(least > 0 ? [`${min}:${px(least)}`] : []),
    ...(isDown ? [] : [`align-self:${SIDE[sits]}`]),
  ];
}
function givenAcross(cell: Cell, way: Way, isDown: boolean, least: number): string[] {
  const [size, min, max] = WORDS[way];
  const [given, sits] = [cell.size[way], cell.sits[way]];
  if (isDown && cell.holds) {
    return [
      `${max}:min(${px(given)},100%)`,
      ...(least > 0 ? [`${min}:${px(least)}`] : []),
      ...downRules(sits),
    ];
  }
  const place = isDown
    ? downRules(sits)
    : [`align-self:${sits === "fill" ? "flex-start" : SIDE[sits]}`];
  return [`${size}:${px(given)}`, `${max}:100%`, ...place];
}
/** What lies over a box stands in a column of its own, which is as high as that box. */
const downRules = (sits: Sits): string[] => [
  "flex:none",
  ...(sits === "middle" ? ["margin-block:auto"] : sits === "end" ? ["margin-top:auto"] : []),
];

// --- what a browser always draws by itself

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
    (hasOffInk(cell) ? rule(`${off},${hintOf(off, cell)}`, [`color:${css(look.off.ink)}`]) : "") +
    (isRolling(cell) ? rule(`.b${id}>.in`, bar) : "")
  );
}

// --- colors

/** All other colors. They're off while the engine draws. */
export function colors(page: Page): string {
  const { paper, flesh } = page.skin;
  const ground = flesh?.css.behind(paper) ?? `background:${css(paper.ground)}`;
  return sheetOf([
    flesh?.css.before,
    rule(".qd", [ground, `color:${css(paper.ink)}`, "text-shadow:none"]),
    rule(".qd ::placeholder", [`color:${css(paper.hint)}`]),
    rule(".qd dialog.o", [`background:${css(paper.shade)}`]),
    ...(hasFaces(page) ? SEEN : []),
    ...[...cellsOf(page)].map(([cell]) => (cell.rows ? "" : colorsOf(cell, page.skin))),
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
    rule(me, [...fill, ...(isApart ? [] : edge), ...(holds ? [] : [`color:${css(look.ink)}`])]),
    isApart ? rule(`${me}::after`, edge) : "",
    name,
    box.kind === "button" || box.kind === "link" ? turnedRules(me, cell) : pressRule(me, cell),
    isUsed(box.kind) ? offRules(me, cell) : "",
  ].join("");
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
/** While somebody presses it, and when it's the one that they have chosen. */
const turnedRules = (me: string, cell: Cell): string => {
  const { box, look } = cell;
  const pressed = [`background:${css(look.pressed)}`];
  return (
    (look.pressed === look.fill ? "" : rule(`${me}:active`, pressed)) +
    rule(
      `${me}[${box.kind === "link" ? "aria-current" : "aria-pressed=true"}]`,
      inState(cell, look.on),
    )
  );
};
/** Nobody can use it. */
function offRules(me: string, cell: Cell): string {
  const { box, look } = cell;
  const off = `${me}${offOf(cell)}`;
  return (
    rule(off, inState(cell, look.off)) +
    (box.kind === "field" && hasOffInk(cell)
      ? rule(hintOf(off, cell), [`color:${css(look.off.ink)}`])
      : "")
  );
}
const inState = ({ look: { line } }: Cell, { fill, edge, ink }: Off): string[] => [
  `background:${css(fill)}`,
  `color:${css(ink)}`,
  ...(line > 0 && edge % 256 > 0 ? [`box-shadow:${edgeOf(line, edge)}`] : []),
];
/** Another box that somebody can press. While they press something in it, only that one looks like it. */
const pressRule = (me: string, cell: Cell): string => {
  const { fill, pressed } = cell.look;
  const others = cell.holdsUsed ? ITSELF : "";
  return canBePressed(cell) && pressed !== fill
    ? rule(`${me}[data-press]:active${others}`, [`background:${css(pressed)}`])
    : "";
};
/** A toggle has no box around it, only its switch and its words. */
function toggleRules(me: string, cell: Cell): string {
  const { line, fill, edge, ink, pressed, off } = cell.look;
  return [
    rule(me, [`color:${css(ink)}`]),
    rule(`${me}::before`, [`background:${css(fill)}`, `box-shadow:${edgeOf(line, edge)}`]),
    rule(`${me}::after`, [`background:${css(edge)}`]),
    rule(`${me}[aria-checked=true]::before`, [`background:${css(pressed)}`]),
    rule(`${me}:disabled`, [`color:${css(off.ink)}`]),
    rule(`${me}:disabled::before`, [
      ...[`background:${css(off.fill)}`, `box-shadow:${edgeOf(line, off.edge)}`],
    ]),
    rule(`${me}:disabled::after`, [`background:${css(off.edge)}`]),
  ].join("");
}
