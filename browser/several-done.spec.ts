// What one does with several at once. Whatever one could do with a page or a box, all of them do then, and it's one step to take
// back.
import { expect, test } from "playwright/test";
import { Board } from "./board";
import { Trying } from "./trying";
import {
  add,
  DESK,
  isAbout,
  middleOf,
  nameOf,
  onBoard,
  open,
  PHONE,
  PLACES,
  type Point,
  TEXT,
} from "./several";

test.use({ viewport: DESK, contextOptions: { reducedMotion: "reduce" } });

/** How two pages lie to each other. */
function apart(places: Readonly<Record<string, Point>>, one: string, two: string): Point {
  const [[fromX, fromY] = [NaN, NaN], [toX, toY] = [NaN, NaN]] = [places[one], places[two]];
  return [toX - fromX, toY - fromY];
}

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

test("a button and its menu are two boxes, and their copies belong together as well", async ({
  page,
}) => {
  const text = `Home: screen, 390 x 844
  Head: 64 high, row
    More: button
  Body: rest
  Menu: 160 wide, over Home, below More
    Out: button
`;
  const board = await Board.with(page, text);
  await board.look("Home");
  await board.press(await board.spot("Home.Head.More"));
  // Nobody sees the menu before somebody presses its name, beside that of the page.
  const [x, y] = await board.spot("Home", 0, 0);
  await add(board, [x + 62, y - 15]);
  await isAbout(board, "2 boxes");
  await board.button("One more").click();
  await isAbout(board, "2 boxes");
  const { text: made } = await board.kept();
  expect(made).toContain("\n    More 2: button\n");
  expect(made).toMatch(/\n  Menu 2: 160 wide, over Home, below More 2\n/);
  // One sees the new menu, right at the new button.
  const [button, menu] = [await board.where("Home.Head.More 2"), await board.where("Home.Menu 2")];
  const { wide } = await board.where("Home");
  expect(menu.y - button.y - button.high).toBeCloseTo((6 * wide) / 390, 0);
  expect(menu.x).toBeCloseTo(button.x, 0);
  await page.keyboard.press("Delete");
  expect((await board.kept()).text).toBe(text);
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

test("whoever tries a page tries the one that they press, and the others stay selected", async ({
  page,
}) => {
  const trying = new Trying(await open(page));
  const { board } = trying;
  await board.press(await nameOf(board, "Home"));
  await add(board, await nameOf(board, "Shop"));
  await isAbout(board, "2 pages");
  const before = [await board.kept(), await board.where("Home")];
  await trying.start("Cart");
  await page.keyboard.press("Escape");
  await trying.isBack();
  await isAbout(board, "2 pages");
  expect([await board.kept(), await board.where("Home")]).toEqual(before);
  // Enter tries what is selected. With several, nobody has said which one.
  await board.choose("Try");
  await page.keyboard.press("Enter");
  await expect(board.part("say")).toHaveText("Press on a page to try it.");
  await expect(page.locator(".over")).toHaveCount(0);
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
  // Her hand is still down. And the page that comes after that has the same name, but nobody has taken it.
  await page.evaluate(async () => {
    const { agent } = window as unknown as {
      agent: { page: string; at: number; send: (sent: unknown) => Promise<unknown> };
    };
    const send = (id: string, changes: unknown, beside?: unknown): Promise<unknown> =>
      agent.send({ id, page: agent.page, at: agent.at, changes, ...(beside ? { beside } : {}) });
    await send("gone", [{ do: "remove", box: "Shop" }]);
    const box = { name: "Shop", kind: "screen", wide: 390, high: 844 };
    await send("new", [{ do: "add", box }], { places: { Shop: [0, 3000] } });
  });
  await expect.poll(async () => (await ben.kept()).places["Shop"]).toEqual([0, 3000]);
  await ada.move([x + 20, y + 60], [x + 40, y + 120]);
  await ada.up();
  await expect(ada.part("say")).toHaveText('"Shop" was deleted by someone else.');
  await isAbout(ada, "2 pages");
  const [homeNow, cartNow] = [await ada.where("Home"), await ada.where("Cart")];
  expect(cartNow.x - homeNow.x).toBeCloseTo(cart.x - home.x, 0);
  expect(cartNow.y - homeNow.y).toBeCloseTo(cart.y - home.y, 0);
  expect(homeNow.y - home.y).toBeGreaterThan(60);
  const { places } = await ada.kept();
  expect(places["Shop"]).toEqual([0, 3000]);
  expect(Object.keys(places).sort()).toEqual(["Cart", "Home", "Me", "Shop"]);
  expect([ada.errors, ben.errors]).toEqual([[], []]);
});
