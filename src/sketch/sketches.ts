// Looks after the sketches of a page: which box has which of them, and when each has to be drawn anew. All others are only
// copied into the next picture, as the words around them are.
import { type Part, rectOf as placeOf } from "#engine/given";
import { Lights } from "#engine/lights";
import type { Id } from "#engine/list";
import type { Cell } from "#engine/page";
import type { Rect, Shapes } from "#engine/shape";
import {
  AT_REST,
  type Heard,
  type Host,
  type Live,
  type Moment,
  type SketchRoom,
  type Seat,
  type OwnSketch,
  type Sketches,
  sketchOf,
  type Stage,
  placesAny,
} from "#engine/sketch";
import { Passage } from "#sketch/passage";
import { seenIn } from "#sketch/rects";
import { rectAmong, seatAmong, Seats, sizeAmong } from "#sketch/seats";

/** One of them, with what it looked like the last time. */
interface Own {
  live: Live;
  /** On the way to that from what was there before. */
  passage: Passage | undefined;
  readonly shapes: Lights;
  /** Where it wants boxes of the drawing. */
  readonly seats: Seats;
  /** Which boxes around it it has asked for, and where they were then. */
  readonly asked: Map<string, Rect | undefined>;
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
type Seen = Omit<SketchRoom, keyof typeof AT_REST>;
interface Written {
  readonly room: Seen;
  readonly isPlaced: boolean;
  readonly turn: number;
  readonly html: string | undefined;
}
const isSame = (one: Seen, other: Seen): boolean =>
  one.wide === other.wide &&
  one.high === other.high &&
  one.paper === other.paper &&
  one.isCalm === other.isCalm &&
  one.isFlat === other.isFlat;

const isSameRect = (one: Rect | undefined, other: Rect | undefined): boolean =>
  one === other ||
  (one?.x === other?.x &&
    one?.y === other?.y &&
    one?.wide === other?.wide &&
    one?.high === other?.high);
/** Nothing is scrolled. */
const STILL: Stage = { scrolledTo: () => 0 };
/** Nobody can measure anything. */
const NOWHERE = (): Rect => ({ x: 0, y: 0, wide: 0, high: 0 });

export class Desk implements Sketches {
  private readonly host: Host;
  private readonly all = new WeakMap<object, Map<number, Own>>();
  private behind: OwnSketch | undefined;
  private now: Moment | undefined;
  private stage = STILL;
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

