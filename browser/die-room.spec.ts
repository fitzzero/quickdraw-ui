// What has room beside what while somebody looks from the side, and beside the die: the editor, the bars, and whatever
// comes into sight.
import { expect, type Page, test } from "playwright/test";
import { Board } from "./board";
import { DESK, expectSide, FACES, PAGE, type Point, press, SIDES, sideOf, spotOf } from "./die";
import { edit, named, option } from "./editor";
import { photoOf } from "./pictures";
import { nothingFor, quiet } from "./waits";

const PHONE = { width: 390, height: 780 };
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

/** The editor covers a part of the window, at the left or from below. What it's about is clear of that. */
async function expectBeside(board: Board, path: string): Promise<void> {
  // After a tap, a browser only says some pictures later that somebody has pressed the button.
  await expect(board.part("layer")).toBeVisible();
  const { x, y, wide, high } = await board.where(path);
  const { x: left = 0, y: top = 0, width = 0 } = (await board.part("layer").boundingBox()) ?? {};
  expect(width).toBeGreaterThan(200);
  const isBeside = x > left + width && x + wide < DESK.width;
  expect(isBeside || (y > 0 && y + high < top), path).toBe(true);
}
test("what is selected is clear of the editor from each side, and the way back still ends where it began", async ({
  page,
}) => {
  const board = await Board.with(page, PAGE);
  // In so wide a window, it opens at the left with whatever somebody selects.
  await page.keyboard.press("e");
  const editor = board.part("layer");
  const before = await board.where("Page");
  for (const face of FACES) {
    await page.keyboard.press(String(face));
    await board.press(await board.spot("Page.Foot.Save"));
    await expect(editor).toBeVisible();
    for (const other of FACES) {
      await page.keyboard.press(String(other));
      await expectSide(board, SIDES[other]);
      await expectBeside(board, "Page.Foot.Save");
    }
    await page.keyboard.press("1");
    expect(await board.where("Page"), `after ${face}`).toEqual(before);
    for (const around of ["Foot", "Page"]) {
      await page.keyboard.press("Escape");
      await expect(editor.getByRole("textbox", { name: "Name" })).toHaveValue(around);
    }
    await page.keyboard.press("Escape");
    await expect(editor).toBeHidden();
    expect(await board.where("Page"), `after ${face}`).toEqual(before);
  }
  // Now it would lie over the page, also from the front.
  await page.mouse.move(900, 400);
  await page.mouse.wheel(before.x - 60, 0);
  await board.press(await board.spot("Page.Halves.Right"));
  for (const face of [1, 2, 4, 3, 1]) {
    await expectBeside(board, "Page.Halves.Right");
    await page.keyboard.press(String(face));
  }
  await expectBeside(board, "Page.Halves.Right");
  expect(board.errors).toEqual([]);
});

/** The drawing alone, without the editor. The button that takes a stroke back is another one after each of them. */
const drawing = (page: Page): Promise<Buffer> =>
  photoOf(page, { style: ".layer, .popup, .say, .foot { opacity: 0 !important }" });
test("what one only looks at in the editor is from each side as it's going to be", async ({
  page,
}) => {
  const board = await edit(page, "Hoard.Coins.Crown.Words");
  const kept = await board.kept();
  const goAside = (): Promise<void> => page.mouse.move(1180, 420);
  for (const face of FACES) {
    await page.keyboard.press(String(face));
    await goAside();
    await quiet(page);
    const before = await drawing(page);
    await named(board, /^What it is/).click();
    await option(board, "Button").hover();
    await expect.poll(async () => (await drawing(page)).equals(before)).toBe(false);
    await quiet(page);
    // A button stands out further than a plain box, and the ring around it does as well.
    const tried = await drawing(page);
    expect((await board.kept()).text).toBe(kept.text);
    await option(board, "Button").click();
    await goAside();
    await quiet(page);
    expect((await drawing(page)).equals(tried), `from ${face}`).toBe(true);
    expect((await board.kept()).text).not.toBe(kept.text);
    await page.keyboard.press("Control+z");
  }
  expect((await board.kept()).text).toBe(kept.text);
  expect(board.errors).toEqual([]);
});

