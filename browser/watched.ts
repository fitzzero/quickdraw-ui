// Two windows at one board, and agents who draw there. Time only passes when a test says so. So it's all the same how
// quick a machine is.
import type { Frame, Locator, Page } from "playwright/test";
import { Board } from "./board";

interface Seat {
  readonly room: { readonly start: () => { readonly text: string } };
  readonly page: string;
  readonly at: number;
  readonly hand: (hand: object) => void;
  readonly send: (sent: object) => Promise<unknown>;
}
/** What the page gives to the console. */
interface Bench {
  readonly agent: Seat;
  /** Those with a window, and whoever a test adds. */
  readonly seats: readonly Seat[];
  /** Another agent, once there is one. */
  other?: Seat;
}
interface Rect {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
}
interface Lab {
  readonly board: { readonly where: (at: string) => Rect | undefined };
}
interface Beside {
  readonly places?: Readonly<Record<string, readonly [x: number, y: number]>>;
  readonly notes?: readonly object[];
}
/** Whoever draws: Ada's agent, another one, or she herself. */
export type By = "agent" | "other" | "Ada";
/** Whatever Ben sees, and the time that passes for both windows. */
export class Watched {
  readonly page: Page;
  readonly ada: Board;
  readonly ben: Board;
  private readonly frame: Frame;
  private strokes = 0;
  constructor(page: Page, [ada, ben]: readonly [ada: Board, ben: Board]) {
    [this.page, this.ada, this.ben] = [page, ada, ben];
    this.frame = page.frames().find((one) => one.url().endsWith("ben")) as Frame;
  }
  /** Two windows, and their clocks stand still. */
  static async open(page: Page, text = "", isFinger = false): Promise<Watched> {
    await page.clock.install({ time: new Date("2026-01-01T10:00:00") });
    const both = await Board.together(page, text, isFinger);
    await page.clock.pauseAt(new Date("2026-01-01T11:00:00"));
    const watched = new Watched(page, both);
    for (const one of both) {
      one.pass = (milliseconds) => watched.pass(milliseconds);
    }
    await watched.pass(1000);
    await watched.hand({ does: "thinks" });
    await watched.pass(100);
    return watched;
  }
  /** The agent says what it does, or Ada's window does that. */
  hand(does: object, by: "agent" | "Ada" = "agent"): Promise<void> {
    return this.page.evaluate(
      ([now, who]) => {
        const { agent, seats } = window as unknown as Bench;
        (who === "Ada" ? seats[0] : agent)?.hand(now);
      },
      [does, by] as const,
    );
  }
  /** Ben has an agent, too. */
  addAgent(): Promise<void> {
    return this.page.evaluate(() => {
      const bench = window as unknown as Bench;
      const { table, all, constructor } = bench.agent as unknown as Record<string, object>;
      const Another = constructor as new (...of: readonly unknown[]) => Seat;
      bench.other = new Another(table, all, { id: "ben", name: "Ben's agent", isAgent: true });
      bench.other.hand({ does: "thinks" });
    });
  }
  pass(milliseconds: number): Promise<void> {
    return this.page.clock.runFor(milliseconds);
  }
  /** The same, but each window only paints one picture of it. */
  leap(milliseconds: number): Promise<void> {
    return this.page.clock.fastForward(milliseconds);
  }
  /** The agent draws, or somebody else. Ben has seen one picture of that. */
  async draw(changes: readonly object[], beside: Beside = {}, by: By = "agent"): Promise<void> {
    await this.send(changes, beside, by);
    // So long a stroke is on its way, there and back, and then comes the picture.
    await this.pass(60);
    await this.pass(20);
  }
  send(changes: readonly object[], beside: Beside, by: By): Promise<void> {
    const sent = { id: `stroke ${++this.strokes}`, changes, beside };
    return this.page.evaluate(
      ([stroke, who]) => {
        const { agent, other = agent, seats } = window as unknown as Bench;
        const seat = (who === "Ada" ? seats[0] : who === "other" ? other : agent) as Seat;
        // Her window hasn't drawn this itself. It comes from another one of hers.
        const from = who === "Ada" ? `another ${seat.page}` : seat.page;
        void seat.send({ ...stroke, page: from, at: seat.at });
      },
      [sent, by] as const,
    );
  }
  /** The drawing, as their server has it. */
  text(): Promise<string> {
    return this.page.evaluate(() => (window as unknown as Bench).seats[0]?.room.start().text ?? "");
  }
  /** Which of these Ben sees by now. */
  seen(paths: readonly string[]): Promise<readonly string[]> {
    return this.frame.evaluate(
      (all) => all.filter((path) => (window as unknown as Lab).board.where(path) !== undefined),
      paths,
    );
  }
  /** Where a box is in his window right now. */
  where(path: string): Promise<Rect | undefined> {
    return this.frame.evaluate((at) => (window as unknown as Lab).board.where(at), path);
  }
  /** How many pictures his window asks for in this time. */
  async pictures(milliseconds: number): Promise<number> {
    await this.frame.evaluate(() => {
      const ask = window.requestAnimationFrame;
      Object.assign(window, { asked: 0 });
      window.requestAnimationFrame = (then) => {
        (window as unknown as { asked: number }).asked += 1;
        return ask.call(window, then);
      };
    });
    await this.pass(milliseconds);
    return this.frame.evaluate(() => (window as unknown as { asked: number }).asked);
  }
  /** The star of the agent, with its name. It fades when it goes, and nobody has to wait for that. */
  get star(): Locator {
    return this.ben.part("pointer:not([hidden])").filter({ hasText: "Ada's agent" });
  }
}
