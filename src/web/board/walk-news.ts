// What has come with a step, in words. Whoever hears a board, and doesn't see it, knows by that what the step shows.
import { isGiven, wordFor } from "#board/labels";
import { cellAt, type Laid, numberOf, pathOf } from "#board/lay";
import { boxNamed, endsOf, isArrow, isLater, type Moment } from "#board/walk";
import { arrowAt, nameIn } from "#bones/address";
import { type Box, isPart } from "#bones/tree";
import { nameOf } from "#engine/page";
import type { Surface } from "#web/board/surface";

/** Of all that stands in a box, one hears so much at most. Or it would take too long. */
const MOST = 4;

/** At the step that the surface shows. Without anything new, there is nothing to say. */
export function newsSaid(surface: Surface, { news, later }: Moment): string {
  const tree = surface.copy.shown;
  const all = news.map((name) => {
    if (isArrow(name)) {
      const [from = "", to = ""] = endsOf(name).map(nameIn);
      const does = arrowAt(tree, name)?.does ?? "";
      return [`an arrow from ${from} to ${to}`, ...(does === "" ? [] : [quoted(does)])];
    }
    const { path = name, is } = boxNamed(tree, name) ?? {};
    const laid = surface.sheetNamed(path.split(".")[0])?.laid;
    return [...(laid ? saidIn(laid, path, later) : [nameIn(path)]), ...(is ? [is] : [])];
  });
  return all.length === 0 ? "" : `Now there: ${all.map((one) => one.join(", ")).join("; ")}.`;
}
/** A box by its name, with the words that stand in it. */
function saidIn({ page, part }: Laid, path: string, later: ReadonlySet<string>): readonly string[] {
  const at = numberOf(page, path);
  if (at < 0) {
    return [nameIn(path)];
  }
  const { end, box } = cellAt(page, at);
  // Some boxes show their own name. One needn't hear that twice.
  const own = new Set(["", box.name, nameOf(box)]);
  const words = page.cells.slice(at, end).flatMap((cell) => {
    const says = part.words[cell.at] ?? "";
    const isSeen = part.isThere[cell.at] && !isLater(later, pathOf(page, cell.at));
    return isSeen && !own.has(says) ? [quoted(says)] : [];
  });
  const rest = words.length - MOST;
  return [
    ...called(box, words.length > 0),
    ...words.slice(0, MOST),
    ...(rest > 0 ? [`and ${rest} more`] : []),
  ];
}
/** In a back end, one also hears what it is. And a name such as "Box 2" says less than the words in there. */
function called(box: Box, hasWords: boolean): readonly string[] {
  const { name, kind } = box;
  if (isGiven(box)) {
    return hasWords ? [] : [wordFor(kind)];
  }
  return kind && isPart(kind) ? [name, kind] : [name];
}
const quoted = (words: string): string => `"${words}"`;
