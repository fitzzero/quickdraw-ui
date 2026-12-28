// A box in somebody's hand looks as it did on its page, wherever that hand is.
import { byItself } from "#board/by-itself";
import type { Laid } from "#board/lay";
import type { Rect } from "#board/rect";
import { newDrawn } from "#engine/part";
import { Glide } from "#web/board/glide";
import { NOWHERE, type Sheet } from "#web/board/sheets";

/** A box in somebody's hand, as a page of its own. So it looks the same there as it did before. */
export function inHand(from: Laid, path: string, rect: Rect): Sheet | undefined {
  const laid = byItself(from, path, rect);
  const [box] = laid?.tree.boxes ?? [];
  if (!laid || !box) {
    return undefined;
  }
  const sheet = { name: box.name, box, laid, tops: [], parts: [], glide: new Glide(laid) };
  return { ...sheet, drawn: newDrawn(), place: NOWHERE, at: NOWHERE, isHeld: true };
}
