// Looks after the sketches of a page: which box has which of them, and when each has to be drawn anew. All others are only
// copied into the next picture, as the words around them are.
import { Lights } from "#engine/lights";
import type { Shapes } from "#engine/shape";
import type { Heard, Live, Room, Sketch, Sketches } from "#engine/sketch";

/** One of them, with what it looked like the last time. */
interface Own {
  live: Live;
  readonly shapes: Lights;
  /** For whom it was drawn, and when. */
  room: Room | undefined;
  /** Something has changed since then. */
  isOld: boolean;
  /** When it wants to be drawn again by itself. */
  next: number | undefined;
  /** How often all of them were to be drawn anew by then. */
  turn: number;
  /** What a browser shows of it, as long as that's still right. */
  written: Written | undefined;
}
interface Written {
  readonly room: Room;
  readonly turn: number;
  readonly html: string;
}
const isSame = (one: Room, other: Room): boolean =>
  one.wide === other.wide &&
  one.high === other.high &&
  one.paper === other.paper &&
  one.isCalm === other.isCalm;

export class Desk implements Sketches {
  private readonly report: (error: unknown) => void;
  private readonly all = new WeakMap<object, Map<number, Own>>();
  private turn = 0;
  /** Those that one sees right now, and when the first of them wants to be drawn again. */
  private readonly seen = new Set<Own>();
  private soon: number | undefined;
  constructor(report: (error: unknown) => void) {
    this.report = report;
  }

  follow(home: object, at: number, sketch: Sketch): boolean {
    const own = this.all.get(home)?.get(at);
    if (!own) {
      // Nobody has seen it yet. When somebody does, it's drawn for the first time.
      return false;
    }
    const isOther = own.live.take(sketch);
    if (isOther === undefined) {
      own.live = sketch.open();
    }
    if (isOther !== false) {
      this.age(own);
    }
    return isOther !== false;
  }
  /** Something has changed, and one sees that with the next picture that it wants to have. */
  private age(own: Own): void {
    own.isOld = true;
    own.written = undefined;
    if (this.seen.has(own)) {
      this.wake(readyAt(own));
    }
  }
  shapesOf(home: object, at: number, sketch: Sketch, room: Room): Shapes {
    const own = this.ownOf(home, at, sketch);
    const { room: last, next = Number.POSITIVE_INFINITY } = own;
    this.seen.add(own);
    const isLike = last !== undefined && isSame(last, room);
    const isDue = !isLike || own.isOld || own.turn !== this.turn || room.time >= next;
    // It has said how long it can wait. But with another size, it would stick out of its box, or leave a gap.
    if (isDue && (!isLike || room.time >= readyAt(own))) {
      this.draw(own, at, room);
    } else if (isDue) {
      this.wake(readyAt(own));
    }
    this.wake(own.next);
    return own.shapes;
  }
  private draw(own: Own, at: number, room: Room): void {
    const { live, shapes } = own;
    shapes.clear();
    // By this number, all of it goes along with its box.
    shapes.tag = at;
    let after: number | undefined;
    try {
      after = live.draw(shapes, room);
    } catch (error) {
      // It costs its own box, but not the page.
      this.report(error);
      shapes.clear();
    }
    [own.room, own.isOld, own.turn] = [room, false, this.turn];
    own.next = after === undefined ? undefined : room.time + after;
  }
  htmlOf(home: object, at: number, sketch: Sketch, room: Room): string {
    const own = this.ownOf(home, at, sketch);
    const { turn } = this;
    if (own.written?.turn !== turn || !isSame(own.written.room, room)) {
      let html = "";
      try {
        html = own.live.html(room);
      } catch (error) {
        this.report(error);
      }
      own.written = { room, turn, html };
    }
    return own.written.html;
  }
  private ownOf(home: object, at: number, sketch: Sketch): Own {
    const boxes = this.all.get(home) ?? new Map<number, Own>();
    this.all.set(home, boxes);
    const known = boxes.get(at);
    if (known) {
      return known;
    }
    const [live, turn] = [sketch.open(), this.turn];
    const own: Own = {
      ...{ live, turn, shapes: new Lights() },
      ...{ room: undefined, isOld: true, next: undefined, written: undefined },
    };
    boxes.set(at, own);
    return own;
  }

  begin(): void {
    this.soon = undefined;
    this.seen.clear();
  }
  private wake(time: number | undefined): void {
    if (time !== undefined) {
      this.soon = Math.min(this.soon ?? time, time);
    }
  }
  wait(now: number): number | undefined {
    return this.soon === undefined ? undefined : Math.max(0, this.soon - now);
  }
  redraw(): void {
    this.turn += 1;
    for (const own of this.seen) {
      this.wake(readyAt(own));
    }
  }
  hear(home: object, at: number, heard: Heard): boolean {
    const own = this.all.get(home)?.get(at);
    const isOther = own?.live.hear?.(heard) === true;
    if (own && isOther) {
      this.age(own);
    }
    return isOther;
  }
}
/** When it can be drawn again at the earliest. */
const readyAt = ({ live, room }: Own): number => (room?.time ?? 0) + (live.every ?? 0);
