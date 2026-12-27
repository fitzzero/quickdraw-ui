// A box in somebody's hand looks as it did on its page, wherever that hand is.
import { type Laid, layPage } from "#board/lay";
import type { Rect } from "#board/rect";
import { lookingAfter } from "#board/states";
import { around, entryAt } from "#bones/address";
import { newDrawn } from "#engine/part";
import { Glide } from "#web/board/glide";
import { NOWHERE, type Sheet } from "#web/board/sheets";

/** A box in somebody's hand, as a page of its own. So it looks the same there as it did before. */
export function inHand(
  { tree, means }: Laid,
  path: string,
  { wide, high }: Rect,
): Sheet | undefined {
  const before = entryAt(tree, path)?.box;
  if (!before || around(path) === "") {
    return undefined;
  }
  const { rest: _rest, at: _at, over: _over, ...own } = before;
  const box = { ...own, wide: Math.ceil(wide), high: Math.floor(high) };
  const others = tree.boxes.filter(({ name }) => name !== box.name);
  // It shows the same state there, and so do those in it.
  const after = lookingAfter(means, [{ do: "move", box: path, into: "" }]);
  const laid = layPage({ boxes: [box, ...others], arrows: [] }, box.name, after);
  const sheet = { name: box.name, box, laid, tops: [], parts: [], glide: new Glide(laid) };
  return { ...sheet, drawn: newDrawn(), place: NOWHERE, at: NOWHERE, isHeld: true };
}
