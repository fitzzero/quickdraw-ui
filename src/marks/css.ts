// The style sheets for words that stand out in a text. They come along with the first of those, so a page without any has none.
import { isUsed } from "#bones/tree";
import type { MarksKit } from "#engine/marks";
import { type Cell, type Cells, showsWords } from "#engine/page";
import { markOf, QUIET, type Tag } from "#marks/look";
import { css } from "#twin/color";
import { bothOf } from "#twin/sheets";

const TAGS: readonly Tag[] = ["b", "code"];
/** The same for many boxes stands there once. */
function rulesFor(
  cells: readonly Cell[],
  says: (cell: Cell, tag: Tag) => readonly string[],
): string {
  const rules = new Map<string, string[]>();
  for (const cell of cells) {
    for (const tag of showsWords(cell) && !isUsed(cell.box.kind) ? TAGS : []) {
      const own = says(cell, tag).join(";");
      rules.set(own, [...(rules.get(own) ?? []), `.b${cell.id} ${tag}`]);
    }
  }
  return [...rules]
    .filter(([own]) => own !== "")
    .map(([own, where]) => `${where.join(",")}{${own}}`)
    .join("\n");
}
/**
 * None of them makes its line higher, however large its letters are: without a height of their own, they count for nothing there. And
 * code that goes on in the next line looks there as if it began anew.
 */
const BASE = `.qd :is(b,code){line-height:0}
.qd code{text-transform:none;-webkit-box-decoration-break:clone;box-decoration-break:clone}
`;
const sizes = (cells: readonly Cell[]): string =>
  BASE +
  rulesFor(cells, ({ look }, tag) => {
    const { font, by, weight, round = 0, pad = 0 } = markOf(look, tag);
    return [
      // A weight of its own, or a browser would give it one: `b` is `bolder` there.
      ...(weight === undefined ? [] : [`font-weight:${weight}`]),
      ...(font === undefined ? [] : [`font-family:${font}`]),
      ...(by === 1 ? [] : [`font-size:${Math.round(by * 1e6) / 1e6}em`]),
      ...(round > 0 ? [`border-radius:${round}px`] : []),
      ...(pad > 0 ? [`padding:0 ${pad}px`] : []),
    ];
  });
function colors(cells: readonly Cell[]): string {
  const behind = ({ look }: Cell, tag: Tag): string => {
    const { fill = tag === "code" ? undefined : 0 } = markOf(look, tag);
    return fill === undefined
      ? `color-mix(in srgb,currentcolor ${QUIET * 100}%,transparent)`
      : fill % 256 > 0
        ? css(fill)
        : "";
  };
  const all = rulesFor(cells, (cell, tag) => {
    const [{ ink }, fill] = [markOf(cell.look, tag), behind(cell, tag)];
    return [
      ...(ink === undefined ? [] : [`color:${css(ink)}`]),
      ...(fill === "" ? [] : [`background:${fill}`]),
    ];
  });
  // In a theme of somebody's own, no fill is left. So an outline says where it was, as around every box there.
  const edges = rulesFor(cells, (cell, tag) =>
    behind(cell, tag) === "" ? [] : ["outline:1px solid CanvasText"],
  );
  return edges === "" ? all : `${all}\n@media (forced-colors:active){${edges}}`;
}
/** Every box of a page, those of its rows too. */
const allOf = ({ cells }: Cells): readonly Cell[] =>
  cells.flatMap((cell) => [cell, ...(cell.rows ? allOf(cell.rows) : [])]);
export const sheets: MarksKit["sheets"] = (page, night, make) => [
  make(sizes(allOf(page))),
  ...bothOf(page, night, make)((side) => colors(allOf(side)), true),
];
