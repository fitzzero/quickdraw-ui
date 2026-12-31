// Following somebody at the same board: the view goes along with what they do, until one moves it oneself. Ada and Ben
// have a window each, and Ada's agent has none. Time only passes here when a test says so.
import { expect, test } from "playwright/test";
import { Board } from "./board";
import { PAGE, press, type Side, sideOf, spotOf } from "./die";
import { Watched } from "./watched";

test.use({
  ...{ contextOptions: { reducedMotion: "reduce" }, viewport: { width: 1600, height: 760 } },
});

const AGENT = "Ada's agent";
const pagesOf = (count: number): readonly string[] =>
  Array.from({ length: count }, (_, k) => `Page ${k + 1}`);
/** So many pages of a phone, beside each other and far apart. */
const textOf = (count: number): string =>
  pagesOf(count)
    .map((name) => `${name}: screen, 390 x 844\n  Card: 200 high\n`)
    .join("\n");
const pages = (...names: readonly string[]): readonly object[] =>
  names.map((name) => ({ do: "add", box: { name, kind: "screen", wide: 390, high: 844 } }));

/** Whether all of these pages are in Ben's window: below the head of the app, above the bar. */
async function isInSight(watched: Watched, names: readonly string[]): Promise<boolean> {
  const rects = await Promise.all(names.map((name) => watched.where(name)));
  return rects.every(
    (rect) =>
      rect && rect.x > 1 && rect.y > 44 && rect.x + rect.wide < 800 && rect.y + rect.high < 700,
  );
}
/** His view, by where a page is. */
async function viewOf(watched: Watched, name = "Page 1"): Promise<string> {
  const { x, y, wide } = (await watched.where(name)) ?? {};
  return [x, y, wide].map((one = 0) => Math.round(one)).join(" ");
}
/** Whether he looks from the front. Only there, a page has the shape that somebody has drawn. */
async function isFront(watched: Watched, name = "Page 1"): Promise<boolean> {
  const { wide = 0, high = 0 } = (await watched.where(name)) ?? {};
  return Math.abs(high / wide - 844 / 390) < 0.01;
}
const isFollowed = (board: Board, name: string): Promise<void> =>
  expect(board.button(`You follow ${name}`)).toHaveAttribute("aria-pressed", "true");
const isAside = async (board: Board, side: Side): Promise<void> =>
  expect(await sideOf(board)).toBe(side);
const isFree = (board: Board, name: string): Promise<void> =>
  expect(board.button(`Follow ${name}`)).toHaveAttribute("aria-pressed", "false");
/** So long nobody waits for a view that goes somewhere. */
const SOON = 1200;

test("whoever follows an agent sees each page that it draws, and then the row", async ({
  page,
}) => {
  const watched = await Watched.open(page);
  const { ben } = watched;
  await ben.button(`Follow ${AGENT}`).click();
  await isFollowed(ben, AGENT);
  // From the first page on an empty board.
  await watched.draw(pages("First"));
  await watched.pass(SOON);
  expect(await isInSight(watched, ["First"])).toBe(true);
  await isFollowed(ben, AGENT);
  await watched.draw(pages("Far"), { places: { Far: [9000, 4000] } });
  await watched.pass(SOON);
  expect(await isInSight(watched, ["Far"])).toBe(true);
  // It isn't as small as from where one sees both.
  expect((await watched.where("Far"))?.wide).toBeGreaterThan(200);
  const row = ["One", "Two", "Three", "Four"];
  for (const name of row) {
    await watched.draw(pages(name));
  }
  const places = row.map((name, k) => [name, [k * 480, 6000]] as const);
  // With a sentence beside it, and one sees that, too.
  const says = { id: "1", says: "1 Coming in", at: [-400, 6000] };
  await watched.draw([], { places: Object.fromEntries(places), notes: [says] });
  await watched.pass(SOON);
  expect(await isInSight(watched, row)).toBe(true);
  const { x: left = 0, wide = 0 } = (await watched.where("One")) ?? {};
  expect(left - (400 * wide) / 390).toBeGreaterThan(1);
  // For a while it's gone, as when it thinks for long. Whoever follows it still does.
  await watched.hand({});
  await expect(ben.button(`You follow ${AGENT}, who isn't here right now`)).toBeVisible();
  await watched.hand({ does: "thinks" });
  await watched.draw(pages("Next"), { places: { Next: [-5000, 0] } });
  await watched.pass(SOON);
  expect(await isInSight(watched, ["Next"])).toBe(true);
  await isFollowed(ben, AGENT);
  // Two fingers rest on his trackpad, and then they push the board. After that, nothing pulls his view back.
  await page.mouse.move(1200, 400);
  await page.mouse.wheel(0, 0);
  await ben.rest();
  await isFollowed(ben, AGENT);
  await page.mouse.wheel(0, 150);
  await ben.rest();
  await isFree(ben, AGENT);
  await watched.pass(SOON);
  const before = await viewOf(watched, "Next");
  await watched.draw(pages("Last"), { places: { Last: [20_000, 0] } });
  await watched.pass(SOON);
  expect(await viewOf(watched, "Next")).toBe(before);
  expect(ben.errors).toEqual([]);
});

