// Several pages, sentences or boxes at once: with Shift, with a frame around them, or with a finger that taps one after
// another. And then all of them do what one could do.
import { expect, type Page, test } from "playwright/test";
import { Board, type Beside, quiet } from "./board";
import { FACES, press } from "./die";

type Point = readonly [x: number, y: number];
const [COPY, PASTE] = ["ControlOrMeta+c", "ControlOrMeta+v"];
const [DESK, PHONE] = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];
const TEXT = `Home: screen, 390 x 844
  Head: 80 high
  List: rest
    Card: 90 high
    Card 2: 90 high
    Card 3: 90 high
  Bar: 100 high

Shop: screen, 390 x 844
  Pay: 120 high

Cart: screen, 390 x 844

Me: screen, 390 x 844

Pay -> Cart: goes there
`;
/** Two rows: three pages with a heading, and below them one page and a sentence. */
const PLACES = { Home: [0, 0], Shop: [550, 40], Cart: [1100, -60], Me: [0, 1200] } as const;
const NOTES: NonNullable<Beside["notes"]> = [
  { id: "buy", says: "1 Buy", at: [-300, 0] },
  { id: "idea", says: "An idea", at: [560, 1250] },
];
test.use({ viewport: DESK, contextOptions: { reducedMotion: "reduce" } });

const open = (page: Page, isFinger = false): Promise<Board> =>
  Board.with(page, TEXT, PLACES, isFinger, { notes: NOTES });
/** One takes a whole page by its name. */
async function nameOf(board: Board, name: string): Promise<Point> {
  const { x, y } = await board.where(name);
  return [x + 12, y - 14];
}
/** From where the window shows the corner of Home, so far away is a point of the board. */
async function onBoard(board: Board, [x, y]: Point): Promise<Point> {
  const home = await board.where("Home");
  const zoom = home.wide / 390;
  return [home.x + x * zoom, home.y + y * zoom];
}
async function withShift(board: Board, what: () => Promise<void>): Promise<void> {
  await board.page.keyboard.down("Shift");
  await what();
  await board.page.keyboard.up("Shift");
}
const add = (board: Board, at: Point): Promise<void> => withShift(board, () => board.press(at));
/** What the bar at the selection says that it is. */
const isAbout = (board: Board, says: string): Promise<void> =>
  expect(board.bar("Selected").getByRole("button", { name: says, exact: true })).toBeVisible();
const isNothing = (board: Board): Promise<void> => expect(board.bar("Selected")).toBeHidden();
/** How two pages lie to each other. */
function apart(places: Readonly<Record<string, Point>>, one: string, two: string): Point {
  const [[fromX, fromY] = [NaN, NaN], [toX, toY] = [NaN, NaN]] = [places[one], places[two]];
  return [toX - fromX, toY - fromY];
}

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
  // Boxes and pages don't mix. So it begins anew, also with a box of another page.
  await add(board, await board.spot("Home.Head"));
  await isAbout(board, "Name: Head");
  await add(board, await board.spot("Home.Bar"));
  await add(board, await board.spot("Home.List.Card 2"));
  await isAbout(board, "3 boxes");
  await add(board, await board.spot("Shop.Pay"));
  await isAbout(board, "Name: Pay");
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
    await page.keyboard.press(COPY as string);
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain("Its rows, from top to bottom:");
    expect(text).toContain("Shop: screen, 390 x 844");
    expect(text).not.toContain("Cart: screen");
  }
  expect(await ada.kept()).toEqual(kept);
  expect(ada.errors).toEqual([]);
});

