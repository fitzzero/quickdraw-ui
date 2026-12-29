// How one selects several pages, sentences or boxes at once: with Shift, with a frame around them, or with a finger that
// taps one after another.
import { expect, test } from "playwright/test";
import { Board } from "./board";
import { FACES, press } from "./die";
import {
  add,
  DESK,
  isAbout,
  isNothing,
  middleOf,
  nameOf,
  onBoard,
  open,
  PHONE,
  type Point,
  TEXT,
  withShift,
} from "./several";
import { quiet } from "./waits";

test.use({ viewport: DESK, contextOptions: { reducedMotion: "reduce" } });

test("Shift and a press takes one more, or lets it go", async ({ page }) => {
  const board = await open(page);
  await expect(board.part("tip")).toHaveText("Shift takes several");
  await board.press(await nameOf(board, "Home"));
  // With one thing selected, all is as it was.
  await expect(board.part("tip")).toBeHidden();
  await add(board, await nameOf(board, "Shop"));
  await isAbout(board, "2 pages");
  await add(board, await onBoard(board, [590, 1265]));
  await isAbout(board, "2 pages and a sentence");
  await add(board, await nameOf(board, "Home"));
  await isAbout(board, "a page and a sentence");
  await add(board, await nameOf(board, "Shop"));
  await isAbout(board, "Name: An idea");
  // Boxes and pages don't mix. So with nothing it begins with a box, and with a box of another page it begins anew.
  await page.keyboard.press("Escape");
  await add(board, await board.spot("Home.Head"));
  await isAbout(board, "Name: Head");
  await add(board, await board.spot("Home.Bar"));
  await add(board, await board.spot("Home.List.Card 2"));
  await isAbout(board, "3 boxes");
  await add(board, await board.spot("Shop.Pay"));
  await isAbout(board, "Name: Pay");
  await board.press(await onBoard(board, [560, 1700]));
  // On free ground, nothing happens with it, and without it, that lets go of everything.
  await add(board, await nameOf(board, "Me"));
  await add(board, await nameOf(board, "Cart"));
  await add(board, await onBoard(board, [560, 1700]));
  await isAbout(board, "2 pages");
  await board.press(await onBoard(board, [560, 1700]));
  await isNothing(board);
  await page.keyboard.press("ControlOrMeta+a");
  await isAbout(board, "4 pages and 2 sentences");
  await page.keyboard.press("Escape");
  await isNothing(board);
  expect((await board.kept()).text).toBe(TEXT);
  expect(board.errors).toEqual([]);
});