test("the view goes along with somebody's mouse, but not with every move of it", async ({
  page,
}) => {
  const watched = await Watched.open(page, textOf(12));
  const { ada, ben } = watched;
  const pointTo = async (name: string, across = 0.5, steps = 1): Promise<void> => {
    const [x, y] = await ada.spot(name, across);
    await page.mouse.move(x, y, { steps });
    await watched.pass(SOON);
  };
  await pointTo("Page 3");
  await ben.button("Follow Ada").click();
  await watched.pass(SOON);
  expect(await isInSight(watched, ["Page 3"])).toBe(true);
  expect((await watched.where("Page 3"))?.wide).toBeGreaterThan(200);
  await pointTo("Page 9");
  expect(await isInSight(watched, ["Page 9"])).toBe(true);
  // On the same page, nothing moves.
  const there = await viewOf(watched);
  await pointTo("Page 9", 0.1, 5);
  expect(await viewOf(watched)).toBe(there);
  // In 0.2 seconds she looks at three other pages, and then at this one again.
  for (const box of ["Page 10", "Page 11", "Page 12", "Page 9"]) {
    await watched.hand({ box, does: "looks" }, "Ada");
    for (let time = 0; time < 50; time += 10) {
      await watched.pass(10);
      expect(await viewOf(watched), `with ${box}`).toBe(there);
    }
  }
  await watched.pass(SOON);
  expect(await viewOf(watched)).toBe(there);
  // She stays at another one, and his view goes there.
  await watched.hand({ box: "Page 12", does: "looks" }, "Ada");
  await watched.pass(SOON);
  expect(await isInSight(watched, ["Page 12"])).toBe(true);
});

test("following an agent brings a button in the lower right of the last page clear of the die", async ({
  page,
}) => {
  const three = [1, 2, 3]
    .map((k) => `Page ${k}: screen, 390 x 844\n  Save: button "Save", bottom right, 100 wide\n`)
    .join("\n");
  await page.setViewportSize({ width: 1280 * 2, height: 800 });
  const watched = await Watched.open(page, three);
  const { ben } = watched;
  for (const half of [1280, 1000]) {
    await page.setViewportSize({ width: half * 2, height: 800 });
    await ben.button("Whole board").click();
    await watched.pass(SOON);
    await watched.hand({ box: "Page 3.Save", does: "looks" });
    await ben.button(`Follow ${AGENT}`).click();
    await watched.pass(SOON * 2);
    const button = (await watched.where("Page 3.Save")) as {
      x: number;
      y: number;
      wide: number;
      high: number;
    };
    const rectInFrame = (locator: ReturnType<typeof ben.part>) =>
      locator.evaluate((el) => {
        const { x, y, width: wide, height: high } = el.getBoundingClientRect();
        return { x, y, wide, high };
      });
    const die = await rectInFrame(ben.part("die"));
    const tag = await rectInFrame(ben.part("others .tag").filter({ hasText: AGENT }));
    const hitsDie = (box: { x: number; y: number; wide: number; high: number }): boolean =>
      box.x < die.x + die.wide &&
      box.x + box.wide > die.x &&
      box.y < die.y + die.high &&
      box.y + box.high > die.y;
    expect(hitsDie(button), `button at ${half}`).toBe(false);
    expect(hitsDie(tag), `tag at ${half}`).toBe(false);
    await ben.button(`You follow ${AGENT}`).click();
  }
  expect(ben.errors).toEqual([]);
});

