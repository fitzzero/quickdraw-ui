// The middle of the lab: all looks of a part side by side, or one of them alone. That one works, as a page does that somebody
// tries on a board.
import { statesNow } from "#board/states";
import { addressOf, type Asked } from "#lab/address";
import { filledFor } from "#lab/filled";
import { type Look, wordsOf } from "#lab/looks";
import type { Item } from "#web/lab/one";
import type { Seen } from "#web/lab/seen";
import { Shelf } from "#web/lab/shelf";
import { type Tried, tryPage } from "#web/try";

export class Shown {
  private readonly shelf = new Shelf();
  private readonly alone = document.createElement("div");
  private tried: Tried | undefined;
  /** The one that stands alone right now, by its address. */
  private from: string | undefined;
  constructor() {
    this.alone.className = "alone";
  }

  /** Shows this in that element, and nothing else from before. */
  show(room: Element, seen: Seen | undefined, asked: Asked): void {
    this.end();
    const { from, shelf } = this;
    const one = seen?.look;
    this.from = one && addressOf(asked);
    if (seen && one) {
      const { activeElement: used } = room.getRootNode() as ShadowRoot;
      room.replaceChildren(this.alone);
      this.try(seen, one, asked);
      // A page takes the keys when it opens. Whoever has just pressed a switch above it goes on there.
      if (used instanceof HTMLElement && used.isConnected) {
        used.focus({ preventScroll: true });
      }
    } else if (seen) {
      room.replaceChildren(shelf.element);
      shelf.show(asked.piece, itemsOf(seen, asked), seen.skin);
      // The keys go on where somebody has opened it.
      shelf.focus(from);
    } else {
      room.replaceChildren();
    }
  }
  private try({ alone, skin, size }: Seen, { open, states }: Look, { fields }: Asked): void {
    const { tree, name } = alone;
    this.tried = tryPage(this.alone, {
      ...{ tree, page: name, open, skin, isFilled: fields === "filled" },
      stateOf: (path) => statesNow(tree, states, path),
      leastOf: (page) => (page === name ? size : undefined),
    });
  }
  private end(): void {
    void this.tried?.close();
    this.tried = undefined;
    this.shelf.clear();
  }
  close(): void {
    this.end();
    this.shelf.close();
  }
}
const itemsOf = ({ alone, looks, size }: Seen, asked: Asked): readonly Item[] =>
  looks.map((one) => ({
    says: one.says || "as usual",
    to: addressOf({ ...asked, look: wordsOf(one) }),
    filled: filledFor(alone, one, asked),
    ...size,
  }));
