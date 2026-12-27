// A board in an element of a page. It needs a size, and it brings everything else along.
import type { Rect } from "#board/rect";
import type { Wire } from "#board/wire";
import type { Skin } from "#skin/skin";
import { wordsSeen } from "#web/board/arrow-words";
import { look, where } from "#web/board/commands";
import { Opened } from "#web/board/opened";
import type { Corners } from "#web/board/panel";

export interface Options {
  /** Where the strokes go, and where they come from. `alone()` is a board without a server. */
  readonly wire: Wire;
  readonly skin: Skin;
  /** How much of an edge the app itself lies over, in pixels. Nothing of the board hides behind that. */
  readonly cover?: { readonly top?: number };
  /**
   * What the app puts into the upper corners, such as its menu and the name of the board. It stands there with the
   * board's own things, looks like those, and never lies over them.
   */
  readonly corners?: Corners;
}
export interface Board {
  /** Brings a page or a box into sight, by its address, or the whole board with "all". */
  readonly look: (at: string) => void;
  /**
   * Where one sees it right now, in pixels of the element that the board is in: a page or a box, by its address. With
   * the name of an arrow, such as "Home.Save -> Done", it's where the words of that one stand, if they have room. And
   * with "Home.List: empty", it's the word for that state of the box.
   */
  readonly where: (at: string) => Rect | undefined;
  readonly close: () => void;
}
export function openBoard(root: HTMLElement, options: Options): Board {
  const opened = new Opened(root, options);
  const { surface } = opened;
  return {
    look: (at) => look(surface, at),
    where: (at) => where(surface, at) ?? wordsSeen(surface).get(at),
    close: () => opened.close(),
  };
}
