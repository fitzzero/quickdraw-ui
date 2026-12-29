// What one sees of a chart right now: put together, drawn, and with its words around it. Whoever wants to know what is below a
// hand asks here, because only this knows where everything has been in the last picture.
import { compose, type Composed, type Now } from "#chart/compose";
import { type Lane, windowOf } from "#chart/given";
import { htmlOf, Made } from "#chart/made";
import { edgesFor, placeWords } from "#chart/room";
import { Sides } from "#chart/side";
import { laneAt, momentAt } from "#chart/under";
import type { Point } from "#engine/shape";
import type { Live, Room } from "#engine/sketch";

/** Which chart, where somebody is in it, and all that is on its way there. */
export type Asked = Pick<
  Now,
  "given" | "view" | "hand" | "window" | "front" | "lean" | "into" | "fade"
>;
export class Picture {
  private readonly sides = new Sides();
  private readonly made = new Made();
  private last: Composed | undefined;
  private compose(asked: Asked, { wide, high, paper, ...asks }: Room): Now {
    const { given, view } = asked;
    const now = { ...asked, size: { wide, high }, edges: edgesFor(given, view, asks), paper };
    this.last = compose(now, this.sides);
    return now;
  }
  draw(shapes: Parameters<Live["draw"]>[0], asked: Asked, room: Room): void {
    const now = this.compose(asked, room);
    if (this.last) {
      this.made.draw(shapes, this.last, placeWords(this.last, now, room));
    }
  }
  /** The same from the front, with nothing on its way. */
  html({ given, view }: Pick<Asked, "given" | "view">, room: Room): string {
    const still = { hand: undefined, into: undefined, fade: undefined, lean: [0, 0] } as const;
    this.compose({ given, view, window: windowOf(given, view), front: 1, ...still }, room);
    return this.last ? htmlOf(this.last, room) : "";
  }
  /** Which moment is at a point, in seconds. */
  momentAt(at: Point): number | undefined {
    return this.last && momentAt(this.last, at);
  }
  /** Which lane is there. On the way to another chart, nobody can mean one. */
  laneAt(at: Point): Lane["id"] | undefined {
    const { last } = this;
    const lane = last?.isOwn ? laneAt(last, at) : undefined;
    return lane === undefined ? undefined : last?.scene.side.given.lanes[lane]?.id;
  }
}
