// Somebody gives everything colors of their own, so that they can read it. A browser takes all of ours away then, and all
// shadows, and it draws the page itself. But our edges are shadows, so without this, a button would be nothing but a word.
import { looksLikeField } from "#bones/tree";
import { type Cell, isChoice, isHollow, isLifted, type Page } from "#engine/page";
import type { Color, Full, Run } from "#skin/skin";
import { cellsOf } from "#twin/css";
import { EMPTY, offOf, WRONG, wrongOf } from "#twin/off";

const isInk = (color: Color | Run): boolean => typeof color === "object" || color % 256 > 0;
/** Whether a look shows where a box ends, by its edge or by its fill, also when that's only so while nobody can use it. */
function hasEdge({ states, line, fill, edge, off, on }: Full): boolean {
  const all = states ? [states.rest, states.off, states.on] : [{ fill, edge }, off, on];
  return all.some((one) => isInk(one.fill) || (line > 0 && isInk(one.edge)));
}
const isSeen = (cell: Cell): boolean => {
  const { kind, placed } = cell.box;
  // A word that code puts into a chart has a fill so that one can read it there, and there are many of them.
  const isWord = placed && !cell.holds && kind === "text";
  const isSure = kind === "button" || looksLikeField(kind) || isLifted(cell);
  return isSure || (!isWord && hasEdge(cell.look));
};
/** An outline takes no room, so nothing stands elsewhere for it. */
const edge = (wide: number, color: string): string =>
  `outline:${wide}px solid ${color};outline-offset:-${wide}px`;

/** The rules for that. They're stronger than those of the look, which come later. */
export function contrast(page: Page): string {
  const [first, ...others] = [...cellsOf(page)].map(([cell]) => cell);
  // A switch has no box around it, and a list is only its rows.
  const seen = others.filter((cell) =>
    cell.box.kind === "toggle" && !cell.holds ? false : !cell.rows && isSeen(cell),
  );
  const entries = seen.filter(({ box }) => looksLikeField(box.kind));
  return [
    "@media (forced-colors:active){",
    // Colors that run into each other would stay, and through what lies on top, all below it would shine.
    rule(first ? [first, ...seen] : [], "background-image:none!important"),
    rule(seen.filter(isLifted), "background:Canvas!important"),
    rule(seen, edge(1, "CanvasText")),
    `.qd [role=switch]::before{background:Canvas!important;${edge(1, "CanvasText")}}`,
    ".qd [role=switch]::after{background:CanvasText!important}",
    ".qd [aria-checked=true]::before{background:Highlight!important}",
    ".qd [aria-checked=true]::after{background:HighlightText!important}",
    // What somebody has chosen. With another fill, a browser would put a patch behind its words.
    `.qd :is([aria-pressed=true],[aria-current]):not(:focus-visible){${edge(3, "Highlight")}}`,
    // It's no color that says that something is wrong, but a thicker edge.
    `.qd [role=switch]${WRONG}::before{${edge(3, "CanvasText")}}`,
    ...entries.map(
      (cell) => `.b${cell.id}${wrongOf(cell)}:not(:focus-visible){${edge(3, "CanvasText")}}`,
    ),
    ".qd :is(:disabled,[aria-disabled=true]){color:GrayText!important;outline-color:GrayText}",
    // There, the element stands one step further in. But the edge is that of its box, and so is the sign of a choice.
    ...entries
      .filter(isHollow)
      .map((cell) => `.b${cell.id}${offOf(cell)}{color:GrayText!important;outline-color:GrayText}`),
    // A browser gives the hint of a field this color by itself.
    entries.some(isChoice) ? `.qd ${EMPTY}{color:GrayText!important}` : "",
    ".qd :focus-visible{outline-color:Highlight!important}",
    "}",
  ]
    .filter(Boolean)
    .join("\n");
}
const rule = (cells: readonly Cell[], says: string): string =>
  cells.length === 0 ? "" : `${cells.map(({ id }) => `.b${id}`).join(",")}{${says}}`;
