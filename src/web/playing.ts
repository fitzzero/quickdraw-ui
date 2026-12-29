// What one says to a page that runs, and what it says back.
import type { Filled } from "#draw/fill";
import type { Checks } from "#engine/checks";
import type { Screen } from "#engine/screen";
import type { Point } from "#engine/shape";
import type { Skin } from "#skin/skin";
import type { PagePlace } from "#web/place";

export type { Filled } from "#draw/fill";
export type { Begin, Opened } from "#web/begin";
export type { Skin } from "#skin/skin";
export interface PlayOptions {
  readonly skin: Skin;
  /**
   * Where somebody was on this page before, as `place()` has said it. It begins there, as `show` does. But in a page that a
   * build wrote, whoever has scrolled, pressed or typed before this code came stays where they are.
   *
   * That page can have a script of its own that scrolls a list even earlier. It then says at the element that scrolls how far
   * that was, `list.dataset.scrolled = list.scrollTop`, so nobody takes it for a hand.
   */
  readonly at?: PagePlace | undefined;
  /** The browser draws the page, and the engine stays out of it. */
  readonly isPlain?: boolean | undefined;
  /** Called when the engine takes over, and when it lets go. */
  readonly onDrawn?: ((isDrawn: boolean) => void) | undefined;
  /**
   * Nothing stands `turned`, whatever the look says. On a phone, on paper and for whoever wants less motion, that's so anyway.
   * `setFlat` changes it later.
   */
  readonly isFlat?: boolean | undefined;
  /** Says what is wrong while somebody develops: `watch(console.warn)`. Leave it out of what you ship. */
  readonly checks?: Checks | undefined;
}
export interface Playing {
  /**
   * Shows the page with other values, or another page. When this comes back, the HTML is right: call it
   * inside of a press, and the keyboard of an iPhone opens for a field that comes with it.
   *
   * It can also be the same page after somebody has changed the drawing. Then every box that is still there stays as it
   * is, with what somebody does with it right now. Only the rows of a list with more than 200 of them are made anew.
   */
  readonly show: <S extends object>(page: Filled | Screen<S>, how?: ShowOptions) => void;
  /** Where somebody is on the page right now. An app keeps that with the address, such as in `history.state`. */
  readonly place: () => PagePlace;
  /** Lets the browser draw it, or the engine again. Nothing moves then. */
  readonly setPlain: (isPlain: boolean) => void;
  /**
   * Puts another skin on the page. It stays as it is, with all that somebody has typed, opened or scrolled. When both
   * skins are dressed and the engine draws, everything glides to where it belongs now.
   *
   * With `from`, the new skin comes as a wave from there, such as from where somebody has pressed. That's a point in the window, as
   * `clientX` and `clientY` of an event say it.
   */
  readonly wear: (skin: Skin, how?: { readonly from?: Point | undefined }) => void;
  /**
   * Draws all that code draws by itself once more, also what lies behind the page, and nothing else. That's for numbers that
   * flow in outside of any state. Whoever says `every` can call this as often as they like.
   */
  readonly redraw: () => void;
  /** Lays everything flat that a look has turned, or lets it stand as it did. */
  readonly setFlat: (isFlat: boolean) => void;
  /** For whoever makes the page bigger or smaller from outside. A browser tells nobody about that. */
  readonly measure: () => void;
  /** Ends it, and the state of its screen. The page stays in its element, as HTML that nobody looks after. */
  readonly close: () => void;
}

/** How a page is shown. */
export interface ShowOptions {
  /**
   * Where somebody was on it before. It begins there, and whatever comes in the next two seconds is put right for that, as
   * long as they do nothing themselves.
   *
   * Without that, another page begins at its start, and its title has the focus. What both pages have stays where it is,
   * such as the sidebar. The same page with other values stays as it is altogether. So say `"start"` when it's about
   * something else now, such as the next chat. A screen with a state of its own begins anew, so there it goes without
   * saying. A list that opens at its end begins there.
   */
  readonly at?: PagePlace | "start" | undefined;
  /** Another skin that comes with it, in the same picture. */
  readonly skin?: Skin | undefined;
  /** Where a box is that had another address before somebody changed the drawing. Then all of it stays as it is. */
  readonly to?: ((path: string) => string) | undefined;
}