  lie(behind: OwnSketch | undefined): boolean {
    const isOther = (behind === undefined) !== (this.behind === undefined);
    this.behind = behind;
    // The page itself can be about to become another one. So nobody asks for that here.
    const own = this.all.get(this)?.get(0);
    return own && behind ? this.take(own, behind) || isOther : isOther;
  }
  sketchIn(part: Part, cell: Cell): OwnSketch | undefined {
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
  private ownOf(part: Part, at: number, sketch: OwnSketch): Own {
    const home = this.homeOf(part, at);
    const boxes = this.all.get(home) ?? new Map<number, Own>();
    this.all.set(home, boxes);
    const known = boxes.get(at);
    if (known) {
      return known;
    }
    const own: Own = {
      ...{ live: sketch.open(() => this.call(own)), passage: undefined, shapes: new Lights() },
      ...{ seats: new Seats(), asked: new Map() },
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

  follow(part: Part, at: number, sketch: OwnSketch): boolean {
    const own = this.known(part, at);
    // Nobody may have seen it yet. When somebody does, it's drawn for the first time.
    return own !== undefined && this.take(own, sketch);
  }
  private take(own: Own, sketch: OwnSketch): boolean {
    const isOther = own.live.take(sketch);
    if (isOther === undefined) {
      this.pass(own, sketch);
    }
    if (isOther !== false) {
      this.age(own);
    }
    return isOther !== false;
  }
  /** Another kind of sketch comes. Behind a page, one sees how it does that, when both have depth and somebody has seen the first. */
  private pass(own: Own, sketch: OwnSketch): void {
    const { passage, live } = own;
    if (passage && passage.source.take(sketch) !== undefined) {
      // Somebody goes back before they have arrived.
      passage.turn();
      own.live = passage.target;
      return;
    }
    own.live = sketch.open(() => this.call(own));
    // Only what somebody sees right now can go. Something from a while ago would have to come back for that.
    const { seen } = this;
    const isSeen = this.behind === sketch && seen.has(own) && own.room?.isCalm === false;
    if (isSeen && live.stand && own.live.stand && !own.written) {
      own.passage = new Passage(live, own.live);
    } else {
      own.passage = undefined;
      own.shapes.clear();
    }
  }
  /** What somebody does behind the page, and where they are in that. */
  private get lying(): Own | undefined {
    return this.behind && this.all.get(this)?.get(0);
  }
  place(): unknown {
    return this.lying?.live.place?.();
  }
  goTo(place: unknown): void {
    const [{ behind }, page] = [this, this.host.page()];
    const own = behind && page && this.ownOf(page, 0, behind);
    own?.live.goTo?.(place);
  }
  much(): number {
    return this.lying?.passage?.much ?? 1;
  }
  hear(part: Part, at: number, heard: Heard): boolean {
    // Code can have taken it away. Then whatever was there hears nothing any more.
    const own = this.sketchIn(part, part.list.cells[at] as Cell) && this.known(part, at);
    const isOther = own?.live.hear?.(heard) === true;
    if (own && isOther) {
      this.age(own);
    }
    return isOther;
  }
  toldIn(part: Part, at: number): string | undefined {
    return this.known(part, at)?.live.told?.();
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

  begin(now?: Moment, stage = STILL): void {
    [this.now, this.stage, this.soon] = [now, stage, undefined];
    this.seen.clear();
    this.drawers.clear();
  }
  /** Where one sees a box in this picture. */
  private readonly seenAt = (part: Part, at: number): Rect => seenIn(part, at, this.stage);
  shapesIn(part: Part, at: number): Shapes | undefined {
    const sketch = this.sketchIn(part, part.list.cells[at] as Cell);
    if (!sketch || !this.now) {
      return undefined;
    }
    const own = this.ownOf(part, at, sketch);
    const { wide, high } = placeOf(part, at);
    const room = { wide, high, ...this.now };
    const { room: last } = own;
    this.seen.add(own);
    const isLike =
      last !== undefined && isSame(last, room) && !this.isElsewhere(own, part, at, this.seenAt);
    const isDue = !isLike || own.isOld || own.turn !== this.turn || isNext(own, room.time);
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
    const { shapes, seats } = own;
    const live = own.passage && !room.isCalm ? own.passage : own.live;
    if (!own.live.keeps) {
      shapes.clear();
    }
    seats.clear();
    own.asked.clear();
    // By this number, all of it goes along with its box.
    shapes.tag = at;
    let after: number | undefined;
    try {
      after = live.draw(shapes, { ...room, ...this.among(own, part, at, this.seenAt) });
    } catch (error) {
      // It costs its own box, but not the page.
      this.host.report(error);
      shapes.clear();
      seats.clear();
    }
    own.passage = live === own.passage && !own.passage.isOver ? own.passage : undefined;
    [own.room, own.isOld, own.turn] = [room, false, this.turn];
    // Its boxes are somewhere else now than where the browser has shown them.
    own.written = undefined;
    own.next = after === undefined ? undefined : room.time + after;
  }
  /** What it can ask about the page around it, and where it wants boxes of that. `rectIn` says where they lie. */
  private among(
    { seats, asked }: Own,
    part: Part,
    at: number,
    rectIn: NonNullable<Host["rectIn"]>,
  ): Pick<SketchRoom, keyof typeof AT_REST> {
    const find = rectAmong(part, at, (box) => rectIn(part, box));
    const sizeOf = sizeAmong(this.host, part, at, rectIn);
    return {
      place: (name, point, how) => seats.take(name, point, how),
      sizeOf: (name, id) => {
        seats.names.add(name);
        return sizeOf(name, id);
      },
      rectOf: (name) => {
        const rect = find(name);
        asked.set(name, rect);
        return rect;
      },
    };
  }
  /** Whether a box that it has asked for lies somewhere else by now. */
  private isElsewhere(
    { asked }: Own,
    part: Part,
    at: number,
    rectIn: NonNullable<Host["rectIn"]>,
  ): boolean {
    const find = rectAmong(part, at, (box) => rectIn(part, box));
    return [...asked].some(([name, rect]) => !isSameRect(rect, find(name)));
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

  htmlIn(part: Part, at: number, room: Seen, isPlaced = false): string | undefined {
    const sketch = this.sketchIn(part, part.list.cells[at] as Cell);
    if (!sketch) {
      return undefined;
    }
    const own = this.ownOf(part, at, sketch);
    const { turn } = this;
    const { rectIn = NOWHERE } = this.host;
    const isRight =
      own.written?.turn === turn &&
      own.written.isPlaced === isPlaced &&
      !this.isElsewhere(own, part, at, rectIn);
    if (!own.written || !isRight || !isSame(own.written.room, room)) {
      const html = this.stillOf(own, [part, at], room, isPlaced);
      own.written = { room, turn, isPlaced, html };
      // Its boxes are where the browser shows them now, or nowhere. So the engine draws it anew once it's back.
      own.room = undefined;
    }
    return own.written.html;
  }
  private stillOf(
    own: Own,
    [part, at]: readonly [Part, number],
    room: Seen,
    isPlaced: boolean,
  ): string | undefined {
    const { rectIn = NOWHERE } = this.host;
    let html = "";
    own.seats.clear();
    own.asked.clear();
    try {
      const boxes = rectIn === NOWHERE ? AT_REST : this.among(own, part, at, rectIn);
      html = own.live.html({ ...room, ...boxes });
    } catch (error) {
      this.host.report(error);
    }
    // On paper, the names of what lies behind a page stand in their rows, and each would lie on the wrong thing. So they are
    // there alone.
    const isWrong = !isPlaced && this.isPage(part, at) && placesAny(part, own.seats.names);
    return isWrong ? undefined : html;
  }
}
/** Somebody can ask for the same picture twice, and "as soon as you can" means the next one. */
const isNext = ({ room, next = Number.POSITIVE_INFINITY }: Own, time: number): boolean =>
  time >= next && time > (room?.time ?? 0);
/** When it can be drawn again at the earliest. */
const readyAt = ({ live, room }: Own): number => (room?.time ?? 0) + (live.every ?? 0);
