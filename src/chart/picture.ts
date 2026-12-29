// What one sees of a chart right now: put together, drawn, and with its words around it. Whoever wants to know what is below a
// hand asks here, because only this knows where everything has been in the last picture.
import { compose, type Composed, type Now, stanceFor } from "#chart/compose";
import { type Lane, windowOf } from "#chart/given";
import { htmlOf, Made } from "#chart/made";
import { edgesFor, placeWords } from "#chart/room";
import { Sides } from "#chart/side";
import { laneAt, momentAt, partAt } from "#chart/under";
import type { Point, Rect } from "#engine/shape";
import type { Live, SketchRoom, Stance } from "#engine/sketch";
import { movedBy } from "#scene/within";

/** Which chart, where somebody is in it, and all that is on its way there. */
export type Asked = Pick<
  Now,
  "given" | "view" | "hand" | "window" | "front" | "lean" | "into" | "fade"
>;
export class Picture {
  private readonly sides = new Sides();
  private readonly made = new Made();
  private last: Composed | undefined;
  private compose(asked: Asked, { wide, high, paper, passing, ...asks }: SketchRoom): Now {
    const { given, view } = asked;
    const edges = edgesFor(given, view, { ...asks, wide });
    const now = { ...asked, size: { wide, high }, edges, paper, passing };
    this.last = compose(now, this.sides);
    return now;
  }
  draw(shapes: Parameters<Live["draw"]>[0], asked: Asked, room: SketchRoom): void {
    const now = this.compose(asked, room);
    if (this.last) {
      this.made.draw(shapes, this.last, placeWords(this.last, now, room));
    }
  }
  /** From where one sees it when nothing is on its way. */
  stance(
    { given, view, front }: Pick<Asked, "given" | "view" | "front">,
    room: SketchRoom,
  ): Stance {
    const { wide, high } = room;
    return stanceFor({ given, front, size: { wide, high }, edges: edgesFor(given, view, room) });
  }
  /**
   * The same from the front, with nothing on its way. `around` is the whole box that it's drawn into, and `area` the part of that
   * which belongs to it.
   */
  html(
    { given, view }: Pick<Asked, "given" | "view">,
    room: SketchRoom,
    [area, around]: readonly [Rect, Pick<Rect, "wide" | "high">],
  ): string {
    const still = { hand: undefined, into: undefined, fade: undefined, lean: [0, 0] } as const;
    const asked = { given, view, window: windowOf(given, view), front: 1, ...still };
    const now = this.compose(asked, room);
    const { last } = this;
    const camera = last && movedBy(last.camera, area);
    return last && camera ? htmlOf({ ...last, camera }, placeWords(last, now, room), around) : "";
  }
  /** Which moment is at a point, in seconds. */
  momentAt(at: Point): number | undefined {
    return this.last && momentAt(this.last, at);
  }
  /** Where that is across what one sees of the time, from 0 to 1. */
  partAt(at: Point): number | undefined {
    return this.last && partAt(this.last, at);
  }
  /** Which lane is there. On the way to another chart, nobody can mean one. */
  laneAt(at: Point): Lane["id"] | undefined {
    const { last } = this;
    const lane = last?.isOwn ? laneAt(last, at) : undefined;
    return lane === undefined ? undefined : last?.scene.side.given.lanes[lane]?.id;
  }
}
