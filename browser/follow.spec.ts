// Following somebody at the same board: the view goes along with what they do, until one moves it oneself. Ada and Ben
// have a window each, and Ada's agent has none.
import { expect, type Page, test } from "playwright/test";
import { Board } from "./board";

test.use({
  ...{ contextOptions: { reducedMotion: "reduce" }, viewport: { width: 1600, height: 760 } },
});

type Point = readonly [x: number, y: number];
/** What the page gives to the console. */
interface Bench {
  readonly agent: {
    readonly page: string;
    readonly at: number;
    readonly hand: (hand: object) => void;
    readonly send: (sent: object) => Promise<unknown>;
  };
  readonly seats: readonly {
    readonly hand: (hand: object) => void;
    readonly handEars: ReadonlySet<(hand: object) => void>;
  }[];
}
const AGENT = "Ada's agent";
const pagesOf = (count: number): readonly string[] =>
  Array.from({ length: count }, (_, k) => `Page ${k + 1}`);
/** So many pages of a phone, beside each other and far apart. */
const textOf = (count: number): string =>
  pagesOf(count)
    .map((name) => `${name}: screen, 390 x 844\n  Card: 200 high\n`)
    .join("\n");

const hand = (page: Page, does: object): Promise<void> =>
  page.evaluate((now) => (window as unknown as Bench).agent.hand(now), does);
let strokes = 0;
/** The agent adds pages, or puts pages and sentences somewhere, in one stroke. */
const draw = (
  page: Page,
  names: readonly string[],
  places: Readonly<Record<string, Point>> = {},
  notes: readonly object[] = [],
): Promise<unknown> =>
  page.evaluate(
    ([id, changes, beside]) => {
      const { agent } = window as unknown as Bench;
      return agent.send({ id, page: agent.page, at: agent.at, changes, beside });
    },
    [
      `stroke ${++strokes}`,
      names.map((name) => ({
        ...{ do: "add", box: { name, kind: "screen", wide: 390, high: 844 } },
      })),
      { places, notes },
    ] as const,
  );

/** Whether all of these pages have come to Ben, and are in his window: below the head of the app, above the bar. */
async function isInSight(ben: Board, names: readonly string[]): Promise<boolean> {
  // All of them in the same few pictures. One after the other, twelve pages take as long as somebody waits for them.
  const all = names.map(async (name) => {
    if (!(await ben.isShown(name))) {
      return false;
    }
    const { x, y, wide, high } = await ben.where(name);
    return x > 801 && y > 44 && x + wide < 1600 && y + high < 700;
  });
  return (await Promise.all(all)).every(Boolean);
}
/** His view, by where a page is. */
const viewOf = async (ben: Board, name = "Page 1"): Promise<string> => {
  const { x, y, wide } = await ben.where(name);
  return [x, y, wide].map(Math.round).join(" ");
};
/** How wide his first page is, in so many pictures one after another, and where it stands. */
const viewsOf = async (page: Page, count: number): Promise<readonly string[]> => {
  const his = page.frames().find((one) => one.url().endsWith("ben"));
  const seen = await his?.evaluate(
    (most) =>
      new Promise<readonly string[]>((then) => {
        const { board } = globalThis as unknown as {
          readonly board: { where: (at: string) => { x: number; y: number; wide: number } };
        };
        const all: string[] = [];
        const look = (): void => {
          const { x, y, wide } = board.where("Page 1");
          all.push([wide, x, y].map(Math.round).join(" "));
          if (all.length < most) {
            requestAnimationFrame(look);
          } else {
            then(all);
          }
        };
        look();
      }),
    count,
  );
  return seen ?? [];
};
const isFollowed = (board: Board, name: string): Promise<void> =>
  expect(board.button(`You follow ${name}`)).toHaveAttribute("aria-pressed", "true");
const isFree = (board: Board, name: string): Promise<void> =>
  expect(board.button(`Follow ${name}`)).toHaveAttribute("aria-pressed", "false");