for (const hand of ["mouse", "finger"] as const) {
  test(`with a page selected, one more is a page, wherever one presses on it: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const isFinger = hand === "finger";
    test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test move a finger");
    const board = await open(page, isFinger);
    const before = await board.kept();
    // So near that a press would take a box, and all three are in sight.
    await board.look("Shop");
    await board.press(await board.spot("Shop.Pay"));
    await isAbout(board, "Name: Pay");
    await board.press(await nameOf(board, "Cart"));
    await isAbout(board, "Name: Cart");
    if (isFinger) {
      await board.press(await middleOf(board, "Several"));
    }
    const more = async (at: string): Promise<void> => {
      const spot = await board.spot(at);
      await (isFinger ? board.press(spot) : add(board, spot));
    };
    await more("Shop.Pay");
    await isAbout(board, "2 pages");
    await more("Home.List.Card 2");
    await isAbout(board, "3 pages");
    // The same press on one of them lets it go again.
    await more("Shop.Pay");
    await isAbout(board, "2 pages");
    expect(await board.kept()).toEqual(before);
    expect(board.errors).toEqual([]);
  });
}

test("a frame takes every page and sentence that it touches, and with Shift some more", async ({
  page,
}) => {
  const board = await open(page);
  const before = [await board.kept(), await board.where("Home")];
  await board.pull(await onBoard(board, [450, 1700]), await onBoard(board, [700, 800]));
  await isAbout(board, "a page and a sentence");
  await withShift(board, async () => {
    await board.pull(await onBoard(board, [450, -150]), await onBoard(board, [300, 1000]));
  });
  await isAbout(board, "2 pages and a sentence");
  // Without Shift, it begins anew. While the hand is down, one sees already what it takes.
  const [from, to] = [await onBoard(board, [-60, 1150]), await onBoard(board, [60, 1300])];
  await board.down(from);
  await board.move(from, to);
  await isNothing(board);
  await board.up();
  await isAbout(board, "Name: Me");
  // One that takes nothing lets go of everything. The first time, somebody reads how one moves the board.
  const [free, there] = [await onBoard(board, [500, 1500]), await onBoard(board, [900, 1800])];
  await board.pull(free, there);
  await isNothing(board);
  await expect(board.part("say")).toHaveText("Hold Space to move the board.");
  await board.press(await nameOf(board, "Home"));
  await page.keyboard.press("Escape");
  await expect(board.part("say.on")).toHaveCount(0, { timeout: 10_000 });
  await board.pull(free, there);
  await isNothing(board);
  await expect(board.part("say.on")).toHaveCount(0);
  // Nothing has moved, and nothing is drawn.
  expect([await board.kept(), await board.where("Home")]).toEqual(before);
  expect(board.errors).toEqual([]);
});

test("in a page, a frame takes the boxes that lie wholly in it", async ({ page }) => {
  const board = await open(page);
  await board.look("Home");
  const before = await board.kept();
  // From the middle of the first card on, so that one isn't wholly in it.
  const [[left], [right]] = [
    await board.spot("Home.List", 0.01),
    await board.spot("Home.List", 0.99),
  ];
  const [, top] = await board.spot("Home.List.Card", 0.5, 0.5);
  const [, low] = await board.spot("Home.List.Card 3", 0.5, 1.1);
  await withShift(board, () => board.pull([left, top], [right, low]));
  await isAbout(board, "2 boxes");
  // It stays in that page, however far the hand goes, and those that are selected already stay that.
  const corner = await board.spot("Home.Bar", 1.6, 1.6);
  await withShift(board, async () => {
    await board.pull(await board.spot("Home", 0.004, 0.86), corner);
  });
  await isAbout(board, "3 boxes");
  expect(await board.kept()).toEqual(before);
  await page.keyboard.press("Delete");
  expect((await board.kept()).text).toContain(
    "Home: screen, 390 x 844\n  Head: 80 high\n  List: rest\n    Card: 90 high\n\n",
  );
  await page.keyboard.press("Control+z");
  expect((await board.kept()).text).toBe(TEXT);
  expect(board.errors).toEqual([]);
});

test("the board still moves with Space, the hand, the wheel, and the other buttons", async ({
  page,
}) => {
  const board = await open(page);
  // Some words are marked. On Linux, a browser would paste those with the middle button.
  await board.press(await nameOf(board, "Home"));
  for (const key of ["Enter", "ControlOrMeta+a", "Escape", "Escape"]) {
    await page.keyboard.press(key);
  }
  const free = await onBoard(board, [560, 1700]);
  const [kept, first] = [await board.kept(), await board.where("Home")];
  let [x, y] = [first.x, first.y];
  const moves = async (what: () => Promise<void>, by: Point): Promise<void> => {
    await what();
    const now = await board.where("Home");
    expect([now.x - x, now.y - y].map(Math.round)).toEqual(by);
    [x, y] = [now.x, now.y];
  };
  const pull = (): Promise<void> => board.pull(free, [free[0] + 40, free[1] - 30]);
  await moves(pull, [0, 0]);
  await moves(async () => {
    await page.keyboard.down(" ");
    await pull();
    await page.keyboard.up(" ");
  }, [40, -30]);
  await moves(async () => {
    await board.choose("Hand");
    await pull();
    await board.choose("Select");
  }, [40, -30]);
  for (const button of ["right", "middle"] as const) {
    await moves(async () => {
      await page.mouse.move(...free);
      await page.mouse.down({ button });
      await page.mouse.move(free[0] - 20, free[1] + 10, { steps: 4 });
      await page.mouse.up({ button });
      await board.rest();
    }, [-20, 10]);
  }
  await moves(async () => {
    await page.mouse.wheel(0, 50);
    await board.rest();
  }, [0, -50]);
  expect(await board.kept()).toEqual(kept);
  expect(board.errors).toEqual([]);
});

test("whoever may only look moves the board with a pull, and can still copy several", async ({
  page,
  browserName,
}) => {
  const [ada] = await Board.together(page, TEXT);
  await page.evaluate(() =>
    (window as unknown as { seats: { let: (canDraw: boolean) => void }[] }).seats[0]?.let(false),
  );
  const [before, kept] = [await ada.where("Home"), await ada.kept()];
  const free: Point = [before.x - 8, before.y + 20];
  await ada.pull(free, [free[0] + 12, free[1] + 30]);
  const after = await ada.where("Home");
  expect([after.x - before.x, after.y - before.y].map(Math.round)).toEqual([12, 30]);
  await ada.press(await nameOf(ada, "Home"));
  await add(ada, await nameOf(ada, "Shop"));
  await isNothing(ada);
  if (browserName === "chromium") {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.keyboard.press("ControlOrMeta+c");
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain("Its rows, from top to bottom:");
    expect(text).toContain("Shop: screen, 390 x 844");
    expect(text).not.toContain("Cart: screen");
  }
  expect(await ada.kept()).toEqual(kept);
  expect(ada.errors).toEqual([]);
});

test('with "Several" on, a finger taps one after another, and a pull draws the frame', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  await page.setViewportSize(PHONE);
  const board = await open(page, true);
  const [before, first] = [await board.kept(), await board.where("Home")];
  await board.press(await board.spot("Home"));
  await isAbout(board, "Name: Home");
  const free = await onBoard(board, [560, 1650]);
  await board.press(await middleOf(board, "Several"));
  await board.press(await board.spot("Shop"));
  await board.press(await board.spot("Cart"));
  await isAbout(board, "3 pages");
  await board.press(await board.spot("Shop"));
  await isAbout(board, "2 pages");
  // On free ground, a tap changes nothing, and a pull doesn't move the board.
  await board.press(free);
  await board.pull(free, await onBoard(board, [300, 1550]));
  await isAbout(board, "3 pages");
  expect(await board.where("Home")).toEqual(first);
  await board.press(await middleOf(board, "Done"));
  await isAbout(board, "3 pages");
  // From now on, it's as before: a pull pushes the board, and a tap takes one alone.
  await board.pull(free, [free[0], free[1] - 40]);
  expect(Math.round((await board.where("Home")).y - first.y)).toBe(-40);
  await board.press(await board.spot("Cart"));
  await isAbout(board, "Name: Cart");
  expect(await board.kept()).toEqual(before);
  expect(board.errors).toEqual([]);
});

test("on a small phone, one reads how many they are, and gets out of there again", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  await page.setViewportSize({ width: 360, height: 780 });
  const board = await open(page, true);
  const words = (name: string) =>
    board.bar("Selected").getByRole("button", { name, exact: true }).locator("span");
  await board.press(await board.spot("Home"));
  await board.press(await middleOf(board, "Several"));
  await board.press(await board.spot("Shop"));
  await board.press(await board.spot("Cart"));
  await isAbout(board, "3 pages");
  expect(await words("3 pages").evaluate((one) => one.scrollWidth <= one.clientWidth)).toBe(true);
  // With so many words, the last ones go, and not the button.
  await board.press(await onBoard(board, [-270, 15]));
  await isAbout(board, "3 pages and a sentence");
  await board.press(await middleOf(board, "Done"));
  await expect(board.button("Several")).toBeVisible();
  await isAbout(board, "3 pages and a sentence");
  expect(board.errors).toEqual([]);
});

test("from the side, a frame lies on the board, and the board stays as it is", async ({ page }) => {
  const board = await open(page);
  const kept = await board.kept();
  for (const face of FACES) {
    await press(board, face);
    await quiet(page);
    const before = await board.where("Home");
    const shop = await board.where("Shop");
    const from: Point = [before.x - 20, before.y - 30];
    const to: Point = [shop.x + shop.wide / 2, shop.y + shop.high / 3];
    await withShift(board, async () => {
      await board.down(from);
      await board.move(from, to);
      await board.rest();
      await board.up();
    });
    await isAbout(board, "2 pages");
    await expect(board.button("3D")).toHaveAttribute("aria-pressed", "true");
    expect(await board.where("Home")).toEqual(before);
    // The bar about them doesn't lie over the line below the tools.
    const line = await board.part("tip").boundingBox();
    const bar = await board.bar("Selected").boundingBox();
    expect(bar?.y).toBeGreaterThanOrEqual((line?.y ?? NaN) + (line?.height ?? NaN));
    await page.keyboard.press("Escape");
    await isNothing(board);
  }
  expect(await board.kept()).toEqual(kept);
  expect(board.errors).toEqual([]);
});
