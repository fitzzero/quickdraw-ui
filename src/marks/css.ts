// The style sheets for words that stand out in a text. They come along with the first of those, so a page without any has none.
import { isUsed } from "#bones/tree";
import type { MarksKit } from "#engine/marks";
import { type Cell, type Cells, showsWords } from "#engine/page";
import { lineBelow, type Marked, markOf, QUIET, type Tag } from "#marks/look";
import type { Full } from "#skin/skin";
import { css } from "#twin/color";
import { bothOf } from "#twin/sheets";

const TAGS: readonly Tag[] = ["a", "b", "code"];
/** The same for many boxes stands there once. `when` goes behind the selector. */
function rulesFor(
  cells: readonly Cell[],
  says: (cell: Cell, tag: Tag) => readonly string[],
  when = "",
): string {
  const rules = new Map<string, string[]>();
  for (const cell of cells) {
    for (const tag of showsWords(cell) && !isUsed(cell.box.kind) ? TAGS : []) {
      const own = says(cell, tag).join(";");
      rules.set(own, [...(rules.get(own) ?? []), `.b${cell.id} ${tag}${when}`]);
    }
  }
  return [...rules]
    .filter(([own]) => own !== "")
    .map(([own, where]) => `${where.join(",")}{${own}}`)
    .join("\n");
}
const mediaRule = (when: string, rules: string): string =>
  rules === "" ? "" : `@media ${when}{${rules}}`;
const sheetOf = (all: readonly string[]): string => all.filter((one) => one !== "").join("\n");
/**
 * None of them makes its line higher, however large its letters are: without a height of their own, they count for nothing there. And
 * what goes on in the next line looks there as if it began anew. While the engine draws, nothing lies behind them here. Then Chrome would
 * take the room at the end of a line for a box of its own, unless there is a picture that nobody sees.
 *
 * Where a line ends in them, the text around them says. A page has a rule for each `a`, and with that one, a link would still end a line
 * while the ruler wants to know how wide all of the text is in one (`inOnePiece`), and a column of a table would be narrower than the
 * longest word in it.
 *
 * A ring stands outside of a link, also in what scrolls: there is no room for it between the letters. A link that is a box has the class
 * of that, such as `b12`.
 */
const BASE = `.qd :is(b,code,a:not([class^=b])){line-height:0;white-space:inherit;overflow-wrap:inherit;background-image:linear-gradient(#0000,#0000);-webkit-box-decoration-break:clone;box-decoration-break:clone}
.qd code{text-transform:none}
.qd a:not([class^=b]):focus-visible{outline-offset:1px}`;
const LINE = "text-decoration-line:underline";
/** What a style sheet says about the line below a link. Without its last word, each browser would leave out other letters. */
function lineIn(look: Full, link: Marked): readonly string[] {
  const { thick, far } = lineBelow(look, link);
  return [
    ...(link.under ? [LINE] : []),
    `text-decoration-thickness:${thick}px`,
    `text-underline-offset:${far}px`,
    "text-decoration-skip-ink:none",
  ];
}
const sizes = (cells: readonly Cell[]): string =>
  sheetOf([
    BASE,
    rulesFor(cells, ({ look }, tag) => {
      const own = markOf(look, tag);
      const { font, by, weight, round = 0, pad = 0 } = own;
      return [
        // A weight of its own, or a browser would give it one: `b` is `bolder` there.
        ...(weight === undefined ? [] : [`font-weight:${weight}`]),
        ...(font === undefined ? [] : [`font-family:${font}`]),
        ...(by === 1 ? [] : [`font-size:${Math.round(by * 1e6) / 1e6}em`]),
        ...(round > 0 ? [`border-radius:${round}px`] : []),
        ...(pad > 0 ? [`padding:0 ${pad}px`] : []),
        ...(tag === "a" ? lineIn(look, own) : []),
      ];
    }),
    // On paper, a color can be a grey like any other. So each link has its line there.
    mediaRule(
      "print",
      rulesFor(cells, ({ look }, tag) =>
        tag === "a" && !markOf(look, tag).under ? [`${LINE}!important`] : [],
      ),
    ),
  ]);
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
  /** What is different while a hand is on a link. */
  const lit = ({ look }: Cell, tag: Tag): readonly string[] => {
    const [{ ink, fill, under }, now] = [markOf(look, tag), markOf(look, tag, true)];
    return [
      ...(now.ink === undefined || now.ink === ink ? [] : [`color:${css(now.ink)}`]),
      ...(now.fill === undefined || now.fill === fill ? [] : [`background:${css(now.fill)}`]),
      ...(now.under === under ? [] : [now.under ? LINE : "text-decoration-line:none"]),
    ];
  };
  // In a theme of somebody's own, no fill is left. So an outline says where it was, as around every box there. And a link looks like all
  // others there, also one that calls a function.
  const edges = rulesFor(cells, (cell, tag) =>
    tag === "a"
      ? ["color:LinkText!important", `${LINE}!important`]
      : behind(cell, tag) === ""
        ? []
        : ["outline:1px solid CanvasText"],
  );
  return sheetOf([
    all,
    mediaRule("(hover:hover)", rulesFor(cells, lit, ":hover")),
    rulesFor(cells, lit, ":active"),
    mediaRule("(forced-colors:active)", edges),
  ]);
}
/** Every box of a page, those of its rows too. */
const allOf = ({ cells }: Cells): readonly Cell[] =>
  cells.flatMap((cell) => [cell, ...(cell.rows ? allOf(cell.rows) : [])]);
export const sheets: MarksKit["sheets"] = (page, night, make) => [
  make(sizes(allOf(page))),
  ...bothOf(page, night, make)((side) => colors(allOf(side)), true),
];
