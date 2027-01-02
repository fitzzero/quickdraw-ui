// Hands on the board of the lab, as people move them: a mouse, or fingers.
import { type CDPSession, expect, type Frame, type Locator, type Page } from "playwright/test";
import { listenForPress, quiet, stretch } from "./waits";

type Point = readonly [x: number, y: number];
interface Rect {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
}
/** What a page of the lab gives to the console. */
interface Lab {
  readonly board: {
    readonly where: (at: string) => Rect | undefined;
    readonly look: (at: string) => void;
  };
}
/** What the page with two windows gives to it. */
interface Served {
  readonly seats?: readonly { readonly room: { readonly start: () => unknown } }[];
}
/** What is on the board: the text of the drawing, the sentences beside it, and where all of that lies. */
export interface Kept {
  readonly text: string;
  readonly places: Readonly<Record<string, Point>>;
  readonly says: readonly string[];
  readonly spots: readonly Point[];
}

/** Where pages lie, and the sentences beside them. */
export interface Beside {
  readonly places?: Kept["places"];
  readonly notes?: readonly {
    readonly id: string;
    readonly says: string;
    /** A sentence stands there on the board. What somebody says about a box has that one instead. */
    readonly at?: Point;
    readonly on?: string;
    readonly by?: string;
    readonly asks?: boolean;
  }[];
}
/** The keyboard of a phone, as far as a page hears of it: one sees less of the page. Says how high it is now. */
export async function keyboardOf(page: Page): Promise<(high: number) => Promise<void>> {
  await page.addInitScript(() => {
    let covered = 0;
    const seen = Object.assign(new EventTarget(), { offsetTop: 0 });
    // Asked anew each time, because a phone only knows how high its window is once it has read the page.
    Object.defineProperty(seen, "height", { get: () => window.innerHeight - covered });
    Object.defineProperty(window, "visualViewport", { value: seen });
    Object.assign(window, {
      cover: (high: number) => {
        covered = high;
        seen.dispatchEvent(new Event("resize"));
      },
    });
  });
  return (high) =>
    page.evaluate((by) => (window as unknown as { cover: (by: number) => void }).cover(by), high);
}

/** The tools by their names, and the key of each. */
export const KEYS = {
  ...{ Hand: "h", Select: "v", Try: "g", Page: "p", Box: "b", Words: "t", Button: "u", Field: "f" },
  ...{ Picture: "i", Arrow: "a", "Say something": "c" },
} as const;
export type Tool = keyof typeof KEYS;
/** The three bars of a board: its tools, what is about all of it, and what is about the selected box. */
type Bar = "Tools" | "Board" | "Selected";

/** In a window that is as wide as this, the editor is open from the beginning. */
const ROOMY = 1100;
/** Longer than `Stands` waits after the last step of the wheel before it settles the bubbles. */
const STILL = 160;
type Box = NonNullable<Awaited<ReturnType<Locator["boundingBox"]>>>;
const sameBox = (one: Box | null, two: Box | null): two is Box =>
  Boolean(
    one &&
    two &&
    two.width > 0 &&
    two.height > 0 &&
    Math.hypot(two.x - one.x, two.y - one.y) < 0.5 &&
    Math.hypot(two.width - one.width, two.height - one.height) < 0.5,
  );
/**
 * Everything about what is selected stands in the small bar at it, or in the editor. Most tests are about the bar, so this
 * closes the editor. Those of the editor itself open it again.
 */
const closeEditor = (frame: Page | Frame): Promise<void> =>
  frame.evaluate((roomy) => {
    if (innerWidth >= roomy) {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "e" }));
    }
  }, ROOMY);
/** A board on which this is drawn already, in a wide window. As whoever opens it finds it, so the editor is open. */
export async function openDrawn(page: Page, text: string, beside: object = {}): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(
    (kept) => localStorage.setItem("quickdraw-board", kept),
    JSON.stringify({ n: 0, text, beside }),
  );
  await page.goto("/board/index.html");
}
/** The middle of a box in the window, or of the word for one of its states. */
export const middleOf = (page: Page, at: string): Promise<Point> =>
  page.evaluate((path) => {
    const { x, y, wide, high } = (window as unknown as Lab).board.where(path) as Rect;
    return [x + wide / 2, y + high / 2] as const;
  }, at);

