// Rows that are on their way take their elements along. So the browser itself knows where each of them is: a press, the
// mouse, the ring around the focus and marked words belong to the row that one sees there. Only those that one sees get
// anything, and it's gone once they have arrived. One that is gone has no element any more: nobody hears it, and no key
// gets there. Only the picture still has it.
import type { View } from "#engine/frame";
import { HERE, type Part } from "#engine/given";
import type { List } from "#engine/list";
import { Moves } from "#engine/moves";
import { type Cell, isBlock } from "#engine/page";
import type { Twin } from "#web/twin";

/** What an element was told last. */
interface Told {
  readonly transform: string;
  readonly level: number;
  /** The one that lies over the other rows. */
  readonly top: HTMLElement;
}
export class Gliding {
  private readonly twin: Twin;
  private readonly moves: Moves;
  private told = new Map<HTMLElement, Told>();
  /** An element stands somewhere else than in the last picture. */
  private hasMoved = false;
  /** All elements are at their places right now, because somebody wants to know where those are. */
  private isLifted = false;
  /** `scale` says how many pixels of the screen one of the page has. */
  constructor(twin: Twin, scale: number) {
    this.twin = twin;
    this.moves = new Moves(
      {
        listAt: (part, at) => twin.listAt(part, at),
        // This only asks. When somebody has scrolled, the page still needs its picture after that.
        scrolledTo: (part, at) => {
          const { scrollTop, scrollLeft } = twin.scrollerAt(part, at);
          return scrollTop + scrollLeft;
        },
      },
      scale,
    );
  }
  get isAny(): boolean {
    return this.moves.isAny;
  }
  /** While this holds, the picture also needs rows that are a bit out of sight. */
  get isInRows(): boolean {
    return this.moves.isInRows;
  }
  /**
   * Keeps where one sees all rows, right before the page changes. What comes back is called after that, and lets them glide
   * from there. It gets nothing to call when nothing can have moved. In between, all of them are at their places.
   */
  remember(view: View): (layOut?: () => void) => void {
    const glide = this.moves.remember(this.twin.part, view);
    this.lift();
    return (layOut) => {
      glide(layOut);
      this.follow();
    };
  }
  /** Another picture comes at this time. Says whether any row stands somewhere else since the last one. */
  step(time: number): boolean {
    if (this.isAny) {
      this.moves.step(time);
      this.follow();
    }
    const { hasMoved } = this;
    this.hasMoved = false;
    return hasMoved;
  }
  /** Somebody has scrolled, so they look at something else now. */
  scroll(): void {
    this.moves.scroll();
    this.follow();
  }
  /** All of them have arrived, right now. */
  rest(): void {
    this.moves.end();
    this.follow();
  }
  /**
   * Does something while the elements are at their places, such as asking the browser where those are. While the page changes
   * they are there anyway, and nobody brings them back before that is over.
   */
  atRest<T>(then: () => T): T {
    if (this.isLifted) {
      return then();
    }
    this.lift();
    const result = then();
    this.follow();
    return result;
  }
  /** For the picture: the rows of a list as they lie over each other, with all that are on their way. */
  inOrder(list: List, rows: readonly Part[]): readonly Part[] {
    return this.moves.inOrder(list, rows);
  }

  private lift(): void {
    this.isLifted = true;
    for (const [element, told] of this.told) {
      element.style.transform = "";
      this.told.set(element, { ...told, transform: "" });
    }
  }
  /** Brings the elements to where one sees their rows right now. */
  private follow(): void {
    this.isLifted = false;
    const before = this.told;
    this.told = new Map();
    for (const [row, level] of this.moves.all()) {
      const { x, y } = row.glide ?? HERE;
      const element = this.twin.elementAt(row, 0);
      const last = before.get(element);
      const transform = x === 0 && y === 0 ? "" : `translate(${x}px,${y}px)`;
      const top = last?.top ?? this.topOf(row, element);
      if (transform !== (last?.transform ?? "")) {
        element.style.transform = transform;
        this.hasMoved = true;
      }
      if (level !== (last?.level ?? 0)) {
        raise(element, top, level);
      }
      before.delete(element);
      this.told.set(element, { transform, level, top });
    }
    for (const [element, { top }] of before) {
      element.style.transform = "";
      raise(element, top, 0);
      this.hasMoved = true;
    }
  }
  /** Rows below each other stand one step inside of an element that has their room. That one lies over the others. */
  private topOf(row: Part, element: HTMLElement): HTMLElement {
    const { part, at = 0 } = this.twin.homeOf(row) ?? {};
    const isInside = part !== undefined && isBlock(part.list.cells[at] as Cell);
    return (isInside && element.parentElement) || element;
  }
}
/**
 * Lets a row lie over others. The room that it's going to have lies there as well, and one sees others in it until then. So
 * nobody can press that room itself.
 */
function raise(row: HTMLElement, top: HTMLElement, level: number): void {
  const isUp = level > 0;
  top.style.zIndex = isUp ? String(level) : "";
  if (top !== row) {
    [top.style.pointerEvents, row.style.pointerEvents] = isUp ? ["none", "auto"] : ["", ""];
  }
}
