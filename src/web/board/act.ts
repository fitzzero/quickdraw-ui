// What a hand does from going down to letting go. There is one class for each thing that it can do, and all of
// them show what would happen before they do it.
import type { Laid } from "#board/lay";
import type { Point } from "#board/rect";
import type { Over } from "#web/board/over";
import type { Sentence } from "#web/board/sentences";
import type { Sheet } from "#web/board/sheets";

/** A page as it would be. */
export interface Ghost {
  /** The name of the page. */
  readonly page: string;
  readonly laid: Laid;
  /** The box that all of it is about. */
  readonly box?: string;
}
export interface Act {
  /** The hand is at this point of the board now. It's called once for a picture, however quick the hand is. */
  readonly move: (at: Point) => void;
  /** It isn't done with the last move yet. So it's called again for the next picture, whatever the hand does. */
  readonly isBusy?: boolean;
  /** The hand lets go. */
  readonly end: () => void;
  readonly ghosts: readonly Ghost[];
  /** A box that hangs on the hand, as if it were a page. */
  readonly held?: Sheet | undefined;
  /** A sentence that hangs on the hand, and not where it stands on the board. */
  readonly words?: Sentence;
  /** Somebody does it with the keyboard. Says whether that was a key for it. */
  readonly key?: (key: string) => boolean;
  /** Shows what the hand itself does, over all pages. */
  readonly show: (over: Over) => void;
  /** What the mouse looks like meanwhile. */
  readonly cursor: string;
}
