// Whatever somebody can want about a box, and the changes for that. The editor asks for it, and so does whoever presses on the
// logic of a row on the board itself.
import type { Change } from "#bones/act";
import type { Kind, Lines } from "#bones/tree";
import type { By, Flag } from "#board/about";
import { flagged, inRow, lined } from "#board/adjust-how";
import { filled, placed, type Spot } from "#board/adjust-place";
import { sized } from "#board/adjust-size";
import { asExample, onlyIn, shownAs } from "#board/adjust-state";
import { become } from "#board/become";
import type { Laid } from "#board/lay";
import { onScreen, type Screen } from "#board/screens";

export type Want =
  | { readonly do: "size"; readonly way: 0 | 1; readonly to: number | Exclude<By, "number"> }
  | { readonly do: "place"; readonly to: readonly [across: Spot, down: Spot] }
  /** All of the room it's in. */
  | { readonly do: "fill" }
  | { readonly do: "row"; readonly isRow: boolean }
  /** So many lines for whoever writes into a field. */
  | { readonly do: "lines"; readonly to: Lines }
  /** The other way round than it is. */
  | { readonly do: "flag"; readonly flag: Flag }
  /** Only in the state that somebody has typed, or always. */
  | { readonly do: "state"; readonly words: string }
  /** One always sees the part in this state here, or not any more. With "", the app says it. */
  | { readonly do: "as"; readonly state: string }
  | { readonly do: "kind"; readonly kind: Kind | undefined }
  | { readonly do: "screen"; readonly screen: Screen };

/** No changes when it's like that already, or can't be. */
export function changesFor(laid: Laid, path: string, want: Want): readonly Change[] {
  switch (want.do) {
    case "size":
      return sized(laid, path, want.way, want.to);
    case "place":
      return placed(laid, path, want.to);
    case "fill":
      return filled(laid, path);
    case "row":
      return inRow(laid, path, want.isRow);
    case "lines":
      return lined(laid, path, want.to);
    case "flag":
      return want.flag === "example" ? asExample(laid, path) : flagged(laid, path, want.flag);
    case "state":
      return onlyIn(laid, path, want.words);
    case "as":
      return shownAs(laid, path, want.state);
    case "kind":
      return become(laid.tree, path, want.kind);
    default:
      return onScreen(laid, path, want.screen);
  }
}
