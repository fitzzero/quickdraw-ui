// One watches an agent draw: its new boxes open one after another, and its star goes along. Time only passes here when
// a test says so. So it's all the same how quick a machine is.
import { expect, type Frame, type Locator, type Page, test } from "playwright/test";
import { Board } from "./board";

test.use({ viewport: { width: 1600, height: 760 } });

interface Seat {
  readonly page: string;
  readonly at: number;
  readonly hand: (hand: object) => void;
  readonly send: (sent: object) => Promise<unknown>;
}
/** What the page gives to the console. */
interface Bench {
  readonly agent: Seat;
  readonly seats: readonly Seat[];
}
interface Lab {
  readonly board: { readonly where: (at: string) => { readonly wide: number } | undefined };
}
type Places = Readonly<Record<string, readonly [x: number, y: number]>>;
type Text = readonly [name: string, ...inside: (Text | string)[]];
/** A page with a head, a list, and a foot. */
const TRIPS: Text = [
  "Trips",
  ["Head", "Title", "New"],
  ["List", ["First", "Photo", "Name"], ["Second", "Photo", "Name"]],
  ["Foot", "Pack", "Done"],
];
const boxOf = ([name, ...inside]: Text, isPage = true): object => ({
  name,
  ...(isPage ? { kind: "screen", wide: 390, high: 844 } : name === "List" && { rest: true }),
  inside: inside.map((one) =>
    typeof one === "string"
      ? { name: one, kind: one === "Photo" ? "picture" : "button", words: one }
      : boxOf(one, false),
  ),
});
const pathsOf = ([name, ...inside]: Text, around = ""): readonly string[] => [
  `${around}${name}`,
  ...inside.flatMap((one) =>
    typeof one === "string" ? [`${around}${name}.${one}`] : pathsOf(one, `${around}${name}.`),
  ),
];
const ALL = pathsOf(TRIPS);

