// What a hand does from going down to letting go. There is one class for each thing that it can do, and all of
// them show what would happen before they do it.
import type { Moved } from "#board/follow";
import type { Laid } from "#board/lay";
import type { Point, Rect } from "#board/rect";
import type { Follow } from "#board/strokes";
import type { Hand } from "#board/wire";
export type { Follow, Over };
import type { Over } from "#web/board/over";
import type { Sentence } from "#web/board/sentences";
import type { Sheet } from "#web/board/sheets";
import type { Hint } from "#web/board/tools";

// What stays of the last one: where it has put its box, and where else that could go.
export type { Choice, Drawn } from "#web/board/choice";
// And what a press on the line beside a box makes of it.
export type { Rule } from "#web/board/rules";

/** What this hand does, the box that it holds, what it pulls or carries, on the board, and what that has clicked into. */
export type Tells = Pick<Hand, "does" | "box" | "draft" | "lines">;
export const draftOf = ({ x, y, wide, high }: Rect): NonNullable<Hand["draft"]> => [
  x,
  y,
  wide,
  high,
];
/** A page as it would be. */
export interface Ghost {
  /** The name of the page. */
  readonly page: string;
  readonly laid: Laid;
  /** The box that all of it is about, by its address there. The page itself can have got another name since. */
  readonly box?: string;
  /** Where boxes of the page went, when this gives any of them another name. */
  readonly moved?: Moved;
  /** Every box is where it belongs in the first picture, as while somebody types. */
  readonly isAtOnce?: true;
}
export interface Act {
  /** The hand is at this point of the board now. It's called once for a picture, however quick the hand is. */
  readonly move: (at: Point) => void;
  /** It isn't done with the last move yet. So it's called again for the next picture, whatever the hand does. */
  readonly isBusy?: boolean;
  /** The hand lets go. */
  readonly end: () => void;
  /** Somebody else has drawn meanwhile. What this is about can have another address now. */
  readonly follow?: (to: Follow) => void;
  readonly ghosts: readonly Ghost[];
  /** A box that hangs on the hand, as if it were a page. */
  readonly held?: Sheet | undefined;
  /** The sentences that hang on the hand, and aren't where they stand on the board. */
  readonly words?: readonly Sentence[];
  /** What is going to be selected, by its names. So one sees that already while the hand still pulls a frame around it. */
  readonly takes?: readonly string[];
  /** Somebody does it with the keyboard. Says whether that was a key for it. */
  readonly key?: (key: string) => boolean;
  /** What others see of it. */
  readonly tells?: Tells | undefined;
  /** It only changes what one sees, and draws nothing. So one can do that from each side. */
  readonly isLooking?: true;
  /** Nothing comes of it after all. */
  readonly leave?: () => void;
  /** What else somebody can do meanwhile. The line below the tools says so. */
  readonly hints?: readonly Hint[];
  /** Shows what the hand itself does, over all pages. */
  readonly show: (over: Over) => void;
  /** What the mouse looks like meanwhile. */
  readonly cursor: string;
}