test("the whole board is in sight from each side, and on paper it's always the front", async ({
  page,
}) => {
  const names = ["One", "Two", "Three", "Four"];
  const text = names.map((name) => `${name}: screen, 390 x 844\n  Head: 64 high\n`).join("\n");
  const places = Object.fromEntries(names.map((name, k) => [name, [k * 430, 0] as const]));
  const board = await Board.with(page, text, places);
  const rects = (): Promise<unknown> => Promise.all(names.map((name) => board.where(name)));
  const paper = (): Promise<string> =>
    page.evaluate(() => {
      dispatchEvent(new Event("beforeprint"));
      const sheet = document.getElementById("board")?.firstElementChild?.shadowRoot;
      const picture = sheet?.querySelector<HTMLCanvasElement>(".paper")?.toDataURL() ?? "";
      dispatchEvent(new Event("afterprint"));
      return picture;
    });
  await page.keyboard.press("Home");
  const [before, printed] = [await rects(), await paper()];
  expect(printed.length).toBeGreaterThan(5000);
  for (const face of FACES) {
    await page.keyboard.press(String(face));
    // Somebody goes to a page, and from there to all of them again.
    await board.press(await board.spot("Two.Head"));
    await page.mouse.wheel(300, 200);
    await board.button("Whole board").click();
    for (const name of names) {
      const { x, y, wide, high } = await board.where(name);
      expect(Math.min(x, y - 46), `${name} from ${face}`).toBeGreaterThan(0);
      expect(x + wide, `${name} from ${face}`).toBeLessThan(DESK.width);
      expect(y + high, `${name} from ${face}`).toBeLessThan(DESK.height - 60);
    }
    expect(await paper()).toBe(printed);
  }
  await page.keyboard.press("1");
  expect(await rects()).toEqual(before);
  expect(board.errors).toEqual([]);
});

/** Neither the die nor a bar lies over the other one, and all of the die is in the window. */
async function expectFree(board: Board): Promise<void> {
  const { width: wide = 0, height: high = 0 } = board.page.viewportSize() ?? {};
  const { x = 0, y = 0, width = 0, height = 0 } = (await board.part("die").boundingBox()) ?? {};
  expect(Math.min(x, wide - x - width, y, high - y - height)).toBeGreaterThan(0);
  for (const name of ["Tools", "Board", "Selected"] as const) {
    const bar = (await board.bar(name).isVisible()) && (await board.bar(name).boundingBox());
    const isApart =
      !bar ||
      bar.x >= x + width ||
      bar.x + bar.width <= x ||
      bar.y >= y + height ||
      bar.y + bar.height <= y;
    expect(isApart, `beside the bar "${name}" in a window of ${wide}`).toBe(true);
  }
}
test("the die stands clear of the bars in every window", async ({ page }) => {
  const board = await Board.with(page, PAGE);
  for (const width of [390, 520, 639, 640, 700, 760, 820, 899, 900, 1100]) {
    await page.setViewportSize({ width, height: 780 });
    await page.keyboard.press("Home");
    await board.rest();
    await expectFree(board);
    // Right after somebody has drawn a box, its bar is as wide as it gets.
    const [x, y] = await board.spot("Page.Halves.Right");
    await board.choose("Box");
    await board.pull([x - 30, y - 40], [x + 30, y + 40]);
    await expect(board.bar("Selected")).toBeVisible();
    await expectFree(board);
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Escape");
  }
  expect(board.errors).toEqual([]);
});

test("whatever comes into sight stands clear of the die", async ({ page }) => {
  const board = await Board.with(page, PAGE);
  await board.press(await board.spot("Page.Foot.Save"));
  await page.keyboard.press("/");
  await page.keyboard.type("Where does this go?");
  await page.keyboard.press("Enter");
  const number = board.part("threads").getByRole("button", { name: "1: Save" });
  for (const face of ["tip", 2] as const) {
    await press(board, face);
    // It has gone out to the right, or below, or both. The nearest place in sight would be in the lower right corner.
    for (const [across, down] of [
      [-900, -700],
      [-900, -100],
      [-300, -700],
    ] as const) {
      await page.mouse.move(500, 400);
      await page.mouse.wheel(across, down);
      await board.rest();
      await number.click();
      await board.rest();
      const die = await board.part("die").boundingBox();
      const {
        x = 0,
        y = 0,
        height = 0,
        width = 0,
      } = (await page.locator(".pin").boundingBox()) ?? {};
      const box = await board.where("Page.Foot.Save");
      const isBeside = Math.max(x + width, box.x + box.wide) < (die?.x ?? 0);
      const isAbove = Math.max(y + height, box.y + box.high) < (die?.y ?? 0);
      expect(isBeside || isAbove, `from ${face}, ${across} ${down}`).toBe(true);
    }
  }
  expect(board.errors).toEqual([]);
});

