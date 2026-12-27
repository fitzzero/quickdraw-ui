// What comes toward the hand takes its element along, and that one leans with it. So the browser itself knows where each
// thing is: whatever one sees is what one presses, and the ring around the focus, marked words and the cursor of a field
// go along. As soon as a thing is at rest, its element says nothing about all that any more.
//
// Whoever asks where a box is wants to know where it is at rest. So they ask while everything lies flat.
import type { Raised } from "#engine/flesh";
import type { Twin } from "#web/twin";

export class Leaning {
  private readonly twin: Twin;
  private raised: readonly Raised[] = [];
  constructor(twin: Twin) {
    this.twin = twin;
  }
  /** Brings the elements of these things to where one sees them. Until then, everything lies flat. */
  stand(raised: readonly Raised[]): void {
    this.raised = raised;
    for (const { part, at, pose } of raised) {
      this.twin.elementAt(part, at).style.transform = matrixOf(pose);
    }
  }
  /** Lays everything flat. When somebody calls what comes back, it's as before. */
  lie(): () => void {
    const { raised } = this;
    for (const { part, at } of raised) {
      this.twin.elementAt(part, at).style.transform = "";
    }
    this.raised = [];
    return () => this.stand(raised);
  }
  /** Does something while everything lies flat, such as asking the browser where boxes are. */
  flat<T>(then: () => T): T {
    const stand = this.lie();
    const result = then();
    stand();
    return result;
  }
}
/** The same nine numbers for a browser, which has one row and one column more, and counts from the middle as well. */
const matrixOf = ([a, b, c, d, e, f, g, h, i]: Raised["pose"]): string =>
  `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, i].join()})`;
