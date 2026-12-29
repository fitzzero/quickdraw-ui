// Where the editor of a layer stands, and when: it opens and closes, makes room for what it's about, is a sheet on a phone, and
// leaves the board alone while a hand pulls. And the menu at the hand, which does the same.
import { expect, test } from "playwright/test";
import { Board, keyboardOf, RESTS } from "./board";
import { field, item, layer, lineOf, named, PLACES, TEXT } from "./editor";
import { nothingFor, PATIENT } from "./waits";

const DESK = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 780 };
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

test("one closes and opens it, and the board remembers that", async ({ page }) => {
  const board = await Board.with(page, TEXT, PLACES);
  // The same board, as whoever comes finds it.
  await page.reload();
  await board.rest();
  // With so much room, it's open from the beginning. Without anything selected, there is nothing to say.
  await expect(layer(board)).toBeHidden();
  const select = async (path: string): Promise<void> =>
    board.press(await board.spot(path, 0.5, 0.9));
  await select("Hoard.Dragon");
  await expect(layer(board)).toBeVisible();
  await named(board, "Close").click();
  await expect(layer(board)).toBeHidden();
  // Then the small bar is there, with the way back.
  await expect(board.button("Name: Dragon")).toBeVisible();
  await select("Hoard.Coins");
  await expect(layer(board)).toBeHidden();
  await board.button("Everything about it").click();
  await expect(layer(board)).toBeVisible();
  await expect(board.bar("Selected")).toBeHidden();
  await select("Hoard.Dragon");
  await expect(field(board, "Name")).toHaveValue("Dragon");
  // With less room, the threads and the editor take turns.
  await page.setViewportSize({ width: 1000, height: 760 });
  await expect(layer(board)).toBeVisible();
  await page.keyboard.press("/");
  await expect(board.part("threads")).toBeVisible();
  await expect(layer(board)).toBeHidden();
  await page.keyboard.press("Escape");
  await page.keyboard.press("e");
  await expect(layer(board)).toBeVisible();
  await expect(board.part("threads")).toBeHidden();
});

test("a box that the editor would cover comes into sight beside it", async ({ page }) => {
  const board = await Board.with(page, "Page: screen, 1280 x 800\n  Side: 300 wide\n");
  await page.keyboard.press("0");
  await board.rest();
  expect((await board.where("Page")).x).toBeLessThan(200);
  await page.keyboard.press("e");
  await board.press(await board.spot("Page", 0.8, 0.5));
  const { x = 0, width = 0 } = (await layer(board).boundingBox()) ?? {};
  await expect.poll(async () => (await board.where("Page")).x).toBeGreaterThan(x + width);
  // It lies over none of the bars.
  const low = (await board.bar("Board").boundingBox())?.y ?? 0;
  const { y = 0, height = 0 } = (await layer(board).boundingBox()) ?? {};
  expect(y + height).toBeLessThan(low);
  expect(board.errors).toEqual([]);
});

test("whoever takes a box and pulls it has the board for themselves until they let go", async ({
  page,
}) => {
  const board = await Board.with(
    page,
    "Page: screen, 390 x 700\n  One: 100 high\n  Two: 90 high\n",
  );
  await page.keyboard.press("e");
  await page.mouse.move(700, 400);
  await page.mouse.wheel(400, 0);
  await board.rest();
  const before = await board.where("Page");
  expect(before.x).toBeLessThan(200);
  const [from, to] = [await board.spot("Page.One", 0.6, 0.5), await board.spot("Page.Two", 0.6, 1)];
  await board.down(from);
  await board.move(from, to);
  await board.rest();
  await expect(layer(board)).toBeHidden();
  expect(await board.where("Page")).toEqual(before);
  await board.up();
  // What it's about, and where the page is after that, one sees as soon as nobody pulls any more.
  await expect(field(board, "Name")).toHaveValue("One");
  expect(await board.shape()).toMatch(/Two: .*\n {2}One: /);
  const { x = 0, width = 0 } = (await layer(board).boundingBox()) ?? {};
  await expect.poll(async () => (await board.where("Page.One")).x).toBeGreaterThan(x + width);
  // With another box in the hand, it says already what that one is. But the view still stays.
  const at = await board.where("Page");
  const [next, away] = [await board.spot("Page.Two"), await board.spot("Page", 0.5, 0.9)];
  await board.down(next);
  await board.move(next, away);
  await expect(field(board, "Name")).toHaveValue("Two");
  expect(await board.where("Page")).toEqual(at);
  await board.up();
  expect(board.errors).toEqual([]);
});

test("on a phone, it's a sheet over the lower half, and one sees the box above it", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  await page.setViewportSize(PHONE);
  const cover = await keyboardOf(page);
  const board = await Board.with(page, TEXT.slice(0, TEXT.indexOf("Magic")), {}, true);
  await board.press(await board.spot("Hoard.Buy all"));
  await expect(layer(board)).toBeHidden();
  const before = await board.where("Hoard.Buy all");
  await board.tap(board.button("Everything about it"));
  await expect(layer(board)).toBeVisible();
  const top = async (): Promise<number> => (await layer(board).boundingBox())?.y ?? 0;
  const isAbove = async (): Promise<boolean> => {
    const { y, high } = await board.where("Hoard.Buy all");
    return y > 0 && y + high < (await top());
  };
  expect(await top()).toBeGreaterThan(PHONE.height * 0.4);
  await expect.poll(isAbove).toBe(true);
  await board.tap(named(board, "Top right"));
  expect(await lineOf(board, "Buy all")).toMatch(/^"Buy all": button, /);
  // Its keyboard comes, and the sheet stands above that.
  await field(board, "Name").focus();
  await cover(330);
  await expect
    .poll(async () => {
      const { y = 0, height = 0 } = (await layer(board).boundingBox()) ?? {};
      return y + height;
    })
    .toBeLessThanOrEqual(450);
  await page.keyboard.press("Enter");
  await cover(0);
  // It takes turns with the threads.
  await board.tap(board.part("talks"));
  await expect(layer(board)).toBeHidden();
  await board.tap(board.part("talks"));
  await expect(layer(board)).toBeVisible();
  // Without it, one sees as much as before.
  await board.tap(named(board, "Fills its room"));
  await board.tap(named(board, "Close"));
  await expect(board.button("Everything about it")).toBeVisible();
  await expect.poll(() => board.where("Hoard.Buy all")).toEqual(before);
  expect(board.errors).toEqual([]);
});