/** A finger that stays down for so long rests on something, in milliseconds, and then the board asks what one wants there. */
export const RESTS = 500;
/**
 * A finger that a test can move. A busy machine can take half a second from one of its steps to the next, and nobody rests
 * then. So here it's ten times that.
 */
async function fingerOn(page: Page): Promise<CDPSession> {
  await stretch(page, RESTS, RESTS);
  return page.context().newCDPSession(page);
}

/** A board that isn't the whole page, and where it begins. */
interface Part {
  readonly frame: Frame;
  readonly corner: Point;
}
export class Board {
  readonly page: Page;
  /** Whatever went wrong on the page. */
  readonly errors: string[] = [];
  /** Once a test has stopped the clocks, time only passes by this. */
  pass: ((milliseconds: number) => Promise<void>) | undefined;
  private readonly touch: CDPSession | undefined;
  private readonly frame: Page | Frame;
  private readonly corner: Point;

  private constructor(page: Page, touch?: CDPSession, part?: Part) {
    [this.page, this.touch] = [page, touch];
    [this.frame, this.corner] = [part?.frame ?? page, part?.corner ?? [0, 0]];
    page.on("pageerror", (error) => this.errors.push(String(error.stack ?? error)));
  }
  /** Opens an empty board, for a mouse or for a finger. Only Chrome lets a test move a finger. */
  static async open(page: Page, isFinger = false, query = ""): Promise<Board> {
    const board = new Board(page, isFinger ? await fingerOn(page) : undefined);
    await page.goto(`/board/index.html${query}`);
    await expect(page.getByText("Choose the page, and pull one here.")).toBeVisible();
    await closeEditor(page);
    return board;
  }
  /** Opens a board on which somebody has already drawn this. */
  static async with(
    page: Page,
    text: string,
    places: Kept["places"] = {},
    isFinger = false,
    { notes = [] }: Beside = {},
  ): Promise<Board> {
    if (!page.url().startsWith("http")) {
      await page.goto("/tried/index.html?empty");
    }
    const kept = JSON.stringify({ n: 0, text, beside: { places, notes } });
    const board = new Board(page, isFinger ? await fingerOn(page) : undefined);
    await Promise.all([
      page.waitForEvent("load"),
      page.evaluate((start) => {
        localStorage.setItem("quickdraw-board", start);
        location.replace("/board/index.html");
      }, kept),
    ]);
    await board.rest();
    await closeEditor(page);
    return board;
  }
  /** The board of a page as it stands there, with a mouse. So one hears of what goes wrong while the page opens, too. */
  static on(page: Page): Board {
    return new Board(page);
  }
  /** The same board, but from now on with a finger. */
  static async join(page: Page): Promise<Board> {
    return new Board(page, await fingerOn(page));
  }
  /** Two people at one board, each of them in a window of their own. Ada can have a finger there. */
  static async together(
    page: Page,
    text = "",
    isFinger = false,
  ): Promise<readonly [ada: Board, ben: Board]> {
    const finger = isFinger ? await fingerOn(page) : undefined;
    await page.goto(`/together/index.html?in=${encodeURIComponent(text)}`);
    const boards = ["Ada", "Ben"].map(async (name) => {
      const window = page.locator(`iframe[title=${name}]`);
      const { x = 0, y = 0 } = (await window.boundingBox()) ?? {};
      const inside = window.contentFrame();
      await inside.getByRole("toolbar", { name: "Tools" }).waitFor();
      await (text.trim() === ""
        ? expect(inside.getByText("Choose the page, and pull one here.")).toBeVisible()
        : expect(inside.getByRole("button", { name: "Whole board" })).toHaveAttribute(
            "aria-disabled",
            "false",
          ));
      const frame = page.frames().find((one) => one.url().endsWith(name.toLowerCase())) as Frame;
      const board = new Board(page, name === "Ada" ? finger : undefined, { frame, corner: [x, y] });
      await board.rest();
      await closeEditor(frame);
      return board;
    });
    return (await Promise.all(boards)) as [Board, Board];
  }
  /** Whatever is kept is there again, and the editor is closed. */
  async reload(): Promise<void> {
    await this.page.reload();
    await this.rest();
    await closeEditor(this.page);
  }
  get isFinger(): boolean {
    return this.touch !== undefined;
  }