test("an open question finds its place beside the die", async ({ page }) => {
  const [says, on] = ["What is this for?", "Page.Foot.Save"];
  const asked = { id: "asked", says, on, by: "Eva", asks: true };
  const board = await Board.with(page, PAGE, {}, false, { notes: [asked] });
  const question = page.locator(".bubble.asks");
  await expect(question).toBeVisible();
  const [box, die] = [await board.where(on), await board.part("die").boundingBox()];
  if (!die) {
    throw new Error("There is no die.");
  }
  // Right beside its box there is room for it, but the die lies over a part of that.
  await page.mouse.move(640, 300);
  await page.mouse.wheel(box.x + box.wide - die.x + 210, box.y - die.y - die.height + 30);
  const isClear = async (): Promise<boolean> => {
    const { x = 0, y = 0, width = 0, height = 0 } = (await question.boundingBox()) ?? {};
    return width > 0 && (x + width <= die.x || y + height <= die.y);
  };
  await expect.poll(isClear).toBe(true);
  // It stays there once the view rests.
  await quiet(page);
  await nothingFor(page, 300);
  expect(await isClear()).toBe(true);
  expect(board.errors).toEqual([]);
});

test.describe("on a phone", () => {
  test.use({ viewport: PHONE, hasTouch: true });

  test("the die stands beside the bars, and a thumb turns it", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
    const board = await Board.with(page, PAGE, {}, true);
    const before = await board.where("Page");
    await expectFree(board);
    for (const face of FACES) {
      await press(board, face);
      expect(await sideOf(board)).toBe(SIDES[face]);
      await press(board, "tip");
      expect(await sideOf(board)).toBe("front");
    }
    const from = await spotOf(board, "tip");
    await board.pull(from, [from[0] - 40, from[1] - 30]);
    expect(await sideOf(board)).toBe("right");
    await board.press(await board.spot("Page.Foot.Save"));
    await expect(board.button("Words: Save")).toBeVisible();
    await expectFree(board);
    // The editor comes from below, and one still sees what it's about.
    const tap = async (button: ReturnType<Board["button"]>): Promise<void> => {
      const { x = 0, y = 0, width = 0, height = 0 } = (await button.boundingBox()) ?? {};
      await board.press([x + width / 2, y + height / 2]);
    };
    const seen = await board.where("Page.Foot.Save");
    await tap(board.button("Everything about it"));
    await expectBeside(board, "Page.Foot.Save");
    await tap(board.part("layer").getByRole("button", { name: "Close" }));
    await expect(board.part("layer")).toBeHidden();
    expect(await board.where("Page.Foot.Save")).toEqual(seen);
    // One finger turns the board from there, and two push it.
    const middle: Point = [PHONE.width / 2, 300];
    await board.pull(middle, [middle[0] + 280, middle[1]]);
    expect(await sideOf(board)).toBe("left");
    const there = await board.where("Page");
    await board.fingers(
      [
        [100, 300],
        [250, 300],
      ],
      "touchStart",
    );
    await board.fingers(
      [
        [130, 320],
        [280, 320],
      ],
      "touchMove",
    );
    await board.fingers([], "touchEnd");
    const pushed = await board.where("Page");
    expect(pushed.x).toBeGreaterThan(there.x + 15);
    expect(await sideOf(board)).toBe("left");
    await board.press(await spotOf(board, "tip"));
    expect(await sideOf(board)).toBe("front");
    expect((await board.where("Page")).high).toBeLessThanOrEqual(before.high + 1);
    expect(board.errors).toEqual([]);
  });
});
