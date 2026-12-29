// How large a part is by itself: as large as on the first page that shows it. For that, the browser lays out that page where
// nobody sees it, with all that code says there right now.
import { prepare } from "#engine/page";
import type { Asked } from "#lab/address";
import { type Alone, pageSize, type Size, SIZES } from "#lab/alone";
import { filledFor } from "#lab/filled";
import { boxOn, type Place, placesOf } from "#lab/place";
import type { Skin } from "#skin/skin";
import { play } from "#web/start";

/** What it takes to lay out a page: an element in which it can stand for that, and all that one has chosen. */
export interface With {
  readonly room: Element;
  readonly skin: Skin;
  readonly asked: Asked;
}
export function sizeOf(alone: Alone, how: With): Size {
  const { device } = how.asked;
  const own = pageSize(alone, device);
  if (own) {
    return own;
  }
  for (const place of placesOf(alone, device)) {
    const size = measure(place, how);
    if (size) {
      return size;
    }
  }
  return SIZES[device];
}
/** Nothing comes back when one doesn't see it there. */
function measure(place: Place, { room, skin, asked }: With): Size | undefined {
  const { tree, page: name, at } = place;
  const { wide, high } = pageSize({ tree, name }, asked.device) ?? SIZES[asked.device];
  const [host, element] = [document.createElement("div"), document.createElement("div")];
  host.style.cssText = "position:absolute;visibility:hidden;overflow:hidden;width:0;height:0";
  element.style.cssText = `width:${wide}px;height:${high}px`;
  host.attachShadow({ mode: "open" }).append(element);
  room.append(host);
  const filled = filledFor({ tree, name }, place, asked);
  const playing = play(element, filled, { skin, isPlain: true });
  const box = boxOn(prepare(filled.drawing, name, skin), at);
  const rect = element.querySelector(`.b${box?.id}`)?.getBoundingClientRect();
  playing.close();
  host.remove();
  return box && rect && rect.width > 0
    ? { wide: Math.ceil(rect.width), high: box.isHeld ? Math.ceil(rect.height) : 0 }
    : undefined;
}