  // --- what is there

  /** With two people at the board, it's what their server has. */
  async kept(): Promise<Kept> {
    // What a hand has done is kept a moment later.
    await this.rest();
    return this.page.evaluate(() => {
      const { seats } = window as unknown as Served;
      const kept = seats
        ? JSON.stringify(seats[0]?.room.start())
        : localStorage.getItem("quickdraw-board");
      const { text = "", beside = {} } = (kept ? JSON.parse(kept) : {}) as {
        text?: string;
        beside?: {
          places?: Record<string, readonly [number, number]>;
          notes?: readonly { says: string; at: readonly [number, number] }[];
        };
      };
      const { places = {}, notes = [] } = beside;
      return {
        ...{ text, places },
        ...{ says: notes.map(({ says }) => says), spots: notes.map(({ at }) => at) },
      };
    });
  }
  /** The text without its numbers, which depend on the hand. */
  async shape(): Promise<string> {
    const { text } = await this.kept();
    return text
      .replaceAll(/\d+ (high|wide)/g, "N $1")
      .replaceAll(/^( .*?)\d+ x \d+/gm, "$1N x N")
      .trim();
  }
  /** Only the lines of the text that are arrows. */
  async arrows(): Promise<readonly string[]> {
    const { text } = await this.kept();
    return text.split("\n").filter((line) => line.includes(" -> "));
  }
  /** Where one sees a box right now, if one does. */
  async see(at: string): Promise<Rect | undefined> {
    const rect = await this.frame.evaluate(
      (path) => (window as unknown as Lab).board.where(path),
      at,
    );
    const [x, y] = this.corner;
    return rect && { ...rect, x: rect.x + x, y: rect.y + y };
  }
  /** Brings a page into sight. */
  async look(at: string): Promise<void> {
    await this.frame.evaluate((path) => (window as unknown as Lab).board.look(path), at);
    await this.rest();
  }
  async isShown(at: string): Promise<boolean> {
    await this.rest();
    return (await this.see(at)) !== undefined;
  }
  /** The middle of a box and its dot, if one sees it. Somebody else can take it away at any moment. */
  async hold(at: string): Promise<readonly [box: Point, dot: Point] | undefined> {
    await this.rest();
    const rect = await this.see(at);
    return rect && [[rect.x + rect.wide / 2, rect.y + rect.high / 2], this.dotOf(rect)];
  }
  /** Where a box is in the window. */
  async where(at: string): Promise<Rect> {
    await this.rest();
    const rect = await this.see(at);
    expect(rect, `where ${at} is`).toBeDefined();
    return rect as Rect;
  }
  /** Where some boxes are, once all of them are there and rest. The page looks itself, or a busy machine would hardly ever. */
  resting(...all: readonly string[]): Promise<readonly Rect[]> {
    return this.frame.evaluate(async (paths) => {
      const { board } = window as unknown as Lab;
      let [last, found] = ["", paths.map((path) => board.where(path))];
      for (let still = 0; still < 10; still++) {
        await new Promise((then) => {
          requestAnimationFrame(() => setTimeout(then));
        });
        found = paths.map((path) => board.where(path));
        const now = JSON.stringify(found);
        if (now !== last || found.includes(undefined)) {
          [last, still] = [now, 0];
        }
      }
      return found as readonly Rect[];
    }, all);
  }
  /** Where a box of the first page is: in the page, or in a row or a column that nobody drew. */
  async find(name: string): Promise<Rect> {
    const rows = ["", "Row.", "Column.", "Row.Column.", "Column.Row."];
    const rect = await this.frame.evaluate(
      (paths) => paths.flatMap((path) => (window as unknown as Lab).board.where(path) ?? [])[0],
      rows.map((row) => `Page.${row}${name}`),
    );
    expect(rect, `where ${name} is`).toBeDefined();
    return rect as Rect;
  }
  /** A point in a box: 0 is its left or upper edge, and 1 the other one. */
  async spot(at: string, across = 0.5, down = 0.5): Promise<Point> {
    const { x, y, wide, high } = await this.where(at);
    return [x + wide * across, y + high * down];
  }
  /** The dot beside a selected box, that an arrow comes out of. For a finger it's at the lower corner. */
  async dot(at: string): Promise<Point> {
    return this.dotOf(await this.where(at));
  }
  private dotOf({ x, y, wide, high }: Rect): Point {
    return [x + wide + 18, this.isFinger ? y + high + 9 : y + high / 2];
  }
  /** Two pictures later, everything has arrived. */
  async rest(): Promise<void> {
    if (this.pass) {
      await this.pass(40);
      return;
    }
    await this.frame.evaluate(
      () =>
        new Promise<void>((then) => {
          requestAnimationFrame(() => requestAnimationFrame(() => then()));
        }),
    );
  }