test("a right click asks what one can do with whatever is there", async ({ page }) => {
  const board = await Board.with(page, TEXT, PLACES);
  const menu = board.part("popup");
  const [x, y] = await board.spot("Hoard.Dragon", 0.2, 0.8);
  await page.mouse.click(x, y, { button: "right" });
  await expect(menu).toHaveRole("menu");
  await expect(menu.getByRole("menuitem")).toHaveText([
    ...[/^Copy/, /^Cut/, /^Paste/, /^One more/, /^Say something/, /^Somewhere else/],
    ...[/^On top of the page/, /^Make a part/, /^Copy its address/, /^Delete/],
  ]);
  await expect(board.button("Name: Dragon")).toBeVisible();
  await item(board, "One more").click();
  expect(await lineOf(board, "Dragon 2")).toBe("Dragon 2: 200 high");
  await expect(menu).toBeHidden();
  // With keys, too. The arrows go around in a circle.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.mouse.click(x, y, { button: "right" });
  await page.keyboard.press("ArrowUp");
  await expect(item(board, "Delete")).toBeFocused();
  await page.keyboard.press("Enter");
  expect(await board.isShown("Hoard.Dragon")).toBe(false);
  // Beside the pages, it's about the whole board.
  await page.mouse.click(1200, 200, { button: "right" });
  await expect(menu.getByRole("menuitem")).toHaveText([
    /^Paste/,
    /^Whole board/,
    /^Copy for an agent/,
  ]);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  // On a Mac, Ctrl and a press are the same. The browser says so while the hand is still down.
  await page.mouse.move(...(await board.spot("Hoard.Coins", 0.5, 0.9)));
  await page.mouse.down();
  await page
    .locator("canvas")
    .first()
    .evaluate((canvas) => {
      canvas.dispatchEvent(new MouseEvent("contextmenu", { ctrlKey: true, cancelable: true }));
    });
  await page.mouse.up();
  await expect(item(board, "Delete")).toBeVisible();
  await expect(board.button("Name: Coins")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  // Whoever pulls with that button pushes the board.
  const before = await board.where("Hoard");
  await page.mouse.move(1200, 200);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(1150, 240, { steps: 3 });
  await page.mouse.up({ button: "right" });
  await expect(menu).toBeHidden();
  expect(Math.round((await board.where("Hoard")).x - before.x)).toBe(-50);
  expect(board.errors).toEqual([]);
});

test("a finger that rests on a box asks the same", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  await page.setViewportSize(PHONE);
  const board = await Board.with(page, TEXT, {}, true);
  const at = await board.spot("Hoard.Dragon", 0.2, 0.8);
  await board.down(at);
  await expect(item(board, "Delete")).toBeVisible(PATIENT);
  await board.up();
  // It stays when the finger goes up, and one that moves carries the box as ever.
  await expect(item(board, "Delete")).toBeVisible();
  await board.press([380, 300]);
  await expect(board.part("popup")).toBeHidden();
  const before = await board.kept();
  await board.down(at);
  await board.move(at, [at[0], at[1] + 160]);
  // A finger of a test only rests after ten times as long.
  await nothingFor(page, RESTS * 10 + 200);
  await expect(board.part("popup")).toBeHidden();
  await board.up();
  expect(await board.kept()).not.toEqual(before);
  expect(board.errors).toEqual([]);
});

test("a finger that goes on while the page is busy doesn't rest", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const board = await Board.with(page, TEXT);
  const at = await board.spot("Hoard.Dragon", 0.2, 0.8);
  const before = await board.kept();
  // The page hears of the way only a while after a finger would have rested, as a browser tells it then.
  await board.part("board").evaluate(
    async (element, [[x, y], rests]) => {
      const canvas = element.querySelector("canvas") as HTMLCanvasElement;
      // There's no such finger, so nobody can hold on to it.
      canvas.setPointerCapture = () => undefined;
      const send = (name: string, by: number): boolean =>
        canvas.dispatchEvent(
          new PointerEvent(`pointer${name}`, {
            ...{ pointerId: 7, pointerType: "touch", isPrimary: true, bubbles: true },
            ...{ clientX: x, clientY: y + by, buttons: name === "up" ? 0 : 1 },
          }),
        );
      const picture = (): Promise<unknown> => new Promise(requestAnimationFrame);
      send("down", 0);
      for (const start = performance.now(); performance.now() - start < rests + 100; ) {
        // It's busy.
      }
      await picture();
      await picture();
      send("move", 160);
      await picture();
      send("up", 160);
    },
    [at, RESTS] as const,
  );
  await expect(board.part("popup")).toBeHidden();
  expect(await board.kept()).not.toEqual(before);
  expect(board.errors).toEqual([]);
});
