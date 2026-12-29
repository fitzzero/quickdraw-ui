// A box by itself, beside all pages and parts, as while it hangs on a hand. It looks as it did on its page.
import { freeName } from "#board/fit";
import { now } from "#board/follow";
import { type Laid, layPage } from "#board/lay";
import type { Rect } from "#board/rect";
import { lookingAfter } from "#board/states";
import type { Change } from "#bones/act";
import { entryAt, nameIn } from "#bones/address";
import { change } from "#bones/change";

/** As large as this. Nothing comes back when there is no such box, or when it lies on the board anyway. */
export function byItself(
  { tree, means }: Laid,
  path: string,
  { wide, high }: Pick<Rect, "wide" | "high">,
): Laid | undefined {
  const name = nameIn(path);
  if (path === name) {
    return undefined;
  }
  // It's often called like the part that it shows, and here both lie beside each other. So that one gets another name, and
  // the box goes on showing it.
  const first: readonly Change[] = tree.boxes.some((one) => one.name === name)
    ? [{ do: "rename", box: name, name: freeName(name, tree.boxes) }]
    : [];
  const { tree: others, moved } = change(tree, first);
  const from = now(path, moved);
  const before = entryAt(others, from)?.box;
  if (!before) {
    return undefined;
  }
  const { rest: _rest, at: _at, over: _over, placed: _placed, ...own } = before;
  const box = { ...own, wide: Math.ceil(wide), high: Math.floor(high) };
  // It shows the same state there, and so do those in it.
  const looking = lookingAfter(means, [...first, { do: "move", box: from, into: "" }]);
  return layPage({ boxes: [box, ...others.boxes], arrows: [] }, name, looking);
}
