// Looks after the sketches of a page: which box has which of them, and when each has to be drawn anew. All others are only
// copied into the next picture, as the words around them are.
import { type Part, rectOf } from "#engine/given";
import { Lights } from "#engine/lights";
import type { Id } from "#engine/list";
import type { Cell } from "#engine/page";
import type { Shapes } from "#engine/shape";
import {
  AT_REST,
  type Heard,
  type Host,
  type Live,
  type Moment,
  type Room,
  type Seat,
  type Sketch,
  type Sketches,
  sketchOf,
} from "#engine/sketch";
import { seatAmong, Seats, sizeAmong } from "#sketch/seats";

/** One of them, with what it looked like the last time. */
interface Own {
  live: Live;
  readonly shapes: Lights;
  /** Where it wants boxes of the drawing. */
  readonly seats: Seats;
  /** For whom it was drawn, and when. */
  room: Seen | undefined;
  /** Something has changed since then. */
  isOld: boolean;
  /** When it wants to be drawn again by itself. */
  next: number | undefined;
  /** How often all of them were to be drawn anew by then. */
  turn: number;
  /** What a browser shows of it, as long as that's still right. */
  written: Written | undefined;
}
type Seen = Omit<Room, keyof typeof AT_REST>;
interface Written {
  readonly room: Seen;
  readonly turn: number;
  readonly html: string;
}
const isSame = (one: Seen, other: Seen): boolean =>
  one.wide === other.wide &&
  one.high === other.high &&
  one.paper === other.paper &&
  one.isCalm === other.isCalm;

export class Desk implements Sketches {
  private readonly host: Host;
  private readonly all = new WeakMap<object, Map<number, Own>>();
  private behind: Sketch | undefined;
  private now: Moment | undefined;
  private turn = 0;
  /** Those that one sees right now, and when the first of them wants to be drawn again. */
  private readonly seen = new Set<Own>();
  private soon: number | undefined;
  /** For each part in which somebody asks for a place: who draws there. */
  private readonly drawers = new Map<Part, readonly (readonly [number, Seats])[]>();
  constructor(host: Host) {
    this.host = host;
  }

  // --- which box has which

  lie(behind: Sketch | undefined): void {
    this.behind = behind;
    const own = this.all.get(this)?.get(0);
    if (own && behind) {
      // The page itself can be about to become another one. So nobody asks for that here.
      this.take(own, behind);
    }
  }
  sketchIn(part: Part, cell: Cell): Sketch | undefined {
    return this.isPage(part, cell.at) ? this.behind : sketchOf(part, cell);
  }
  private isPage(part: Part, at: number): boolean {
    return at === 0 && part === this.host.page();
  }
  /** What lies behind the page goes on when another page comes. All else belongs to its part. */
  private homeOf(part: Part, at: number): object {
    return this.isPage(part, at) ? this : part;
  }
  private known(part: Part, at: number): Own | undefined {
    return this.all.get(this.homeOf(part, at))?.get(at);
  }
  private ownOf(part: Part, at: number, sketch: Sketch): Own {
    const home = this.homeOf(part, at);
    const boxes = this.all.get(home) ?? new Map<number, Own>();
    this.all.set(home, boxes);
    const known = boxes.get(at);
    if (known) {
      return known;
    }
    const own: Own = {
      ...{ live: sketch.open(() => this.call(own)), shapes: new Lights(), seats: new Seats() },
      ...{ room: undefined, isOld: true, next: undefined, turn: this.turn, written: undefined },
    };
    boxes.set(at, own);
    return own;
  }
  /** It wants to be drawn, though nobody has given it anything. */
  private call(own: Own): void {
    this.age(own);
    this.host.refresh();
  }

  // --- what changes

  follow(part: Part, at: number, sketch: Sketch): boolean {
    const own = this.known(part, at);
    // Nobody may have seen it yet. When somebody does, it's drawn for the first time.
    return own !== undefined && this.take(own, sketch);
  }
  private take(own: Own, sketch: Sketch): boolean {
    const isOther = own.live.take(sketch);
    if (isOther === undefined) {
      own.live = sketch.open(() => this.call(own));
      own.shapes.clear();
    }
    if (isOther !== false) {
      this.age(own);
    }
    return isOther !== false;
  }
  hear(part: Part, at: number, heard: Heard): boolean {
    const own = this.known(part, at);
    const isOther = own?.live.hear?.(heard) === true;
    if (own && isOther) {
      this.age(own);
    }
    return isOther;
  }
  /** Something has changed, and one sees that with the next picture that it wants to have. */
  private age(own: Own): void {
    own.isOld = true;
    own.written = undefined;
    if (this.seen.has(own)) {
      this.wake(readyAt(own));
    }
  }
  redraw(): void {
    this.turn += 1;
    for (const own of this.seen) {
      this.wake(readyAt(own));
    }
  }

