// What code draws into a picture, and the boxes that it gives a place there. Such a box takes its element along, as a name does
// that goes with its line in a chart. So the browser itself knows where each of them is: a press, the ring around the focus
// and marked words belong to what one sees there. One that has no place isn't there for anybody: no key gets to it, and nobody
// hears it.
import type { Scene } from "#engine/frame";
import type { Point } from "#engine/shape";
import type { Sketches } from "#engine/sketch";
import { setAll } from "#web/rows";
import type { Twin } from "#web/twin";

/** What an element is told that has no place. `isGone` in focus.ts knows it by the attribute. */
const GONE = "gone";
const AWAY = "data-away";
/** In steps of a 64th of a pixel, as a browser counts them itself. */
const short = (size: number): number => Math.round(size * 64) / 64;

export class Seating {
  private readonly twin: Twin;
  /** What each element was told last, and what it's going to be told with this picture. */
  private told: ReadonlyMap<HTMLElement, string> = new Map();
  private next = new Map<HTMLElement, string>();
  constructor(twin: Twin) {
    this.twin = twin;
    // A browser may have drawn the page until now, and brought them to their places by itself.
    this.told = twin.faces?.sketched.placed ?? this.told;
  }
  /** Another picture begins. */
  begin(): void {
    this.next = new Map();
  }
  /** Whoever looks after all that code draws by itself, if there is any. */
  get sketches(): Sketches | undefined {
    return this.twin.faces?.sketched.own;
  }
  readonly sketchedIn: Scene["sketchedIn"] = (part, at) => this.sketches?.shapesIn(part, at);
  readonly seatOf: Scene["seatOf"] = (part, at, row) =>
    this.sketches?.seatOf(part, at, row && this.twin.listAt(part, at)?.idOf(row));
  readonly sits: Scene["sits"] = (part, at, by) => {
    this.next.set(this.twin.elementAt(part, at), toldOf(by));
  };
  /** All of them are where the picture has them. Says whether any has gone somewhere since the last one. */
  settle(): boolean {
    const { told, next } = this;
    let hasMoved = false;
    for (const element of told.keys()) {
      if (!next.has(element)) {
        tell(element, "");
      }
    }
    for (const [element, says] of next) {
      if ((told.get(element) ?? "") !== says) {
        tell(element, says);
        hasMoved = true;
      }
    }
    this.told = next;
    if (this.twin.faces) {
      this.twin.faces.sketched.placed = next;
    }
    return hasMoved;
  }
  /** The browser draws the page, and all of them stand where the layout has them. */
  rest(): void {
    this.begin();
    this.settle();
  }
  /** Does something while all of them are there. */
  atRest<T>(then: () => T): T {
    const { told } = this;
    this.rest();
    const result = then();
    this.next = new Map(told);
    this.settle();
    return result;
  }
}
/** What an element is told that belongs so far from where it is at rest. Without that, it isn't there. */
export function toldOf(by: Point | undefined): string {
  const [x, y] = by?.map(short) ?? [];
  return by ? (x === 0 && y === 0 ? "" : `${x}px ${y}px`) : GONE;
}
export function tell(element: HTMLElement, says: string): void {
  const { style, parentElement: row } = element;
  const isAway = says === GONE;
  style.translate = isAway ? "" : says;
  style.visibility = isAway ? "hidden" : "";
  if (row?.matches(".r")) {
    // A screen reader would count a row with nothing in it as well. But whoever had the focus in there waits in it.
    setAll(row, { role: isAway ? "none" : "listitem" });
  }
  element.toggleAttribute(AWAY, isAway);
}