test("whoever follows an agent sees each page that it draws, and then the row", async ({
  page,
}) => {
  const [, ben] = await Board.together(page);
  await hand(page, { does: "thinks" });
  await ben.button(`Follow ${AGENT}`).click();
  await isFollowed(ben, AGENT);
  // From the first page on an empty board.
  await draw(page, ["First"]);
  await expect.poll(() => isInSight(ben, ["First"])).toBe(true);
  await isFollowed(ben, AGENT);
  await draw(page, ["Far"], { Far: [9000, 4000] });
  await expect.poll(() => isInSight(ben, ["Far"])).toBe(true);
  // It isn't as small as from where one sees both.
  expect((await ben.where("Far")).wide).toBeGreaterThan(200);
  const row = ["One", "Two", "Three", "Four"];
  for (const name of row) {
    await draw(page, [name]);
  }
  const places = row.map((name, k) => [name, [k * 480, 6000]] as const);
  // With a sentence beside it, and one sees that, too.
  const says = { id: "1", says: "1 Coming in", at: [-400, 6000] };
  await draw(page, [], Object.fromEntries(places), [says]);
  await expect.poll(() => isInSight(ben, row)).toBe(true);
  const { x: left, wide } = await ben.where("One");
  expect(left - (400 * wide) / 390).toBeGreaterThan(801);
  // For a while it's gone, as when it thinks for long. Whoever follows it still does.
  await hand(page, {});
  await expect(ben.button(`You follow ${AGENT}, who isn't here right now`)).toBeVisible();
  await hand(page, { does: "thinks" });
  await draw(page, ["Next"], { Next: [-5000, 0] });
  await expect.poll(() => isInSight(ben, ["Next"])).toBe(true);
  await isFollowed(ben, AGENT);
  // Two fingers rest on his trackpad, and then they push the board. After that, nothing pulls his view back.
  await page.mouse.move(1200, 400);
  await page.mouse.wheel(0, 0);
  await ben.rest();
  await isFollowed(ben, AGENT);
  await page.mouse.wheel(0, 150);
  await isFree(ben, AGENT);
  const before = await viewOf(ben, "Next");
  await draw(page, ["Last"], { Last: [20_000, 0] });
  await page.waitForTimeout(600);
  expect(await viewOf(ben, "Next")).toBe(before);
  expect(ben.errors).toEqual([]);
});

test("the view goes along with somebody's mouse, but not with every move of it", async ({
  page,
}) => {
  const [ada, ben] = await Board.together(page, textOf(12));
  const pointTo = async (name: string, across = 0.5, steps = 1): Promise<void> => {
    const [x, y] = await ada.spot(name, across);
    await page.mouse.move(x, y, { steps });
  };
  await pointTo("Page 3");
  await expect(ben.part("pointer")).toBeVisible();
  await ben.button("Follow Ada").click();
  await expect.poll(() => isInSight(ben, ["Page 3"])).toBe(true);
  expect((await ben.where("Page 3")).wide).toBeGreaterThan(200);
  await pointTo("Page 9");
  await expect.poll(() => isInSight(ben, ["Page 9"])).toBe(true);
  // On the same page, nothing moves.
  const there = await viewOf(ben);
  await pointTo("Page 9", 0.1, 5);
  await page.waitForTimeout(500);
  expect(await viewOf(ben)).toBe(there);
  // In 0.2 seconds she looks at three other pages, and then at this one again. His window says where its view is,
  // picture by picture.
  const views = viewsOf(page, 60);
  await page.evaluate(
    async (names) => {
      const [her] = (window as unknown as Bench).seats;
      for (const box of names) {
        her?.hand({ box, does: "looks" });
        await new Promise((then) => {
          setTimeout(then, 50);
        });
      }
    },
    ["Page 10", "Page 11", "Page 12", "Page 9"],
  );
  expect(new Set(await views).size).toBe(1);
  expect(await viewOf(ben)).toBe(there);
});

