// A board in an element of a page. It needs a size, and it brings everything else along.
import type { Rect } from "#board/rect";
import type { Wire, Who } from "#board/wire";
import type { Skin } from "#skin/skin";
import { look, where } from "#web/board/commands";
import { Opened } from "#web/board/opened";

export interface Options {
  /** Where the strokes go, and where they come from. `alone()` is a board without a server. */
  readonly wire: Wire;
  readonly me: Who;
  readonly skin: Skin;
  /** Without it, one can look at the board, but not draw on it. */
  readonly canDraw?: boolean;
}
export interface Board {
  /** Brings a page or a box into sight, by its address, or the whole board with "all". */
  readonly look: (at: string) => void;
  /** Where one sees it right now, in pixels of the element that the board is in. */
  readonly where: (at: string) => Rect | undefined;
  readonly close: () => void;
}
export function openBoard(root: HTMLElement, options: Options): Board {
  const opened = new Opened(root, options);
  const { surface } = opened;
  return {
    look: (at) => look(surface, at),
    where: (at) => where(surface, at),
    close: () => opened.close(),
  };
}
