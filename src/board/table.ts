// For tests only: three pages at one board, each over a shaky line. They draw while strokes and answers are on
// their way, arrive twice or never, and the server starts again now and then.
import type { Dice } from "#board/robot";
import { Room } from "#board/room";
import { clone, Way } from "#board/shaky";
import { type Follow, Strokes } from "#board/strokes";
import type { Start } from "#board/wire";

/** Whatever has been answered by now gets to where somebody waits for it. */
export async function rest(): Promise<void> {
  for (let k = 0; k < 4; k++) {
    // eslint-disable-next-line no-await-in-loop -- One after the other is what this is about.
    await Promise.resolve();
  }
}

export class Table {
  room: Room;
  readonly ways = ["Ada", "Ben", "Cleo"].map((name) => new Way(name));
  readonly pages: readonly Strokes[];
  private readonly dice: Dice;

  /** `settled` hears it when a page shows something else, and where each box is then. */
  constructor(dice: Dice, start: Start, settled: (page: Strokes, to: Follow) => void = () => {}) {
    [this.dice, this.room] = [dice, new Room(start, () => 0)];
    this.pages = this.ways.map((way) => {
      const page: Strokes = new Strokes(way, {
        say: () => {},
        settle: (to) => settled(page, to),
      });
      page.open();
      return page;
    });
  }
  /** The next one of this page arrives at the server, and sometimes it arrives twice. */
  take(k: number): void {
    const way = this.ways[k] as Way;
    const sent = way.there.shift();
    if (!sent) {
      return;
    }
    if (this.dice.next() < 0.1) {
      way.there.unshift(clone(sent));
    }
    const before = this.room.n;
    const { stroke, isTaken, wrong } = this.room.take(sent, way.who);
    if (stroke && stroke.n > before) {
      for (const one of this.ways.filter(({ isUp }) => isUp)) {
        one.back.push(() => one.heard(clone(stroke)));
      }
    }
    way.tell(sent.id, { ...(stroke && { n: stroke.n }), ...(isTaken && { isTaken }), wrong });
  }
  hear(k: number): void {
    this.ways[k]?.back.shift()?.();
  }
  cut(k: number): void {
    this.ways[k]?.cut(this.dice.next() < 0.6);
  }
  join(k: number): void {
    this.ways[k]?.join(this.room.start());
  }
  /** Somebody finally notices that an answer will never come. */
  give(k: number): void {
    this.ways[k]?.broken.shift()?.();
  }
  /** The server starts again with all that it has kept. */
  restart(): void {
    this.room = new Room(clone(this.room.start()), () => 0);
    for (const way of this.ways) {
      way.cut(true);
    }
  }
  get isQuiet(): boolean {
    return (
      this.ways.every(
        ({ there, back, broken }) => there.length + back.length + broken.length === 0,
      ) &&
      this.pages.every(
        ({ copy, hasCome, isWaiting }) => copy.mine.length === 0 && hasCome && !isWaiting,
      )
    );
  }
}
/**
 * Each of them does something with their page at any time: that's `draw`. After 90 steps they stop, and
 * everything that is still on its way arrives. Says how long that took, or that it never does.
 */
export async function play(
  table: Table,
  dice: Dice,
  draw: (page: Strokes) => void,
): Promise<number> {
  const often = [
    "draw",
    "take",
    "hear",
    "draw",
    "take",
    "hear",
    "draw",
    "take",
    "hear",
    "hear",
  ] as const;
  const seldom = ["join", "join", "give", "cut", "restart"] as const;
  [0, 1, 2].forEach((k) => table.join(k));
  for (let step = 0; step < 90; step++) {
    const k = dice.below(3);
    const what = dice.next() < 0.88 ? dice.pick(often) : dice.pick(seldom);
    if (what === "draw") {
      draw(table.pages[k] as Strokes);
    } else {
      table[what](k);
    }
    // eslint-disable-next-line no-await-in-loop -- One step after the other.
    await rest();
  }
  let turns = 0;
  while (!table.isQuiet && turns < 3000) {
    const k = turns++ % 3;
    table.join(k);
    table[dice.pick(["take", "hear", "give"] as const)](k);
    // eslint-disable-next-line no-await-in-loop -- One step after the other.
    await rest();
  }
  return table.isQuiet ? turns : Number.POSITIVE_INFINITY;
}
