// What code draws into a picture, and the boxes that it gives a place there. Such a box takes its element along, as a name does
// that goes with its line in a chart. So the browser itself knows where each of them is: a press, the ring around the focus
// and marked words belong to what one sees there. One that has no place isn't there for anybody: no key gets to it, and nobody
// hears it.
import type { Scene } from "#engine/frame";
import type { Sketches } from "#engine/sketch";
import { tell, toldOf } from "#web/told";
import type { Twin } from "#web/twin";

export class Seating {
  private readonly twin: Twin;
  /** What each element was told last, and what it's going to be told with this picture. */
  private told: ReadonlyMap<HTMLElement, string> = new Map();
  private next = new Map<HTMLElement, string>();
  constructor(twin: Twin) {
    this.twin = twin;
    // A browser may have drawn the page until now, and brought them to their places by itself.
    this.told = twin.faces?.sketched?.placed ?? this.told;
  }
  /** Another picture begins. */
  begin(): void {
    this.next = new Map();
  }
  /** Whoever looks after all that code draws by itself, if there is any. */
  get sketches(): Sketches | undefined {
    return this.twin.faces?.sketched?.own;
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
    const { sketched } = this.twin.faces ?? {};
    if (sketched) {
      sketched.placed = next;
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
