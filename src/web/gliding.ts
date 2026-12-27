// Rows that are on their way take their elements along. So the browser itself knows where each of them is: a press, the
// mouse, the ring around the focus and marked words belong to the row that one sees there. Only those that one sees get
// anything, and it's gone once they have arrived. One that is gone has no element any more: nobody hears it, and no key
// gets there. Only the picture still has it.
import type { View } from "#engine/frame";
import { HERE, type Part } from "#engine/given";
import type { List } from "#engine/list";
import { Moves } from "#engine/moves";
import { type Cell, isBlock, sharesBox } from "#engine/page";
import { Leaning } from "#web/leaning";
import type { Spot, Twin } from "#web/twin";

/** What an element was told last. */
interface Told {
  readonly translate: string;
  readonly level: number;
  /** The one that lies over the other rows. */
  readonly top: HTMLElement;
  /** Its list, when there are others in the same box. */
  readonly list: HTMLElement | undefined;
}
export class Gliding {
  /** What has come toward the hand takes its element along as well. */
  readonly leaning: Leaning;
  readonly twin: Twin;
  private readonly moves: Moves;
  private told = new Map<HTMLElement, Told>();
  /** The lists that have another one beside them, and how high the highest row in each lies. */
  private raised = new Map<HTMLElement, number>();
  /** All elements are at their places right now, because somebody wants to know where those are. */
  private isLifted = false;
  /** `scale` says how many pixels of the screen one of the page has. */
  constructor(twin: Twin, scale: number) {
    this.twin = twin;
    this.leaning = new Leaning(twin);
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
    const stand = this.leaning.lie();
    this.lift();
    return (layOut) => {
      glide(layOut);
      this.follow();
      stand();
    };
  }
  /** Another picture comes at this time. Says whether anything was on its way until now. */
  step(time: number): boolean {
    const { isAny } = this;
    if (isAny) {
      this.moves.step(time);
      this.follow();
    }
    return isAny;
  }
  /** Somebody has scrolled, so they look at something else now. */
  scroll(): void {
    this.moves.scroll();
    this.follow();
  }
  /** All of them have arrived, right now. And nothing leans until the next picture. */
  rest(): void {
    this.moves.end();
    this.follow();
    this.leaning.lie();
  }
  /**
   * Does something while the elements are at their places, such as asking the browser where those are. While the page changes
   * they are there anyway, and nobody brings them back before that is over.
   */
  atRest<T>(then: () => T): T {
    if (this.isLifted) {
      return then();
    }
    return this.leaning.flat(() => {
      this.lift();
      const result = then();
      this.follow();
      return result;
    });
  }
  /** For the picture: the rows of a list as they lie over each other, with all that are on their way. */
  inOrder(list: List, rows: readonly Part[]): readonly Part[] {
    return this.moves.inOrder(list, rows);
  }

  private lift(): void {
    this.isLifted = true;
    for (const [element, told] of this.told) {
      element.style.translate = "";
      this.told.set(element, { ...told, translate: "" });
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
      // Its `transform` is for whatever leans.
      const translate = x === 0 && y === 0 ? "" : `${x}px ${y}px`;
      const { top, list } = last ?? this.around(row, element);
      if (translate !== (last?.translate ?? "")) {
        element.style.translate = translate;
      }
      if (level !== (last?.level ?? 0)) {
        raise(element, top, level);
      }
      before.delete(element);
      this.told.set(element, { translate, level, top, list });
    }
    for (const [element, { top }] of before) {
      element.style.translate = "";
      raise(element, top, 0);
    }
    this.raiseLists();
  }
  /** Of several lists in a box, the one with the highest row lies over the others. The picture does the same. */
  private raiseLists(): void {
    const before = this.raised;
    this.raised = new Map();
    for (const { list, level } of this.told.values()) {
      if (list) {
        this.raised.set(list, Math.max(level, this.raised.get(list) ?? 0));
      }
    }
    for (const list of new Set([...before.keys(), ...this.raised.keys()])) {
      const level = this.raised.get(list) ?? 0;
      if (level !== (before.get(list) ?? 0)) {
        list.style.zIndex = level > 0 ? String(level) : "";
      }
    }
  }
  /** Rows below each other stand one step inside of an element that has their room. That one lies over the others. */
  private around(row: Part, element: HTMLElement): Pick<Told, "top" | "list"> {
    const { part, at } = this.twin.homeOf(row) as Spot;
    const { cells } = part.list;
    const cell = cells[at] as Cell;
    const isAmong = cells.some((one) => one !== cell && one.rows && sharesBox(one, cell));
    return {
      top: (isBlock(cell) && element.parentElement) || element,
      list: isAmong ? this.twin.elementAt(part, at) : undefined,
    };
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