  /** Until nothing on it is on its way any more, and its letters are sharp. Whoever compares pictures waits for that. */
  quiet(): Promise<void> {
    return quiet(this.frame);
  }

  // --- one hand

  /** What a hand does from now on. With a mouse, somebody has a keyboard for that as well. */
  async choose(tool: Tool): Promise<void> {
    const button = this.bar("Tools").getByRole("button", { name: tool, exact: true });
    if ((await button.count()) > 0 && (await button.getAttribute("aria-pressed")) === "true") {
      // Once more would keep it.
      return;
    }
    if (this.isFinger || this.frame !== this.page) {
      await this.pressTool(tool);
    } else {
      await this.page.keyboard.press(KEYS[tool]);
      await this.rest();
    }
  }
  /** Presses the button of this tool, wherever that is. */
  async pressTool(name: string): Promise<void> {
    const isIt = new RegExp(`^${name}(, kept)?$`);
    const button = this.bar("Tools").getByRole("button", { name: isIt });
    if (!(await button.isVisible())) {
      // It stands at the end, whatever it's called right now.
      await this.hit(this.bar("Tools").locator(".part button").last());
    }
    await this.hit(button);
    await this.rest();
  }
  /** With whatever this hand is. */
  private hit(button: Locator): Promise<void> {
    return this.isFinger ? this.tap(button) : button.click();
  }
  /**
   * Taps a button with a finger, and waits for its press. A browser only makes one of a tap a moment after the finger has gone
   * up, so whoever looks before that sees what was there.
   */
  async tap(button: Locator): Promise<void> {
    const isPressed = await listenForPress(button);
    if (this.touch) {
      const { x = 0, y = 0, width = 0, height = 0 } = (await button.boundingBox()) ?? {};
      // Both at once. On a slow machine the finger would rest in between, and a browser makes no press of that.
      await Promise.all([this.down([x + width / 2, y + height / 2]), this.fingers([], "touchEnd")]);
    } else {
      // On a phone of Playwright's own, which has a finger already.
      await button.tap();
    }
    await isPressed();
    await this.rest();
  }
  async down([x, y]: Point): Promise<void> {
    if (this.touch) {
      await this.fingers([[x, y]], "touchStart");
    } else {
      await this.page.mouse.move(x, y);
      await this.page.mouse.down();
    }
  }
  async move([fromX, fromY]: Point, [x, y]: Point, steps = 5): Promise<void> {
    for (let k = 1; k <= steps; k++) {
      const at: Point = [fromX + ((x - fromX) * k) / steps, fromY + ((y - fromY) * k) / steps];
      await (this.touch ? this.fingers([at], "touchMove") : this.page.mouse.move(...at));
    }
  }
  async up(): Promise<void> {
    await (this.touch ? this.fingers([], "touchEnd") : this.page.mouse.up());
    await this.rest();
  }
  /** Whatever the chosen tool does with that. With Select, it takes what is there. */
  async pull(from: Point, to: Point, steps?: number): Promise<void> {
    await this.down(from);
    await this.move(from, to, steps);
    await this.up();
  }
  /** Chooses this tool first. A page asks for its name, and here it keeps the one that it has. */
  async draw(tool: Tool, from: Point, to: Point, steps?: number): Promise<void> {
    await this.choose(tool);
    await this.pull(from, to, steps);
    if (tool === "Page" && (await this.isTyping())) {
      await this.page.keyboard.press("Enter");
      await this.rest();
    }
  }
  async press(at: Point): Promise<void> {
    await this.down(at);
    await this.up();
  }
  private wait(milliseconds: number): Promise<void> {
    if (this.pass) {
      return this.pass(milliseconds);
    }
    return this.frame.evaluate(
      (ms) =>
        new Promise<void>((then) => {
          setTimeout(() => requestAnimationFrame(() => then()), ms);
        }),
      milliseconds,
    );
  }
  /** Waits until a part over the board has stood still across the wheel-rest window, then presses it. */
  async pressOn(part: Locator): Promise<void> {
    await expect(part).toBeVisible();
    let box = await part.boundingBox();
    const end = Date.now() + 5000;
    for (;;) {
      await this.wait(STILL);
      const next = await part.boundingBox();
      if (sameBox(box, next)) {
        const middle: Point = [next.x + next.width / 2, next.y + next.height / 2];
        await (this.isFinger ? this.tap(part) : this.press(middle));
        return;
      }
      if (Date.now() >= end) {
        throw new Error("The part never stood still.");
      }
      box = next;
    }
  }
  private isTyping(): Promise<boolean> {
    return this.frame.evaluate(() => {
      const inside = document.activeElement?.shadowRoot?.activeElement;
      return inside?.matches("textarea, input") === true;
    });
  }
  /** Types a name or a sentence. Where nothing is open for that yet, it's about what is selected. */
  async type(words: string): Promise<void> {
    if (!(await this.isTyping())) {
      await this.page.keyboard.press("Enter");
    }
    await this.page.keyboard.type(words);
    await this.page.keyboard.press("Enter");
    await this.rest();
  }

