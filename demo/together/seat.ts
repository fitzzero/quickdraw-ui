// A seat at a board, with a line to its server. The server is only a `Room` in this window, with a `TalkRoom` beside
// it for the threads, but everything takes a moment to get there and back, and one can cut the line at any time. An app
// writes such a `Wire` once, for its own line.
import type {
  Hand,
  Room,
  Sent,
  Start,
  Stroke,
  Talk,
  TalkRoom,
  Who,
  Wire,
} from "@fitzzero/quickdraw-ui/board";

/** What everybody at the board has together. */
export interface Table {
  readonly room: Room;
  readonly talks: TalkRoom;
}

type Item = Start | Stroke;
type Reply = Awaited<ReturnType<Wire["send"]>>;
type Line = Parameters<Parameters<NonNullable<Wire["line"]>>[0]>[0];
type SeenHand = Hand & { by: Who; page: string };

/** So long everything is on its way, in milliseconds. */
const FAR = 30;
/** As it comes out at the other end. */
export const copyOf = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const later = (milliseconds: number): Promise<void> =>
  new Promise((then) => {
    setTimeout(then, milliseconds);
  });

export class Seat implements Wire {
  readonly page: string;
  readonly who: Who;
  readonly talk: Talk;
  private readonly table: Table;
  /** Everybody at this board, along with this one. */
  private readonly all: readonly Seat[];
  private isUp = true;
  private canDraw = true;
  /** Counts how often the line broke. What was on its way then never arrives. */
  private breaks = 0;
  private up = Promise.resolve();
  private down = Promise.resolve();
  private readonly ears = new Set<(item: Item) => void>();
  private readonly handEars = new Set<(hand: SeenHand) => void>();
  private readonly lineEars = new Set<(line: Line) => void>();
  /** Whatever somebody hears of the threads begins anew once the line is back. */
  private readonly begins = new Set<() => void>();

  constructor(table: Table, all: readonly Seat[], who: Who) {
    [this.table, this.all, this.who] = [table, all, who];
    this.page = `page of ${who.name}`;
    this.talk = this.talkOver(table.talks.seat(who));
  }
  get room(): Room {
    return this.table.room;
  }

  /** The last stroke that the server knows. */
  get at(): number {
    return this.room.n;
  }

  // --- what the board asks for

  follow(heard: (item: Item) => void): () => void {
    this.ears.add(heard);
    this.come();
    return () => this.ears.delete(heard);
  }
  async send(sent: Sent): Promise<Reply> {
    await this.through("up");
    if (!this.canDraw) {
      await this.through("down");
      return { wrong: ["You can only look at this board."] };
    }
    const before = this.room.n;
    const { stroke, isTaken, wrong } = this.room.take(copyOf(sent), this.who, performance.now());
    if (stroke && stroke.n > before) {
      for (const seat of this.all) {
        seat.hear(stroke);
      }
      this.table.talks.follow();
    }
    await this.through("down");
    return { ...(stroke && { n: stroke.n }), ...(isTaken && { isTaken }), wrong };
  }
  hand(hand: Hand): void {
    const { table, who, page } = this;
    if (this.isUp) {
      table.room.hold(copyOf(hand), who, page, performance.now());
      table.talks.hold(copyOf(hand), who, page);
      this.show({ ...copyOf(hand), by: who, page });
    }
  }
  hands(heard: (hand: SeenHand) => void): () => void {
    this.handEars.add(heard);
    return () => this.handEars.delete(heard);
  }
  line(heard: (line: Line) => void): () => void {
    this.lineEars.add(heard);
    heard({ isUp: this.isUp, canDraw: this.canDraw });
    return () => this.lineEars.delete(heard);
  }

  // --- what happens to it

  /** Cuts the line, or puts it back. */
  turn(isUp: boolean): void {
    this.isUp = isUp;
    this.breaks += isUp ? 0 : 1;
    this.tell();
    if (isUp) {
      this.come();
      this.begins.forEach((begin) => begin());
    } else {
      this.room.leave(this.page);
      this.show({ by: this.who, page: this.page });
    }
  }
  /** From now on this one may draw, or only look. */
  let(canDraw: boolean): void {
    this.canDraw = canDraw;
    this.tell();
  }
  private tell(): void {
    const { isUp, canDraw, lineEars } = this;
    lineEars.forEach((heard) => heard({ isUp, canDraw }));
  }

  // --- the threads

  /** The same, but all of it goes over this line. */
  private talkOver(talk: Talk): Talk {
    const send = async (what: () => Promise<void>): Promise<void> => {
      await this.through("up");
      await what();
      await this.through("down");
    };
    return {
      threads: (heard) => this.listen((then) => talk.threads(then), heard),
      words: (thread, heard) => this.listen((then) => talk.words(thread, then), heard),
      say: (word) => send(() => talk.say(copyOf(word))),
      change: (thread, to) => send(() => talk.change(thread, copyOf(to))),
    };
  }
  private listen<T>(
    follow: (then: (item: T) => void) => () => void,
    heard: (item: T) => void,
  ): () => void {
    let leave: (() => void) | undefined;
    const begin = (): void => {
      leave?.();
      leave = follow((item) => {
        const copy = copyOf(item);
        void this.through("down", () => heard(copy)).catch(() => {
          // It comes along with the line.
        });
      });
    };
    begin();
    this.begins.add(begin);
    return () => {
      leave?.();
      this.begins.delete(begin);
    };
  }

  // --- on the way

  /** One way, in order. When the line breaks meanwhile, nobody ever hears whether something arrived. */
  private through(way: "up" | "down", deliver?: () => void): Promise<void> {
    const { breaks, isUp } = this;
    const flight = later(FAR);
    const step = this[way].then(async () => {
      await flight;
      if (!isUp || !this.isUp || this.breaks !== breaks) {
        throw new Error("The line is gone.");
      }
      deliver?.();
    });
    this[way] = step.catch(() => {});
    return step;
  }
  private hear(item: Item): void {
    const copy = copyOf(item);
    void this.through("down", () => this.ears.forEach((heard) => heard(copy))).catch(() => {
      // The whole board comes along with the line.
    });
  }
  /** Whoever comes hears the whole board first. */
  private come(): void {
    const start = copyOf(this.room.start());
    void this.through("down", () => this.ears.forEach((heard) => heard(start))).catch(() => {});
  }
  private show(hand: SeenHand): void {
    for (const seat of this.all.filter((one) => one !== this && one.isUp)) {
      seat.handEars.forEach((heard) => heard(hand));
    }
  }
}