test("it ends with one's own move, whatever that is", async ({ page }) => {
  const [ada, ben] = await Board.together(page, textOf(12));
  const follow = async (): Promise<void> => {
    await ben.button("Follow Ada").click();
    await isFollowed(ben, "Ada");
  };
  await page.mouse.move(...(await ada.spot("Page 1")));
  await expect(ben.part("pointer")).toBeVisible();
  // Another press on the sign.
  await follow();
  await ben.button("You follow Ada").click();
  await isFree(ben, "Ada");
  // Escape, and that ends nothing else.
  await follow();
  await page.keyboard.press("Escape");
  await isFree(ben, "Ada");
  // He selects something, or draws.
  await follow();
  await ben.press(await ben.spot("Page 1.Card"));
  await isFree(ben, "Ada");
  await expect(ben.button("Delete")).toBeVisible();
  await follow();
  // Whatever was selected isn't any more, or nobody would know what a key is for.
  await expect(ben.button("Delete")).toBeHidden();
  await ben.pull(await ben.spot("Page 1", 0.1, 0.5), await ben.spot("Page 1", 0.9, 0.7));
  await isFree(ben, "Ada");
  // The bar takes him somewhere else.
  await page.keyboard.press("Escape");
  await follow();
  await ben.button("Whole board").click();
  await isFree(ben, "Ada");
  await expect.poll(() => isInSight(ben, pagesOf(12))).toBe(true);
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

test("two who follow each other come to rest", async ({ page }) => {
  const [ada, ben] = await Board.together(page, textOf(12));
  await page.mouse.move(...(await ada.spot("Page 1")));
  await expect(ben.part("pointer")).toBeVisible();
  await ben.button("Follow Ada").click();
  await ada.button("Follow Ben").click();
  // On the way back from her sign, her mouse stays above page 12.
  await page.mouse.move(...(await ada.spot("Page 12")));
  await expect.poll(() => isInSight(ben, ["Page 12"])).toBe(true);
  await page.waitForTimeout(800);
  const both = async (): Promise<readonly string[]> => [await viewOf(ada), await viewOf(ben)];
  const before = await both();
  await page.waitForTimeout(1500);
  expect(await both()).toEqual(before);
  await isFollowed(ada, "Ben");
  await isFollowed(ben, "Ada");
});

test("nobody is there twice, and with many there is a number", async ({ page }) => {
  const [, ben] = await Board.together(page, textOf(6));
  const signs = ben.part("people").getByRole("button");
  await expect(signs).toHaveCount(1);
  const comes = (names: readonly string[], window = "window"): Promise<void> =>
    page.evaluate(
      ([all, from]) => {
        for (const name of all) {
          for (const heard of (window as unknown as Bench).seats[1]?.handEars ?? []) {
            heard({
              by: { id: name.toLowerCase(), name },
              page: `${from} of ${name}`,
              box: "Page 6",
            });
          }
        }
      },
      [names, window] as const,
    );
  // Ada has another window open.
  await comes(["Ada"], "phone");
  await expect(signs).toHaveCount(1);
  await comes(["Cleo", "Dan", "Eve", "Finn"]);
  await expect(signs).toHaveCount(5);
  await comes(["Gus", "Hana"]);
  await expect(signs).toHaveCount(5);
  await expect(ben.part("more")).toHaveText("+2");
  // The one who came first stands at the edge, and stays there.
  await expect(signs.last()).toHaveAccessibleName("Follow Ada");
  await expect(signs.first()).toHaveText("F");
});

test("a thumb follows somebody, and one finger ends it", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  const [ada, ben] = await Board.together(page, textOf(12), true);
  await page.mouse.move(...(await ben.spot("Page 12")));
  await expect(ada.part("pointer")).toBeVisible();
  const { x = 0, y = 0, width = 0 } = (await ada.button("Follow Ben").boundingBox()) ?? {};
  await ada.press([x + width / 2, y + width / 2]);
  await isFollowed(ada, "Ben");
  await expect.poll(async () => (await ada.where("Page 12")).wide).toBeGreaterThan(200);
  // Beside the pages, a finger pushes the board.
  const { x: left } = await ada.where("Page 12");
  await ada.pull([left - 20, 400], [left - 60, 300]);
  await isFree(ada, "Ben");
  const before = await viewOf(ada, "Page 12");
  await page.mouse.move(...(await ben.spot("Page 2")));
  await page.waitForTimeout(600);
  expect(await viewOf(ada, "Page 12")).toBe(before);
});

test.describe("with movement", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("the view flies there, and then nothing runs any more", async ({ page }) => {
    const [ada, ben] = await Board.together(page, textOf(12));
    await page.mouse.move(...(await ada.spot("Page 1")));
    await expect(ben.part("pointer")).toBeVisible();
    await ben.button("Follow Ada").click();
    await expect.poll(() => isInSight(ben, ["Page 1"])).toBe(true);
    await page.waitForTimeout(700);
    const views = viewsOf(page, 120);
    await page.mouse.move(...(await ada.spot("Page 12")));
    const wides = (await views).map((view) => Number.parseInt(view, 10));
    await expect.poll(() => isInSight(ben, ["Page 12"])).toBe(true);
    // On its way it goes a bit away from the board, and near the end it's as near as before.
    expect(new Set(wides).size).toBeGreaterThan(5);
    expect(Math.min(...wides)).toBeLessThan((wides[0] ?? 0) * 0.9);
    await page.waitForTimeout(900);
    const his = page.frames().find((one) => one.url().endsWith("ben"));
    const pictures = await his?.evaluate(
      () =>
        new Promise<number>((then) => {
          let count = 0;
          const before = window.requestAnimationFrame;
          window.requestAnimationFrame = (next) => {
            count += 1;
            return before.call(window, next);
          };
          setTimeout(() => {
            window.requestAnimationFrame = before;
            then(count);
          }, 500);
        }),
    );
    expect(pictures).toBe(0);
  });
});
