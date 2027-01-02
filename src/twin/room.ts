// How big a box is in the one around it, and where it sits there, as CSS. The engine says the same in layout.ts.
import type { Sits, Way } from "#bones/place";
import { looksLikeField } from "#bones/tree";
import { cutsOff } from "#engine/list";
import {
  type Cell,
  type Cells,
  isHollow,
  isLifted,
  isRowList,
  isSlider,
  leastOf,
} from "#engine/page";
import { tableKit } from "#engine/table-kit";
import { fillsLine, type Grid, gridOf, isFlatList, leastRest } from "#engine/wraps";

const px = (size: number): string => `${size}px`;
export const wideOf = (cell: number): string => `--qd-w${cell}`;
export const isFlatRowList = (cell: Cell, around?: Cell): boolean => isFlatList(cell, around);

/** CSS Grid rules for a uniform card container or card list, when `cell` forms one. */
export function gridFlow(cell: Cell, list?: Cells): readonly string[] | undefined {
  const grid = gridOf(cell, list);
  return grid ? gridRules(cell, grid) : undefined;
}
function gridRules({ look: { gap } }: Cell, { wide, teller, isRest }: Grid): readonly string[] {
  const min = `min(100%,var(${wideOf(teller.id)},${px(wide)}))`;
  const tracks = isRest ? `repeat(auto-fit,minmax(${min},1fr))` : `repeat(auto-fill,${min})`;
  return [
    "display:grid",
    `grid-template-columns:${tracks}`,
    "grid-auto-rows:max-content",
    "align-content:start",
    ...(gap > 0 ? [`gap:${px(gap)}`] : []),
  ];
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

/** With larger letters, a row is as high as its words. Only in a very long list, all of them are equally high. */
export const longRow = ({ pitch, rows, look }: Cell): readonly string[] =>
  pitch !== undefined && rows?.cells[0]?.grows
    ? [`height:${px(pitch - look.gap)}`, ...(cutsOff(rows) ? ["overflow:clip"] : [])]
    : [];

/** How big a box is in the one around it, and where it sits there. */
export function placeIn(cell: Cell, around: Cell, list?: Cells): readonly string[] {
  if (cell.stands) {
    return [];
  }
  if (cell.column) {
    // In a table, it stands in its column as in any other one, and in its row as in any other one.
    const across = acrossRules(cell, 0).map((says) => says.replace(/^align-self/, "justify-self"));
    const place = tableKit().sheet?.placeInRow(cell, around) ?? [];
    return [...place, ...across, ...acrossRules(cell, 1)];
  }
  if (!isLifted(cell) && gridOf(around, cell.up >= 0 ? list : undefined)) {
    return [
      "width:100%",
      "min-width:0",
      ...acrossRules(cell, 1, true),
      ...(tableKit().sheet?.coverOf(cell) ?? []),
    ];
  }
  const rules = ([0, 1] as const).flatMap((way) =>
    !isLifted(cell) && around.along === way
      ? alongRules(cell, way, around.wraps)
      : acrossRules(cell, way, around.wraps),
  );
  return [...rules, ...(tableKit().sheet?.coverOf(cell) ?? [])];
}
/** A browser gives a field a width of its own, which no drawing knows about. And a choice would be as wide as its widest option. */
const isLoose = ({ box, rows }: Cell, way: Way): boolean =>
  !rows && looksLikeField(box.kind) && way === 0;

/** `isInLines` says that the row around it goes on in a new line when it has no room left. */
function alongRules(cell: Cell, way: Way, isInLines = false): string[] {
  if (way === 0 ? fillsLine(cell) : cell.box.rest) {
    return restRules(cell, way, isInLines);
  }
  const [, , max] = WORDS[way];
  const [given, shrinks] = [cell.size[way], way === 1 && cell.shrinks];
  const gives = way === 0 && !isInLines ? cell.gives : undefined;
  return [
    `flex:${shrinks || gives ? "0 1 auto" : "none"}`,
    ...(isInLines ? [`${max}:100%`] : []),
    ...(given >= 0 ? [sizeRule(cell, way, px(given))] : []),
    // In a table, a browser would count only its longest word otherwise, although all of them stand in one line.
    ...(gives === false ? ["width:max-content"] : []),
    ...leastRules(cell, way),
  ];
}
/** How small it can get. What gives way does so until nothing is left of it, unless its look says otherwise. */
function leastRules(cell: Cell, way: Way): readonly string[] {
  const [size, min] = WORDS[way];
  const least = cell.size[way] >= 0 ? 0 : leastOf(cell, way);
  if (least > 0) {
    return [`${isLoose(cell, way) ? size : min}:${px(least)}`];
  }
  const canZero = way === 1 ? cell.shrinks : cell.clamp !== undefined || cell.holdsClamp === true;
  return canZero ? [`${min}:0`] : [];
}
/** What scrolls below the head of a table is larger than its place. */
const beyond = (cell: Cell, way: Way): number => tableKit().sheet?.beyond(cell, way) ?? 0;
function restRules(cell: Cell, way: Way, isInLines: boolean): string[] {
  const [, min] = WORDS[way];
  const { wants = 0, grows, holds } = cell;
  const isWanted = way === 0 ? isInLines && cell.box.rest === true : wants > 0;
  // Where the field stands one step further in, it says that itself, and the box around it is as wide as its padding.
  const width = isLoose(cell, way) && !isHollow(cell) ? ["width:0"] : [];
  const least = leastRestRule(cell, way, isWanted);
  // Where a column scrolls, nobody knows how high all of it is. A part of that would be as high as what is in the box. For a slider, that
  // would be its padding.
  const from = isWanted && way === 1 && (holds || isSlider(cell)) ? "0px" : "0%";
  return [`flex:${REST} 1 ${from}`, ...(way === 1 && grows ? [] : [`${min}:${least}`]), ...width];
}
function leastRestRule(cell: Cell, way: Way, isWanted: boolean): string {
  const wanted = way === 0 ? leastRest(cell) : (cell.wants ?? 0);
  const own = (isWanted ? wanted : 0) + beyond(cell, way);
  if (own <= 0) {
    return "0";
  }
  if (way === 1) {
    return px(own);
  }
  const teller = (isRowList(cell) ? cell.rows?.cells[0] : undefined) ?? cell;
  const minWide = teller.size[0] >= 0 ? `var(${wideOf(teller.id)},${px(own)})` : px(own);
  return `min(100%,${minWide})`;
}
/** Neither a line nor a box that grows knows how high it may get. What lies on top does. */
const isOpen = (cell: Cell, way: Way, isInLines = false): boolean =>
  way === 1 && !isLifted(cell) && (isInLines || cell.grows === true);

function minAcrossRules(cell: Cell, way: Way, least: number, min: string): readonly string[] {
  if (isLoose(cell, way) && cell.sits[way] === "fill") return ["min-width:100%"];
  if (least > 0) return [`${min}:${px(least)}`];
  const canZero =
    way === 0 && !isLoose(cell, way) && (cell.clamp !== undefined || cell.holdsClamp === true);
  return canZero ? ["min-width:0"] : [];
}
function acrossRules(cell: Cell, way: Way, isInLines?: boolean): string[] {
  const [, min, max] = WORDS[way];
  const [given, sits] = [cell.size[way], cell.sits[way]];
  const isDown = isLifted(cell) && way === 1;
  const least = leastOf(cell, way);
  const most = isOpen(cell, way, isInLines) ? [] : [`${max}:${mostAcross(cell, way)}`];
  if (given >= 0) {
    return givenAcross(cell, way, { isDown, least, most });
  }
  const filled =
    isDown && sits === "fill" ? ["flex:1 1 0%", ...(least > 0 ? [] : [`${min}:0`])] : [];
  return [
    ...(sits === "fill" ? filled : [...most, ...(isDown ? downRules(sits) : [])]),
    ...(isLoose(cell, way) ? [`width:${px(least)}`] : []),
    // The other way round, Chrome would make a box that is as wide as what is in it as wide as the widest of all letters.
    ...minAcrossRules(cell, way, least, min),
    ...(isDown ? [] : [`align-self:${SIDE[sits]}`]),
  ];
}
/** On top of something, a box that gets wider with its words still leaves some of that to be seen. */
export const mostAcross = ({ over, size }: Cell, way: Way): string =>
  way === 0 && over && size[0] >= 0
    ? `min(100%,max(${px(over.drawn)},100% - ${px(over.free)}))`
    : "100%";
interface Across {
  readonly isDown: boolean;
  readonly least: number;
  readonly most: readonly string[];
}
function givenAcross(cell: Cell, way: Way, { isDown, least, most }: Across): string[] {
  const [, min] = WORDS[way];
  const [size, sits] = [sizeRule(cell, way, px(cell.size[way])), cell.sits[way]];
  if (isDown && cell.holds) {
    return [size, ...(least > 0 ? [`${min}:${px(least)}`] : []), ...downRules(sits)];
  }
  const place = isDown
    ? downRules(sits)
    : [`align-self:${sits === "fill" ? "flex-start" : SIDE[sits]}`];
  return [size, ...most, ...place];
}
/** The size that a drawing gives a box. What lies on top and holds others is only as high as those, and at most this. */
export function sizeRule(cell: Cell, way: Way, given: string): string {
  const [size, , max] = WORDS[way];
  return way === 1 && isLifted(cell) && cell.holds
    ? `${max}:min(${given},100%)`
    : `${size}:${given}`;
}
/** What lies over a box stands in a column of its own, which is as high as that box. */
const downRules = (sits: Sits): string[] => [
  "flex:none",
  ...(sits === "middle" ? ["margin-block:auto"] : sits === "end" ? ["margin-top:auto"] : []),
];
