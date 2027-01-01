// Tries a page of a drawing, although no code is behind it. The page fills an element, as large as somebody has drawn it, and
// it works: a press follows its arrow, a field can be typed in, a switch turns, and a list scrolls. Nothing of that changes
// the drawing. A board only loads this once somebody wants to try something.
import type { Tree } from "#bones/tree";
import type { Skin } from "#skin/skin";
import { bringThem } from "#web/kits";
import { TriedPage } from "#web/try/page";

/** Where a page stands in the element, in pixels. */
export interface TryPlace {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
  /** What looking from the side does to all of the element, as CSS says it. */
  readonly turned?: string | undefined;
}
export interface TryOptions {
  readonly tree: Tree;
  /** The name of a page, or the address of a box on it. Whatever lies on top and holds that box is open at first. */
  readonly page: string;
  /** The addresses of what is open at first, for whoever knows that better. */
  readonly open?: readonly string[] | undefined;
  readonly skin: Skin;
  /**
   * The state that a box shows, by its address, or all that hold there at once, until somebody chooses another one here. A box that repeats
   * a part has the address of that part. But a field that can be wrong has its own address.
   */
  readonly stateOf?: ((path: string) => string | readonly string[] | undefined) | undefined;
  /** Fields hold their own words at first, and pictures show one. Without this, they are empty. */
  readonly isFilled?: boolean | undefined;
  /** How large a page is at least. A part that says nothing about that is as large as on the first page that shows it. */
  readonly leastOf?: ((page: string) => Pick<TryPlace, "wide" | "high"> | undefined) | undefined;
  /** Where the page stands right now. It grows out of there. */
  readonly from?: TryPlace | undefined;
  /** How much of an edge something else lies over, in pixels. */
  readonly cover?: { readonly top?: number | undefined } | undefined;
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
  readonly show: (
    tree: Tree,
    how?: { readonly to?: ((path: string) => string) | undefined },
  ) => boolean;
  /** The name of the page that one is on by now. */
  readonly at: () => string;
  /** Puts another skin on it. */
  readonly wear: (skin: Skin) => void;
  /** Ends it, and leaves nothing behind. The page goes back to the place that `find` finds, as soon as it has. */
  readonly close: (find?: () => Promise<TryPlace | undefined>) => Promise<void>;
}
/** Shows a page in this element, which has to have a size. */
export function tryPage(element: HTMLElement, how: TryOptions): Tried {
  // What somebody has drawn comes as a text. So no word in it has brought that along.
  bringThem();
  const page = new TriedPage(element, how);
  return {
    show: (tree, { to } = {}) => page.show(tree, to),
    at: () => page.at,
    wear: (skin) => page.wear(skin),
    close: (find) => page.close(find),
  };
}