for (const hand of ["mouse", "finger"] as const) {
  test(`whoever carries one of several carries all of them, in one step: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const isFinger = hand === "finger";
    test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test move a finger");
    await page.setViewportSize(isFinger ? PHONE : DESK);
    const board = await open(page, isFinger);
    const before = await board.kept();
    if (isFinger) {
      await board.press(await board.spot("Home"));
      await board.press(await middleOf(board, "Several"));
      await board.press(await board.spot("Shop"));
      await board.press(await onBoard(board, [-270, 15]));
      await board.press(await middleOf(board, "Done"));
      await expect(board.button("Done")).toHaveCount(0);
    } else {
      await board.press(await nameOf(board, "Home"));
      await add(board, await nameOf(board, "Shop"));
      await add(board, await onBoard(board, [-270, 15]));
    }
    await isAbout(board, "2 pages and a sentence");
    // Right onto the page below. They go beside it, and stay as they are to each other.
    const from = await board.spot("Shop", 0.5, 0.5);
    const to = await onBoard(board, [500, 1450]);
    await board.down(from);
    await board.move(from, to);
    await board.up();
    const now = await board.kept();
    expect(apart(now.places, "Home", "Shop")).toEqual([550, 40]);
    expect(now.places["Home"]).not.toEqual(before.places["Home"]);
    const [home = [0, 0], me = [0, 0]] = [now.places["Home"], now.places["Me"]];
    expect(now.spots[0]).toEqual([home[0] - 300, home[1]]);
    expect(Math.abs(home[0] - me[0]) >= 390 || Math.abs(home[1] - me[1]) >= 844).toBe(true);
    expect([now.places["Cart"], me, now.text]).toEqual([PLACES.Cart, PLACES.Me, TEXT]);
    await isAbout(board, "2 pages and a sentence");
    await page.keyboard.press("Control+z");
    expect(await board.kept()).toEqual(before);
    // A press without a pull is about that one alone.
    await board.press(await nameOf(board, "Shop"));
    await isAbout(board, "Name: Shop");
    expect(board.errors).toEqual([]);
  });
}
/** The middle of a button of a bar, for a finger. */
async function middleOf(board: Board, name: string): Promise<Point> {
  const { x = 0, y = 0, width = 0, height = 0 } = (await board.button(name).boundingBox()) ?? {};
  return [x + width / 2, y + height / 2];
}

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
  await board.pull(free, await onBoard(board, [300, 1300]));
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
  const isWhole = (name: string): Promise<boolean> =>
    board
      .bar("Selected")
      .getByRole("button", { name, exact: true })
      .locator("span")
      .evaluate((words) => words.scrollWidth <= words.clientWidth);
  await board.press(await board.spot("Home"));
  expect(await isWhole("Name: Home")).toBe(true);
  await board.press(await middleOf(board, "Several"));
  await board.press(await board.spot("Shop"));
  await board.press(await board.spot("Cart"));
  expect(await isWhole("3 pages")).toBe(true);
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

test("one more, in a row and delete are about all of them, and each is one step", async ({
  page,
}) => {
  const board = await open(page);
  const before = await board.kept();
  const back = async (): Promise<void> => {
    await page.keyboard.press("Control+z");
    expect(await board.kept()).toEqual(before);
  };
  await board.press(await nameOf(board, "Shop"));
  await add(board, await nameOf(board, "Cart"));
  await board.button("One more").click();
  const twice = await board.kept();
  expect(apart(twice.places, "Shop 2", "Cart 2")).toEqual([550, -100]);
  // Two that lead to each other do so as copies as well.
  expect(twice.text).toContain("Shop 2.Pay -> Cart 2: goes there");
  await isAbout(board, "2 pages");
  await back();

  // The sentence becomes the heading, and the page that lies furthest to the left stays where it is.
  await page.keyboard.press("ControlOrMeta+a");
  await add(board, await onBoard(board, [590, 1265]));
  await board.button("In a row").click();
  const { places, says, spots } = await board.kept();
  expect(new Set(Object.values(places).map(([, y]) => y)).size).toBe(1);
  // Home and Me begin at the same left edge. The upper one comes first.
  const order = Object.entries(places).sort(([, one], [, two]) => one[0] - two[0]);
  expect(order.map(([name]) => name)).toEqual(["Home", "Me", "Shop", "Cart"]);
  expect(places["Home"]).toEqual([0, 0]);
  const [x = 0, y] = spots[says.indexOf("1 Buy")] ?? [];
  expect([x < -60, y]).toEqual([true, 0]);
  await board.button("In a row").click();
  await expect(board.part("say")).toHaveText("They stand in a row already.");
  await back();

  // The row was brought into sight, so the page below isn't in the window any more.
  await page.keyboard.press("Home");
  await page.keyboard.press("ControlOrMeta+a");
  await add(board, await nameOf(board, "Me"));
  await page.keyboard.press("Delete");
  expect(await board.kept()).toMatchObject({ text: "Me: screen, 390 x 844\n", says: [] });
  await back();
  expect(board.errors).toEqual([]);
});

test("the menu at the hand is about all of them, on whichever one it opens", async ({ page }) => {
  const board = await open(page);
  const names = (): Promise<string[]> =>
    board
      .part("popup")
      .getByRole("menuitem")
      .evaluateAll((all) => all.map((one) => one.querySelector("span")?.textContent ?? ""));
  await board.press(await nameOf(board, "Home"));
  await add(board, await nameOf(board, "Shop"));
  // A box of one of these pages means that page as well.
  await page.mouse.click(...(await board.spot("Shop.Pay")), { button: "right" });
  await isAbout(board, "2 pages");
  expect(await names()).toEqual(["Copy", "Cut", "One more", "In a row", "Delete"]);
  await page.keyboard.press("Escape");
  await page.mouse.click(...(await board.spot("Cart")), { button: "right" });
  await isAbout(board, "Name: Cart");
  expect(await names()).toContain("Copy its address");
  expect(board.errors).toEqual([]);
});

test("the editor says how many they are, and a change there changes all of them", async ({
  page,
}) => {
  const board = await open(page);
  await page.keyboard.press("e");
  const layer = board.part("layer");
  const button = (name: string | RegExp) => layer.getByRole("button", { name, exact: true });
  const field = (name: string) => layer.getByRole("textbox", { name, exact: true });
  await board.press(await nameOf(board, "Home"));
  await add(board, await nameOf(board, "Shop"));
  await expect(layer).toContainText("2 pages");
  await expect(layer.locator("code")).toHaveText("Home, Shop");
  await expect(button("What it is: Screen")).toBeVisible();
  await expect(field("Wide")).toHaveValue("390");
  await expect(button("Phone")).toHaveAttribute("aria-pressed", "true");
  // What only one can have isn't there.
  await expect(field("Name")).toBeHidden();
  await expect(field("Remark")).toBeHidden();
  await button("Desk").click();
  expect((await board.kept()).text.match(/screen, 1280 x 800/g)).toHaveLength(2);
  await page.keyboard.press("Control+z");
  expect((await board.kept()).text).toBe(TEXT);

  // They needn't be the same, and one can still choose.
  await page.keyboard.press("Escape");
  await board.press(await board.spot("Home.Head"));
  await add(board, await board.spot("Home.Bar"));
  await expect(layer).toContainText("2 boxes");
  await expect(field("High")).toHaveAttribute("placeholder", "different");
  await expect(field("High")).toHaveValue("");
  await field("High").fill("70");
  await page.keyboard.press("Enter");
  const once = (await board.kept()).text;
  expect(once.match(/(Head|Bar): 70 high/g)).toEqual(["Head: 70 high", "Bar: 70 high"]);
  await expect(field("High")).toHaveValue("70");
  await button("Scrolls").click();
  await expect(button("Scrolls")).toHaveAttribute("aria-pressed", "true");
  await add(board, await board.spot("Home.Bar"));
  await button("Scrolls").click();
  await add(board, await board.spot("Home.Bar"));
  await expect(button("Scrolls")).toHaveAttribute("aria-pressed", "mixed");
  await button("Scrolls").click();
  expect((await board.kept()).text.match(/70 high, scrolls/g)).toHaveLength(2);
  expect(board.errors).toEqual([]);
});

test("several pages come back from the clipboard as they lay, and all of them are selected", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "Only a real press lets a page copy there");
  const board = await open(page);
  await board.press(await nameOf(board, "Shop"));
  await add(board, await nameOf(board, "Cart"));
  await add(board, await onBoard(board, [-270, 15]));
  await page.keyboard.press(COPY as string);
  await page.keyboard.press("Escape");
  await page.mouse.move(...(await onBoard(board, [900, 1600])));
  await page.keyboard.press(PASTE as string);
  await isAbout(board, "2 pages and a sentence");
  const { text, places, says, spots } = await board.kept();
  expect(text).toContain("Shop 2: screen, 390 x 844\n  Pay: 120 high\n\nCart 2: screen");
  expect(text).toContain("Shop 2.Pay -> Cart 2: goes there");
  expect(apart(places, "Shop 2", "Cart 2")).toEqual([550, -100]);
  expect(says).toEqual(["1 Buy", "An idea", "1 Buy"]);
  const [x = 0, y = 0] = places["Shop 2"] ?? [];
  expect(spots[2]).toEqual([x - 850, y - 40]);
  await page.keyboard.press("Control+z");
  expect((await board.kept()).text).toBe(TEXT);
  expect(board.errors).toEqual([]);
});

test("somebody else deletes one of them while a hand carries all", async ({ page }) => {
  const [ada, ben] = await Board.together(page, TEXT);
  await ada.press(await nameOf(ada, "Home"));
  await add(ada, await nameOf(ada, "Shop"));
  await add(ada, await nameOf(ada, "Cart"));
  await isAbout(ada, "3 pages");
  const [home, cart] = [await ada.where("Home"), await ada.where("Cart")];
  const [x, y] = await ada.spot("Home", 0.5, 0.6);
  await ada.down([x, y]);
  await ada.move([x, y], [x + 20, y + 60]);
  await ada.rest();
  // Her hand is still down.
  await page.evaluate(() => {
    const { agent } = window as unknown as {
      agent: { page: string; at: number; send: (sent: unknown) => Promise<unknown> };
    };
    const changes = [{ do: "remove", box: "Shop" }];
    return agent.send({ id: "gone", page: agent.page, at: agent.at, changes });
  });
  await expect.poll(async () => (await ben.kept()).text).not.toContain("Shop: screen");
  await ada.move([x + 20, y + 60], [x + 40, y + 120]);
  await ada.up();
  await expect(ada.part("say")).toHaveText('"Shop" was deleted by someone else.');
  await isAbout(ada, "2 pages");
  const [homeNow, cartNow] = [await ada.where("Home"), await ada.where("Cart")];
  expect(cartNow.x - homeNow.x).toBeCloseTo(cart.x - home.x, 0);
  expect(cartNow.y - homeNow.y).toBeCloseTo(cart.y - home.y, 0);
  expect(homeNow.y - home.y).toBeGreaterThan(60);
  expect(Object.keys((await ada.kept()).places).sort()).toEqual(["Cart", "Home", "Me"]);
  expect([ada.errors, ben.errors]).toEqual([[], []]);
});
