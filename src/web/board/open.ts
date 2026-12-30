// A board in an element of a page. It needs a size, and it brings everything else along.
import type { Rect } from "#board/rect";
import type { Wire } from "#board/wire";
import type { Ink } from "#skin/ink";
import type { Skin } from "#skin/skin";
import { look } from "#web/board/commands";
import type { Light } from "#web/board/lamp";
import { remembered } from "#web/board/remember";
import { Opened } from "#web/board/opened";
import type { Corners } from "#web/board/panel";
import { whereSeen } from "#web/board/where-seen";

export interface BoardOptions {
  /** Where the strokes go, and where they come from. `alone()` is a board without a server. */
  readonly wire: Wire;
  readonly skin: Skin;
  /** What all of it is drawn in, such as `ink("violet")`. Without one, it has the colors of the skin. */
  readonly ink?: Ink | undefined;
  /** Hears each time that it's another one, so that the app can keep its name. */
  readonly onInk?: ((ink: Ink) => void) | undefined;
  /** In which light one sees all of it, for an app with a switch for the night. Without one, it goes with the device. */
  readonly light?: Light | undefined;
  /** How much of an edge the app itself lies over, in pixels. Nothing of the board hides behind that. */
  readonly cover?: { readonly top?: number | undefined } | undefined;
  /**
   * What the app puts into the upper corners, such as its menu and the name of the board. It stands there with the
   * board's own things, looks like those, and never lies over them.
   */
  readonly corners?: Corners | undefined;
  /** The board opens at this step of the walk through it. The first one is 1. Without steps, it opens as always. */
  readonly step?: number | undefined;
  /** Hears at which step somebody is, so that the app can keep it in its address. On the board itself, there is none. */
  readonly onStep?: ((step: number | undefined) => void) | undefined;
}
export interface Board {
  /** Brings a page or a box into sight, by its address, or the whole board with `""`. What isn't there changes nothing. */
  readonly look: (at: string) => void;
  /**
   * Where one sees it right now, in pixels of the element that the board is in: a page or a box, by its address. With
   * the name of an arrow, such as "Home.Save -> Done", it's where the words of that one stand, if they have room. And
   * with "Home.List: empty", it's the word for that state of the box. From the side, a box is no rectangle there, and
   * this is the one around it. When there is no such thing on the board, nothing comes back.
   */
  readonly where: (at: string) => Rect | undefined;
  /** Goes to this step of the walk, or without one back to the board. */
  readonly walk: (step?: number) => void;
  /** From now on, all of it is drawn in this ink. */
  readonly setInk: (ink: Ink) => void;
  /** From now on, one sees it in this light, or without one in that of the device. */
  readonly setLight: (light?: Light) => void;
  readonly close: () => void;
}
export function openBoard(root: HTMLElement, options: BoardOptions): Board {
  const opened = new Opened(root, options);
  const { surface } = opened;
  surface.showsLooks = remembered("looks") !== "off";
  // The looks of the parts come a moment later. Without them, a board is as good as it was.
  void import("#web/board/library").then(
    ({ Library }) => {
      surface.library = new Library(surface);
    },
    () => undefined,
  );
  return {
    look: (at) => look(surface, at),
    where: (at) => whereSeen(surface, at),
    walk: (step) => opened.walking.goTo(step),
    setInk: (ink) => opened.setInk(ink),
    setLight: (light) => opened.setLight(light),
    close: () => opened.close(),
  };
}
