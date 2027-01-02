// What the page of the lab shows right now, and what somebody can do there. Almost all of it follows from the address.
import type { Asked } from "#lab/address";
import type { Look } from "#lab/looks";
import type { App, Piece } from "#lab/pieces";

/** What lies open on top of the page. */
export type Open = "pieces" | "choices" | "pages" | undefined;
export interface Now {
  readonly app: App;
  readonly asked: Asked;
  /** What somebody has picked, if there is such a one. */
  readonly piece: Piece | undefined;
  /** All looks of each of them. */
  readonly looksOf: (piece: Piece) => readonly Look[];
  /** The one that stands alone, if somebody has opened one. */
  readonly look: Look | undefined;
  /** Plain-word summary of what the current piece asks for, or `""` when it has no active inputs. */
  readonly asks: string;
  readonly skins: readonly string[];
  /** Where the app itself is. */
  readonly home: string | undefined;
  /** What somebody has typed to find something. */
  readonly words: string;
  readonly open: Open;
}
export interface Acts {
  readonly find: (words: string) => void;
  readonly turn: (open: Open) => void;
  readonly go: (address: string) => void;
}
/** Whoever uses the lab knows them as states, also in its address. For them, a look is what dresses a whole app. */
export const saysStates = ({ length }: readonly Look[]): string =>
  length === 1 ? "one state" : `${length} states`;
