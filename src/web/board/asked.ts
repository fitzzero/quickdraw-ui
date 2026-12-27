// What the board asks, such as whether other pages shall show a part, too. The question stands there for as long as it's true,
// until somebody goes on with something else.
import type { Tree } from "#bones/tree";
import type { Asked } from "#web/board/surface";

/** What it depends on. */
interface Board {
  readonly names: readonly string[];
  readonly copy: { readonly shown: Tree };
}
/** Asks it about the drawing as it is then. Nothing comes back when there is nothing left to ask. */
type Find = () => Asked | undefined;
export class Question {
  private readonly show: (asked: Asked | undefined) => void;
  private asked: Asked | undefined;
  private open: { readonly board: Board; readonly find: Find; readonly names: string } | undefined;
  /** The drawing that it was asked about last. */
  private tree: Tree | undefined;
  constructor(show: (asked: Asked | undefined) => void) {
    this.show = show;
  }
  /** The boxes that it's about. */
  get paths(): readonly string[] {
    return this.asked?.paths ?? [];
  }
  /** Without a `find`, there is nothing to ask any more. */
  ask(board: Board, find?: Find): void {
    this.open = find && { board, find, names: board.names.join("\n") };
    this.tree = undefined;
    this.look();
  }
  /** Others can have drawn meanwhile, and somebody can have selected something else. */
  look(): void {
    const { board, find, names } = this.open ?? {};
    const isStill = board?.names.join("\n") === names;
    if (!find || !isStill) {
      [this.open, this.asked] = [undefined, undefined];
    } else if (board && board.copy.shown !== this.tree) {
      [this.tree, this.asked] = [board.copy.shown, find()];
    }
    this.show(this.asked);
  }
}