  // --- several fingers, and the bars

  async fingers(
    points: readonly Point[],
    type: "touchStart" | "touchMove" | "touchEnd",
  ): Promise<void> {
    const touchPoints = points.map(([x, y], id) => ({ x, y, id }));
    await this.touch?.send("Input.dispatchTouchEvent", { type, touchPoints });
  }
  bar(name: Bar): Locator {
    return this.frame.getByRole("toolbar", { name });
  }
  /** Any button but those of the tools. A tool is called the same as what it makes. */
  button(name: string | RegExp): Locator {
    return this.frame.locator(".board > :not(.tools)").getByRole("button", { name, exact: true });
  }
  /** The tool that is chosen right now. */
  async expectTool(name: string): Promise<void> {
    const chosen = this.bar("Tools").locator("[aria-pressed=true]");
    await expect(chosen).toHaveAccessibleName(name);
  }
  /** What stands in this bar, by its names. */
  async names(name: Bar): Promise<readonly (string | null)[]> {
    const all = await this.bar(name).getByRole("button").all();
    return Promise.all(all.map((button) => button.getAttribute("aria-label")));
  }
  /** What a button of a bar has opened. */
  get panel(): Locator {
    return this.part("choose:not([hidden])");
  }
  /** Something that one sees over the board. */
  part(name: string): Locator {
    return this.frame.locator(`.${name}`);
  }
}