  // --- a picture

  begin(now?: Moment): void {
    [this.now, this.soon] = [now, undefined];
    this.seen.clear();
    this.drawers.clear();
  }
  shapesIn(part: Part, at: number): Shapes | undefined {
    const sketch = this.sketchIn(part, part.list.cells[at] as Cell);
    if (!sketch || !this.now) {
      return undefined;
    }
    const own = this.ownOf(part, at, sketch);
    const { wide, high } = rectOf(part, at);
    const room = { wide, high, ...this.now };
    const { room: last, next = Number.POSITIVE_INFINITY } = own;
    this.seen.add(own);
    const isLike = last !== undefined && isSame(last, room);
    // Somebody can ask for the same picture twice, and "as soon as you can" means the next one.
    const isNext = room.time >= next && room.time > (last?.time ?? 0);
    const isDue = !isLike || own.isOld || own.turn !== this.turn || isNext;
    // It has said how long it can wait. But with another size, it would stick out of its box, or leave a gap.
    if (isDue && (!isLike || room.time >= readyAt(own))) {
      this.draw(own, part, at, room);
    } else if (isDue) {
      this.wake(readyAt(own));
    }
    this.wake(own.next);
    return own.shapes;
  }
  private draw(own: Own, part: Part, at: number, room: Seen): void {
    const { live, shapes, seats } = own;
    if (!live.keeps) {
      shapes.clear();
    }
    seats.clear();
    // By this number, all of it goes along with its box.
    shapes.tag = at;
    const place: Room["place"] = (name, point, how) => seats.take(name, point, how);
    let after: number | undefined;
    try {
      after = live.draw(shapes, { ...room, place, sizeOf: sizeAmong(this.host, part, at) });
    } catch (error) {
      // It costs its own box, but not the page.
      this.host.report(error);
      shapes.clear();
      seats.clear();
    }
    [own.room, own.isOld, own.turn] = [room, false, this.turn];
    own.next = after === undefined ? undefined : room.time + after;
  }
  seatOf(part: Part, at: number, id?: Id): Seat | null {
    return seatAmong(part, [at, id], this.drawers.get(part) ?? this.drawersIn(part));
  }
  /** Whoever wants to know where a box belongs asks before those are drawn that say so. So they are drawn now. */
  private drawersIn(part: Part): readonly (readonly [number, Seats])[] {
    const drawers = part.list.cells.flatMap((cell): readonly (readonly [number, Seats])[] => {
      const { at } = cell;
      const sketch = part.isThere[at] ? this.sketchIn(part, cell) : undefined;
      if (!sketch) {
        return [];
      }
      this.shapesIn(part, at);
      return [[at, this.ownOf(part, at, sketch).seats]];
    });
    this.drawers.set(part, drawers);
    return drawers;
  }
  private wake(time: number | undefined): void {
    if (time !== undefined) {
      this.soon = Math.min(this.soon ?? time, time);
    }
  }
  wait(now: number): number | undefined {
    return this.soon === undefined ? undefined : Math.max(0, this.soon - now);
  }

  // --- the same for a browser

  htmlIn(part: Part, at: number, room: Seen): string | undefined {
    const sketch = this.sketchIn(part, part.list.cells[at] as Cell);
    if (!sketch) {
      return undefined;
    }
    const own = this.ownOf(part, at, sketch);
    const { turn } = this;
    if (own.written?.turn !== turn || !isSame(own.written.room, room)) {
      let html = "";
      try {
        html = own.live.html({ ...room, ...AT_REST });
      } catch (error) {
        this.host.report(error);
      }
      own.written = { room, turn, html };
    }
    return own.written.html;
  }
}
/** When it can be drawn again at the earliest. */
const readyAt = ({ live, room }: Own): number => (room?.time ?? 0) + (live.every ?? 0);
