// Tries a page of a drawing, although no code is behind it. The page fills an element, as large as somebody has drawn it, and
// it works: a press follows its arrow, a field can be typed in, a switch turns, and a list scrolls. Nothing of that changes
// the drawing. A board only loads this once somebody wants to try something.
import type { Rect } from "#board/rect";
import type { Tree } from "#bones/tree";
import type { Skin } from "#skin/skin";
import type { Follow } from "#twin/trial";
import { TriedPage } from "#web/try/page";

export type { Follow } from "#twin/trial";

/** Where a page stands in the element, in pixels. */
export interface Place extends Rect {
  /** What looking from the side does to all of the element, as CSS says it. */
  readonly turned?: string | undefined;
}
export interface Try {
  readonly tree: Tree;
  /** The name of a page, or the address of a box on it. Whatever lies on top and holds that box is open at first. */
  readonly page: string;
  /** The addresses of what is open at first, for whoever knows that better. */
  readonly open?: readonly string[] | undefined;
  readonly skin: Skin;
  /** The state that a box shows, by its address, until somebody chooses another one here. */
  readonly stateOf?: ((path: string) => string | undefined) | undefined;
  /** Fields hold their own words at first, and pictures show one. Without this, they are empty. */
  readonly isFilled?: boolean | undefined;
  /** How large a page is at least. A part that says nothing about that is as large as on the first page that shows it. */
  readonly leastOf?: ((page: string) => Pick<Rect, "wide" | "high"> | undefined) | undefined;
  /** Where the page stands right now. It grows out of there. */
  readonly from?: Place | undefined;
  /** So many pixels of the upper edge something else lies over. */
  readonly cover?: number | undefined;
  /** The page has its room. Nobody sees any more what is below. */
  readonly onThere?: (() => void) | undefined;
  /** Somebody wants to go back, with the small button at the edge or with Escape. Without this, there is no such button. */
  readonly onLeave?: (() => void) | undefined;
}
export interface Tried {
  /**
   * Somebody has changed the drawing. The page follows, and what one does with it right now goes on. `to` says where a box
   * is that had another address before. What comes back says whether the page is still there.
   */
  readonly show: (tree: Tree, to?: Follow) => boolean;
  /** The name of the page that one is on by now. */
  readonly at: () => string;
  /** Puts another skin on it. */
  readonly wear: (skin: Skin) => void;
  /** Ends it, and leaves nothing behind. The page goes back to the place that `find` finds, as soon as it has. */
  readonly close: (find?: () => Promise<Place | undefined>) => Promise<void>;
}
/** Shows a page in this element, which has to have a size. */
export function tryPage(element: HTMLElement, how: Try): Tried {
  const page = new TriedPage(element, how);
  return {
    show: (tree, to) => page.show(tree, to),
    at: () => page.at,
    wear: (skin) => page.wear(skin),
    close: (find) => page.close(find),
  };
}