test("it ends with one's own move, whatever that is", async ({ page }) => {
  const watched = await Watched.open(page, textOf(12));
  const { ada, ben } = watched;
  const follow = async (): Promise<void> => {
    await ben.button("Follow Ada").click();
    await watched.pass(SOON);
    await isFollowed(ben, "Ada");
  };
  await page.mouse.move(...(await ada.spot("Page 1")));
  await watched.pass(100);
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
  await ben.draw("Box", await ben.spot("Page 1", 0.1, 0.5), await ben.spot("Page 1", 0.9, 0.7));
  await isFree(ben, "Ada");
  // He turns the board, with a key or with the die.
  await page.keyboard.press("Escape");
  const pullDie = async (): Promise<void> => {
    // It stands somewhere else while something is selected.
    const { x = 0, y = 0, width = 0 } = (await ben.part("die canvas").boundingBox()) ?? {};
    const middle = [x + width / 2, y + width / 2] as const;
    await ben.pull(middle, [middle[0] - 40, middle[1] - 30]);
  };
  for (const turn of [() => page.keyboard.press("4"), pullDie]) {
    // She looks from the front, and says nothing about that. So wherever he has turned before, he gets there, too.
    await follow();
    expect(await isFront(watched)).toBe(true);
    // He is there already, and nothing turns.
    await page.keyboard.press("1");
    await watched.pass(100);
    await isFollowed(ben, "Ada");
    await turn();
    await watched.pass(100);
    await isFree(ben, "Ada");
    expect(await isFront(watched)).toBe(false);
  }
  // The bar takes him somewhere else.
  await follow();
  await ben.button("Whole board").click();
  await watched.pass(SOON);
  await isFree(ben, "Ada");
  expect(await isInSight(watched, pagesOf(12))).toBe(true);
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

/** What she can do at the die, and from where one looks at the board then. */
const TURNS = [
  [3, "right"],
  [4, "table"],
  ["tip", "front"],
  [2, "left"],
] as const;
test("he looks from the side from which she does, and gets there with one picture", async ({
  page,
}) => {
  const watched = await Watched.open(page, `${PAGE}\n${textOf(12)}`);
  const { ada, ben } = watched;
  await press(ada, 2);
  await isAside(ada, "left");
  await isAside(ben, "front");
  await ben.button("Follow Ada").click();
  await watched.pass(SOON);
  await isAside(ben, "left");
  for (const [face, side] of TURNS) {
    await press(ada, face);
    const views = new Set<string>();
    for (let time = 0; time < 300; time += 20) {
      views.add(await viewOf(watched, "Page"));
      await watched.pass(20);
    }
    // One from before, and one from there.
    expect(views.size, side).toBeLessThanOrEqual(2);
    await isAside(ben, side);
    await isFollowed(ben, "Ada");
  }
  // He sees what she looks at from there as well.
  for (const name of ["Page 12", "Page 2"]) {
    await watched.hand({ box: name, does: "looks", turn: [28, 36] }, "Ada");
    await watched.pass(SOON);
    expect(await isInSight(watched, [name]), name).toBe(true);
    await isAside(ben, "left");
  }
  // An older page of hers says nothing about any side.
  await watched.hand({ box: "Page 2", does: "looks" }, "Ada");
  await watched.pass(SOON);
  await isAside(ben, "front");
  expect(await isInSight(watched, ["Page 2"])).toBe(true);
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

test("he goes on seeing exactly what she sees, wherever her mouse is while she turns the board", async ({
  page,
}) => {
  const watched = await Watched.open(page, `${PAGE}\n${textOf(2)}`);
  const { ada, ben } = watched;
  const pointer = ben.part("pointer").filter({ hasText: /^Ada$/ });
  /** Both windows are equally large. So he sees everything where she does. */
  const isAlike = async (when: string): Promise<void> => {
    for (const name of ["Page", "Page 2"]) {
      const [hers, his] = [await ada.where(name), await watched.where(name)];
      const { x = Infinity, y = Infinity, wide = 0 } = his ?? {};
      const off = Math.max(...[hers.x - x, hers.y - y, hers.wide - wide].map(Math.abs));
      expect(off, `${name} ${when}`).toBeLessThan(1);
    }
  };
  await ben.button("Follow Ada").click();
  for (const [face, side] of TURNS) {
    await page.mouse.move(...(await ada.spot("Page 1")));
    await watched.pass(SOON);
    await expect(pointer).toBeVisible();
    // Over the empty board to the die, and there it stays. That's no place on the board.
    await page.mouse.move(...(await spotOf(ada, face)), { steps: 12 });
    await watched.pass(100);
    await expect(pointer).toBeHidden();
    await press(ada, face);
    await watched.pass(SOON);
    await isAside(ben, side);
    await isAlike(`from ${side}`);
    if (side !== "front") {
      // At the upper edge, that's far out on the empty board. He sees her mouse there, and nothing moves for that.
      await page.mouse.move(600, 80);
      await watched.pass(SOON);
      await expect(pointer).toBeVisible();
      await isAlike(`from ${side}, with her mouse far out`);
    }
  }
  await isFollowed(ben, "Ada");
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

test("two who follow each other come to rest", async ({ page }) => {
  const watched = await Watched.open(page, textOf(12));
  const { ada, ben } = watched;
  await page.mouse.move(...(await ada.spot("Page 1")));
  await watched.pass(100);
  await ben.button("Follow Ada").click();
  await ada.button("Follow Ben").click();
  // On the way back from her sign, her mouse stays above page 12.
  await page.mouse.move(...(await ada.spot("Page 12")));
  await watched.pass(SOON * 2);
  expect(await isInSight(watched, ["Page 12"])).toBe(true);
  const both = async (): Promise<string> => {
    const { x, y, wide } = await ada.where("Page 1");
    return `${await viewOf(watched)}, ${[x, y, wide].map(Math.round).join(" ")}`;
  };
  const before = await both();
  await watched.pass(SOON * 2);
  expect(await both()).toEqual(before);
  await isFollowed(ada, "Ben");
  await isFollowed(ben, "Ada");
});

/** What the page gives to the console. */
interface Signs {
  readonly seats: readonly { readonly handEars: ReadonlySet<(hand: object) => void> }[];
}
test("nobody is there twice, and with many there is a number", async ({ page }) => {
  await page.setViewportSize({ width: 2400, height: 760 });
  const [, ben] = await Board.together(page, textOf(6));
  const signs = ben.part("people > button:not(.more)");
  const more = ben.part("more");
  await expect(signs).toHaveCount(1);
  const comes = (names: readonly string[], window = "window"): Promise<void> =>
    page.evaluate(
      ([all, from]) => {
        for (const name of all) {
          for (const heard of (window as unknown as Signs).seats[1]?.handEars ?? []) {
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
  await expect(more).toHaveText("+2");
  // The one who came first stands at the edge, and stays there.
  await expect(signs.last()).toHaveAccessibleName("Follow Ada");
  await expect(signs.first()).toHaveText("F");
  // Below 1,100 pixels, at most two signs stand there, with the followed one among them, and a press lists all.
  await page.setViewportSize({ width: 1600, height: 760 });
  await expect(signs).toHaveCount(2);
  await expect(more).toHaveText("+5");
  await more.click();
  const roster = ben.part("roster");
  await expect(roster).toBeVisible();
  await expect(roster.getByRole("button")).toHaveCount(7);
  await roster.getByRole("button", { name: "Eve" }).click();
  await expect(roster).toBeHidden();
  await isFollowed(ben, "Eve");
  await expect(signs).toHaveCount(2);
  await expect(signs.last()).toHaveAccessibleName("Follow Ada");
  await expect(signs.first()).toHaveAccessibleName("You follow Eve");
  await more.click();
  await expect(roster.getByRole("button", { name: "Eve" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(roster).toBeHidden();
  await isFollowed(ben, "Eve");
});

test("a thumb follows somebody, and one finger ends it", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  const watched = await Watched.open(page, textOf(12), true);
  const { ada, ben } = watched;
  await page.mouse.move(...(await ben.spot("Page 12")));
  await watched.pass(100);
  await ada.tap(ada.button("Follow Ben"));
  await watched.pass(SOON);
  await isFollowed(ada, "Ben");
  const { x: left, wide } = await ada.where("Page 12");
  expect(wide).toBeGreaterThan(200);
  // Beside the pages, a finger pushes the board.
  await ada.pull([left - 20, 400], [left - 60, 300]);
  await isFree(ada, "Ben");
  await watched.pass(SOON);
  const before = await ada.where("Page 12");
  await page.mouse.move(...(await ben.spot("Page 2")));
  await watched.pass(SOON);
  expect(await ada.where("Page 12")).toEqual(before);
});

test.describe("with movement", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("the view flies there, and then nothing runs any more", async ({ page }) => {
    const watched = await Watched.open(page, textOf(12));
    await watched.hand({ box: "Page 1", does: "looks" });
    await watched.ben.button(`Follow ${AGENT}`).click();
    await watched.pass(SOON * 2);
    await watched.hand({ box: "Page 12", does: "looks" });
    const wides: number[] = [];
    for (let time = 0; time < 2500; time += 50) {
      wides.push((await watched.where("Page 12"))?.wide ?? 0);
      await watched.pass(50);
    }
    // On its way it goes a bit away from the board, and near the end it's as near as before.
    expect(new Set(wides).size).toBeGreaterThan(10);
    expect(Math.min(...wides)).toBeLessThan((wides[0] ?? 0) * 0.9);
    expect(wides.at(-1)).toBeGreaterThan(200);
    const { x = 0, wide = 0 } = (await watched.where("Page 12")) ?? {};
    expect(x > 0 && x + wide < 800, `at ${x}`).toBe(true);
    expect(await watched.pictures(1000)).toBe(0);
  });

  test("whoever begins from the side gets to the front on the way there", async ({ page }) => {
    // Two boards with twelve pages each, from the side, and every picture on the way there.
    test.slow();
    const watched = await Watched.open(page, textOf(12));
    const { ben } = watched;
    await ben.button("Whole board").click();
    await watched.pass(SOON * 2);
    // Once with a page that he sees already, and once with one that he only sees from near.
    for (const name of ["Page 6", "Page 12"]) {
      await page.keyboard.press("2");
      await watched.pass(SOON);
      expect(await isFront(watched, name)).toBe(false);
      await watched.hand({ box: name, does: "looks" });
      await ben.button(`Follow ${AGENT}`).click();
      await watched.pass(SOON * 2);
      await isFollowed(ben, AGENT);
      expect(await isFront(watched, name)).toBe(true);
      expect(await isInSight(watched, [name])).toBe(true);
      expect((await watched.where(name))?.wide).toBeGreaterThan(200);
      expect(await watched.pictures(1000)).toBe(0);
      await ben.button(`You follow ${AGENT}`).click();
      await ben.button("Whole board").click();
      await watched.pass(SOON * 2);
    }
    expect(ben.errors).toEqual([]);
  });
});

test.describe("while the board turns", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("his window turns along with hers, and all that he sees stays in it", async ({ page }) => {
    const watched = await Watched.open(page, PAGE);
    const { ada, ben } = watched;
    await ben.button("Follow Ada").click();
    await watched.pass(SOON);
    const before = await viewOf(watched, "Page");
    for (const [turn, side] of [
      [[28, 36], "left"],
      [[-52, 0], "table"],
      [undefined, "front"],
    ] as const) {
      await watched.hand({ box: "Page", does: "looks", ...(turn && { turn }) }, "Ada");
      const views = new Set<string>();
      for (let time = 0; time < 700; time += 20) {
        views.add(await viewOf(watched, "Page"));
        expect(await isInSight(watched, ["Page"]), `${side} after ${time}`).toBe(true);
        await watched.pass(20);
      }
      expect(views.size, side).toBeGreaterThan(5);
      await isAside(ben, side);
      expect(await watched.pictures(1000), side).toBe(0);
    }
    // The way back ends where it began.
    expect(await viewOf(watched, "Page")).toBe(before);
    expect([...ada.errors, ...ben.errors]).toEqual([]);
  });

  test("he sees how she pulls the die, until he turns the board himself", async ({ page }) => {
    const watched = await Watched.open(page, PAGE);
    const { ada, ben } = watched;
    await ben.button("Follow Ada").click();
    await watched.pass(SOON);
    const [x, y] = await spotOf(ada, "tip");
    await ada.down([x, y]);
    await ada.move([x, y], [x + 25, y - 15], 6);
    await watched.pass(SOON);
    // She hasn't let go of it yet.
    await isAside(ben, "left");
    await page.mouse.up();
    await watched.pass(SOON);
    await isAside(ben, "left");
    await isFollowed(ben, "Ada");
    // His own turn ends it, and nothing that she does after that turns his board.
    await press(ben, 4);
    await isFree(ben, "Ada");
    await watched.pass(SOON);
    await isAside(ben, "table");
    await press(ada, 2);
    await watched.pass(SOON);
    await isAside(ben, "table");
    expect([...ada.errors, ...ben.errors]).toEqual([]);
  });
});