/** Whatever Ben sees, and the time that passes for both windows. */
class Watched {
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
  static async open(page: Page, text = ""): Promise<Watched> {
    await page.clock.install({ time: new Date("2026-01-01T10:00:00") });
    const both = await Board.together(page, text);
    await page.clock.pauseAt(new Date("2026-01-01T11:00:00"));
    const watched = new Watched(page, both);
    await watched.pass(1000);
    await page.evaluate(() => (window as unknown as Bench).agent.hand({ does: "thinks" }));
    await watched.pass(100);
    return watched;
  }
  pass(milliseconds: number): Promise<void> {
    return this.page.clock.runFor(milliseconds);
  }
  /** The agent draws, or somebody with a window. Ben has seen one picture of that. */
  async draw(changes: readonly object[], places: Places = {}, by = "agent"): Promise<void> {
    const sent = { id: `stroke ${++this.strokes}`, changes, beside: { places } };
    await this.page.evaluate(
      ([stroke, who]) => {
        const { agent, seats } = window as unknown as Bench;
        const seat = (who === "agent" ? agent : seats[0]) as Seat;
        // Her window hasn't drawn this itself. It comes from another one of hers.
        const from = who === "agent" ? seat.page : `another ${seat.page}`;
        void seat.send({ ...stroke, page: from, at: seat.at });
      },
      [sent, by] as const,
    );
    // So long a stroke is on its way, there and back, and then comes the picture.
    await this.pass(60);
    await this.pass(20);
  }
  /** Which of these Ben sees by now. */
  seen(paths: readonly string[] = ALL): Promise<readonly string[]> {
    return this.frame.evaluate(
      (all) => all.filter((path) => (window as unknown as Lab).board.where(path) !== undefined),
      paths,
    );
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
  /** The star of the agent, with its name. */
  get star(): Locator {
    return this.ben.part("pointer").filter({ hasText: "Ada's agent", visible: true });
  }
}
const add = (box: object, into = ""): object => ({ do: "add", into, box });

test("an agent's page opens box by box, and then nothing runs any more", async ({ page }) => {
  const watched = await Watched.open(page);
  await watched.draw([add(boxOf(TRIPS))]);
  await expect(watched.star).toHaveCount(1);
  const seen: (readonly string[])[] = [];
  for (let k = 0; k < 18; k++) {
    seen.push(await watched.seen());
    await watched.pass(100);
  }
  expect(seen[0]).toEqual(["Trips"]);
  // Whatever is there stays, and more comes until all of it is there: first what holds others, and then the rest.
  const holders = ALL.filter((path) => ALL.some((one) => one.startsWith(`${path}.`)));
  for (const [k, now] of seen.entries()) {
    expect(now).toEqual(expect.arrayContaining([...(seen[k - 1] ?? [])]));
    const isFramed = holders.every((path) => now.includes(path));
    expect(isFramed || now.every((path) => holders.includes(path)), now.join(" ")).toBe(true);
  }
  expect(new Set(seen.map((now) => now.length)).size).toBeGreaterThan(6);
  expect(seen.at(-1)).toEqual(ALL);
  await expect(watched.star).toHaveCount(0);
  expect(await watched.pictures(1000)).toBe(0);
  expect(watched.ben.errors).toEqual([]);
});

test("whoever presses anywhere, or Escape, has all of it there in the next picture", async ({
  page,
}) => {
  const watched = await Watched.open(page);
  const { ben } = watched;
  const draws = async (name: string): Promise<readonly string[]> => {
    await watched.draw([add({ ...boxOf(TRIPS), name })]);
    await watched.pass(250);
    const paths = ALL.map((path) => path.replace("Trips", name));
    expect((await watched.seen(paths)).length).toBeLessThan(paths.length / 2);
    return paths;
  };
  const isThere = async (paths: readonly string[]): Promise<void> => {
    await watched.pass(20);
    expect(await watched.seen(paths)).toEqual(paths);
    await expect(watched.star).toHaveCount(0);
  };
  const first = await draws("Trips");
  const { x = 0, y = 0, width = 0, height = 0 } = (await ben.part("board").boundingBox()) ?? {};
  // The press does what it always does: here it selects the button that wasn't there yet.
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await isThere(first);
  await page.mouse.up();
  await watched.pass(100);
  await expect(ben.button("Delete")).toBeVisible();
  // And Escape still ends that he follows somebody.
  const [sign, followed] = ["Follow Ada's agent", "You follow Ada's agent"];
  await ben.button(sign).click();
  await expect(ben.button(followed)).toBeVisible();
  const second = await draws("More");
  await page.keyboard.press("Escape");
  await isThere(second);
  await expect(ben.button(sign)).toBeVisible();
  expect(ben.errors).toEqual([]);
});

test("a page is all there once somebody changes it, and what people draw is there at once", async ({
  page,
}) => {
  const watched = await Watched.open(page);
  await watched.draw([add(boxOf(TRIPS))]);
  await watched.pass(200);
  expect(await watched.seen()).not.toContain("Trips.Foot.Done");
  await watched.draw([add({ name: "Hers", kind: "button" }, "Trips.Head")], {}, "Ada");
  expect(await watched.seen([...ALL, "Trips.Head.Hers"])).toHaveLength(ALL.length + 1);
  await watched.pass(500);
  await expect(watched.star).toHaveCount(0);
  await watched.draw([add({ ...boxOf(TRIPS), name: "Hers" })], {}, "Ada");
  expect(await watched.seen(["Hers", "Hers.Foot.Done"])).toHaveLength(2);
  // Of what the agent does with it now, only the new box opens. It moves, renames and takes away as ever.
  await watched.draw([
    { do: "move", box: "Hers.Head.New", into: "Hers.Foot" },
    { do: "rename", box: "Hers.List.First", name: "One" },
    { do: "remove", box: "Hers.List.Second" },
    add({ name: "Note", kind: "text", words: "Two days" }, "Hers.List"),
    add({ name: "Close", kind: "button" }, "Hers.Foot"),
  ]);
  const [moved, fresh] = [
    ["Hers.Foot.New", "Hers.List.One.Name", "Hers.Foot.Done"],
    ["Hers.List.Note", "Hers.Foot.Close"],
  ];
  expect(await watched.seen([...moved, ...fresh])).toEqual([...moved, fresh[0]]);
  await watched.pass(600);
  expect(await watched.seen([...moved, ...fresh])).toEqual([...moved, ...fresh]);
});

test("whoever follows the agent sees its page open, once the view is there", async ({ page }) => {
  const watched = await Watched.open(page, "Home: screen, 390 x 844");
  await watched.ben.button("Follow Ada's agent").click();
  await watched.pass(100);
  await watched.draw([add(boxOf(TRIPS))], { Home: [0, 0], Trips: [4000, 3000] });
  // It's on its way there, and the star waits where the page is going to be.
  await watched.pass(500);
  expect(await watched.seen()).toEqual([]);
  await expect(watched.star).toHaveCount(1);
  await watched.pass(900);
  const some = await watched.seen();
  expect(some).toContain("Trips.Head");
  expect(some).not.toContain("Trips.Foot.Done");
  await watched.pass(1500);
  expect(await watched.seen()).toEqual(ALL);
  await expect(watched.star).toHaveCount(0);
  expect(await watched.pictures(1000)).toBe(0);
});

test("a page out of sight is simply there, and from afar all of it comes at once", async ({
  page,
}) => {
  const watched = await Watched.open(page, "Home: screen, 390 x 844");
  await watched.draw([add({ ...boxOf(TRIPS), name: "Away" })], { Home: [0, 0], Away: [9000, 0] });
  const away = ALL.map((path) => path.replace("Trips", "Away"));
  expect(await watched.seen(away)).toEqual(away);
  await expect(watched.star).toHaveCount(0);
  await watched.ben.button("Whole board").click();
  await watched.pass(1500);
  await watched.draw([add(boxOf(TRIPS))], { Trips: [4000, 0] });
  expect(await watched.seen()).toEqual(ALL);
  await expect(watched.star).toHaveCount(1);
  await watched.pass(700);
  await expect(watched.star).toHaveCount(0);
});

test("the rest comes quickly once the agent has drawn something else", async ({ page }) => {
  const watched = await Watched.open(page);
  // The first page is in the middle of the window, and the others stand beside it. So one sees all of them.
  const names = ["One", "Two", "Three", "Four"];
  const lefts = [0, 150, 300, -150];
  const lasts = names.map((name) => `${name}.Foot.Done`);
  const draws = async (from: number, to: number): Promise<void> => {
    for (const [k, name] of names.slice(from, to).entries()) {
      const box = { ...boxOf(TRIPS), name, wide: 120, high: 560 };
      await watched.draw([add(box)], { [name]: [lefts[from + k] ?? 0, 0] });
    }
  };
  await draws(0, 2);
  // The first page waits for nobody, and the second one for the first.
  expect(await watched.seen(names)).toEqual(["One"]);
  await watched.pass(350);
  expect(await watched.seen(lasts)).toEqual(["One.Foot.Done"]);
  // Both of these are one more film, one page after the other.
  await draws(2, 4);
  await watched.pass(1500);
  expect(await watched.seen(lasts)).toEqual(lasts.slice(0, 3));
  await watched.pass(2500);
  expect(await watched.seen(lasts)).toEqual(lasts);
  await expect(watched.star).toHaveCount(0);
});

test.describe("with less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("all of it is there at once", async ({ page }) => {
    const watched = await Watched.open(page);
    await watched.draw([add(boxOf(TRIPS))]);
    expect(await watched.seen()).toEqual(ALL);
    await expect(watched.star).toHaveCount(0);
  });
});
