// The tools of a board: what a hand does for as long as one of them is chosen. This table is the only place that knows
// them. The bar shows it, the keys come from it, and a hand asks which one it is right now.
import { wordFor } from "#board/labels";
import { asks, type Thing } from "#board/thing";
import { BACK_END, isPart, type Kind } from "#bones/tree";
import type { Icon } from "#web/board/icons";

/** What a click and a pull do: they push the board, select and carry, try a page, make or say something, or go on. */
type Does = "push" | "select" | "try" | "page" | "make" | "arrow" | "say" | "walk";
/** What somebody does with it, and what comes of that. */
export type Hint = readonly [does: string, comes: string];
/** Whatever somebody pulls clicks into something, unless they hold this key. */
export const LOOSE: Hint = ["Alt", "nothing snaps"];
export interface Tool {
  /** There is one sign for each. */
  readonly icon: Icon;
  readonly says: string;
  /** Each of these letters chooses it. One sees the first one. */
  readonly keys: string;
  readonly does: Does;
  /** What it makes. Without that, it's a plain box. */
  readonly thing?: Thing;
  readonly hints: readonly Hint[];
}
const SELECT: Tool = {
  ...{ icon: "pick", says: "Select", keys: "v", does: "select" },
  hints: [["Shift", "takes several"]],
};
const HAND: Tool = {
  ...{ icon: "hand", says: "Hand", keys: "h", does: "push" },
  hints: [
    ["Pull", "moves the board"],
    ["Space", "does the same while you hold it"],
  ],
};
const TRY: Tool = {
  ...{ icon: "try", says: "Try", keys: "g", does: "try" },
  hints: [["Click", "a page, and it works like an app"]],
};
/** What a hand does while somebody walks through the drawing. It stands in no bar, because a button leads there. */
const WALK: Tool = { ...{ icon: "steps", says: "Walk", keys: "", does: "walk" }, hints: [] };
/** One that makes something is called by that. */
const makes = (thing: Kind, keys: string): Tool => ({
  ...{ icon: thing, says: wordFor(thing), keys, does: "make", thing },
  hints: [
    ["Click", asks(thing) ? "and write" : "puts one there"],
    ["Pull", "one as large as you want it"],
    LOOSE,
  ],
});
/** Whether what it makes can lie on the board itself. A box is a page there. */
export const standsAlone = ({ does, thing }: Tool): boolean =>
  does === "page" || (does === "make" && (thing === undefined || isPart(thing)));
/** What stands in the bar, in groups with a line between them. */
export const GROUPS: readonly (readonly Tool[])[] = [
  [HAND, SELECT, TRY],
  [
    {
      ...{ icon: "screen", says: "Page", keys: "p", does: "page" },
      hints: [["Pull", "draws a page"], ["Click", "one as large as the last one"], LOOSE],
    },
    {
      ...{ icon: "box", says: "Box", keys: "br", does: "make" },
      hints: [
        ["Pull", "draws a box"],
        ["A line across one", "cuts it in two"],
        ["Click", "puts one there"],
        LOOSE,
      ],
    },
    {
      ...makes("text", "t"),
      says: "Words",
      hints: [["Click", "and write"], ["Beside the pages", "they stand on the board"], LOOSE],
    },
    makes("button", "u"),
    makes("field", "f"),
    makes("picture", "i"),
    {
      ...{ icon: "arrow", says: "Arrow", keys: "a", does: "arrow" },
      hints: [
        ["Pull", "from one box to another"],
        ["Click", "on one, and then on the other"],
      ],
    },
  ],
  [
    {
      ...{ icon: "say", says: "Say something", keys: "c", does: "say" },
      hints: [["Click", "a box to say something about it"]],
    },
  ],
];
/** What always stands behind "More": the rest of what can be on a screen, and the parts of a back end. */
export const MORE: readonly Tool[] = [
  ...(["choice", "link", "toggle", "tick", "slider", "title"] as const).map((kind) =>
    makes(kind, ""),
  ),
  makes("model", ""),
  ...BACK_END.map((kind) => makes(kind, "")),
];
/** These change nothing. So whoever may only look has them, too. */
const LOOKING: readonly Tool[] = [HAND, SELECT, TRY];
const ALL: readonly Tool[] = [...GROUPS.flat(), ...MORE];

export class Tools {
  /** The one that somebody has chosen. */
  chosen: Tool = SELECT;
  /** It stays after the next thing that somebody makes with it. */
  isKept = false;
  private canDraw = true;
  private isPushing = false;
  private isWalking = false;
  private readonly onChange: () => void;

  constructor(onChange: () => void) {
    this.onChange = onChange;
  }
  /** What a hand does right now. */
  get now(): Tool {
    return this.isPushing ? HAND : this.isWalking ? WALK : this.chosen;
  }
  get isSelecting(): boolean {
    return this.chosen === SELECT;
  }
  /** Whether nothing is drawn with it. So one can do that from each side. */
  get isLooking(): boolean {
    return this.isWalking || ["push", "select", "try", "say"].includes(this.chosen.does);
  }
  /** Whether somebody may draw, or only look. */
  let(canDraw: boolean): void {
    this.canDraw = canDraw;
    if (!this.has(this.chosen)) {
      this.rest();
    }
  }
  /** Those that there are for this person. */
  has(tool: Tool): boolean {
    return this.canDraw || LOOKING.includes(tool);
  }
  /** Choosing it a second time keeps it, and a third time is enough of it. */
  choose(tool: Tool): void {
    if (!this.has(tool)) {
      return;
    }
    const isAgain = tool === this.chosen && !LOOKING.includes(tool);
    this.take(isAgain && this.isKept ? SELECT : tool, isAgain && !this.isKept);
  }
  /** Says whether there is one with this letter. */
  chooseBy(letter: string): boolean {
    const tool = ALL.find(({ keys }) => keys !== "" && keys.includes(letter.toLowerCase()));
    if (letter.length !== 1 || !tool || !this.has(tool)) {
      return false;
    }
    this.choose(tool);
    return true;
  }
  /** Something has come of it. So it's Select again, unless somebody wants to go on with this one. */
  done(): void {
    if (!this.isKept) {
      this.rest();
    }
  }
  /** Whatever it is, it's Select again. */
  rest(): void {
    this.take(SELECT, false);
  }
  /** For as long as somebody holds the key for that, a hand pushes the board. */
  push(isDown: boolean): void {
    if (isDown !== this.isPushing) {
      this.isPushing = isDown;
      this.onChange();
    }
  }
  /** Somebody walks through the drawing from now on, or is on the board again. There they have the tool that they had. */
  walk(isWalking: boolean): void {
    if (isWalking !== this.isWalking) {
      this.isWalking = isWalking;
      this.onChange();
    }
  }
  private take(tool: Tool, isKept: boolean): void {
    if (tool !== this.chosen || isKept !== this.isKept) {
      [this.chosen, this.isKept] = [tool, isKept];
      this.onChange();
    }
  }
}
