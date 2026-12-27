// A seat at a board, with a line to its server. The server is only a `Room` in this window, but everything takes
// a moment to get there and back, and one can cut the line at any time. An app writes such a `Wire` once, for its
// own line.
import type { Hand, Room, Sent, Start, Stroke, Who, Wire } from "@fitzzero/quickdraw-ui/board";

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
  private readonly room: Room;
  /** Everybody at this board, along with this one. */
  private readonly all: readonly Seat[];
  private isUp = true;
  private canDraw = true;
  /** Counts how often the line broke. What was on its way then never arrives. */
  private breaks = 0;
  private readonly ears = new Set<(item: Item) => void>();
  private readonly handEars = new Set<(hand: SeenHand) => void>();
  private readonly lineEars = new Set<(line: Line) => void>();

  constructor(room: Room, all: readonly Seat[], who: Who) {
    [this.room, this.all, this.who] = [room, all, who];
    this.page = `page of ${who.name}`;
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
    await this.go();
    if (!this.canDraw) {
      return { wrong: ["You can only look at this board."] };
    }
    const before = this.room.n;
    const { stroke, isTaken, wrong } = this.room.take(copyOf(sent), this.who, performance.now());
    if (stroke && stroke.n > before) {
      for (const seat of this.all) {
        seat.hear(stroke);
      }
    }
    await this.go();
    return { ...(stroke && { n: stroke.n }), ...(isTaken && { isTaken }), wrong };
  }
  hand(hand: Hand): void {
    const { room, who, page } = this;
    if (this.isUp) {
      room.hold(copyOf(hand), who, page, performance.now());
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

  // --- on the way

  /** One way, there or back. When the line breaks meanwhile, nobody ever hears whether something arrived. */
  private async go(): Promise<void> {
    const { breaks, isUp } = this;
    await later(FAR);
    if (!isUp || this.breaks !== breaks) {
      throw new Error("The line is gone.");
    }
  }
  private hear(item: Item): void {
    void this.go().then(
      () => this.ears.forEach((heard) => heard(item)),
      () => {
        // The whole board comes along with the line.
      },
    );
  }
  /** Whoever comes hears the whole board first. */
  private come(): void {
    void this.go().then(
      () => {
        const start = this.room.start();
        this.ears.forEach((heard) => heard(start));
      },
      () => {},
    );
  }
  private show(hand: SeenHand): void {
    for (const seat of this.all.filter((one) => one !== this && one.isUp)) {
      seat.handEars.forEach((heard) => heard(hand));
    }
  }
}
