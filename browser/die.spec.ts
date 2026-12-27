// The die in the corner turns the board: by a press on one of its four faces, by a key, and by pulling it. Whoever looks
// from the side sees everything somewhere else, and a press there still means what they see.
import { expect, type Page, test } from "playwright/test";
import { Board, quiet } from "./board";
import { edit, named, option } from "./editor";
import { findColor } from "./pictures";

type Point = readonly [x: number, y: number];
const DESK = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 780 };
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

/** Both halves are equally high, so from the side the nearer one is higher. */
const PAGE = `Page: screen, 390 x 844
  Halves: rest, row
    Left: rest
    Right: rest
  Foot: 90 high, row
    Says: text "Good night", rest
    Save: button "Save"
`;
/** From where somebody looks, by the number of that face. */
const SIDES = { 2: "left", 3: "right", 4: "table" } as const;
type Side = "front" | (typeof SIDES)[keyof typeof SIDES];
const FACES = [2, 3, 4] as const;

/** From where somebody looks at the board right now, by what is nearer to them. */
async function sideOf(board: Board): Promise<Side> {
  const [page, left, right] = [
    await board.where("Page"),
    await board.where("Page.Halves.Left"),
    await board.where("Page.Halves.Right"),
  ];
  if (Math.abs(left.high / right.high - 1) > 0.01) {
    return left.high > right.high ? "left" : "right";
  }
  return page.high / page.wide > 2 ? "front" : "table";
}
/** Where a face is on the die, in parts of its picture. The die turns only a bit, so that's the same from each side. */
const SPOTS = { 2: [0.37, 0.5], 3: [0.63, 0.5], 4: [0.5, 0.73], tip: [0.5, 0.57] } as const;
async function spotOf(board: Board, face: keyof typeof SPOTS): Promise<Point> {
  const {
    x = 0,
    y = 0,
    width = 0,
    height = 0,
  } = (await board.part("die").locator("canvas").boundingBox()) ?? {};
  const [across, down] = SPOTS[face];
  return [x + width * across, y + height * down];
}
const press = async (board: Board, face: keyof typeof SPOTS): Promise<void> =>
  board.press(await spotOf(board, face));
/** The switch below the die says the same. */
async function expectSide(board: Board, side: Side): Promise<void> {
  expect(await sideOf(board)).toBe(side);
  const [flat, deep] = [String(side === "front"), String(side !== "front")];
  await expect(board.button("2D")).toHaveAttribute("aria-pressed", flat);
  await expect(board.button("3D")).toHaveAttribute("aria-pressed", deep);
}

test("each face of the die is a view, and so is its key", async ({ page }) => {
  const board = await Board.with(page, PAGE);
  const [kept, before] = [await board.kept(), await board.where("Page")];
  await expectSide(board, "front");
  for (const face of FACES) {
    await press(board, face);
    await expectSide(board, SIDES[face]);
    // Its tip is the front. And so is the face from which one looks already.
    await press(board, "tip");
    await expectSide(board, "front");
    await press(board, face);
    await press(board, face);
    await expectSide(board, "front");
    // Above the letters, and on a number block.
    for (const key of [`Digit${face}`, `Shift+Numpad${face}`]) {
      await page.keyboard.press(key);
      await expectSide(board, SIDES[face]);
      const there = await board.where("Page");
      // Somebody can hold it down.
      await page.keyboard.press(key);
      expect(await board.where("Page")).toEqual(there);
      await page.keyboard.press(key.replace(String(face), "1"));
      await expectSide(board, "front");
    }
  }
  // From one side right to the next, and the way back ends exactly where it began.
  for (const face of [2, 4, 3, 2] as const) {
    await press(board, face);
    await expectSide(board, SIDES[face]);
  }
  await board.button("2D").click();
  await expectSide(board, "front");
  expect(await board.where("Page")).toEqual(before);
  // The side from which somebody has looked last.
  await board.button("3D").click();
  await expectSide(board, "left");
  await page.keyboard.press("1");
  expect(await board.where("Page")).toEqual(before);
  // Whoever looks around draws nothing.
  expect(await board.kept()).toEqual(kept);
  await page.keyboard.press("?");
  const line = board.part("all-keys").locator("dt", { hasText: /^1234$/ });
  await expect(line.locator("kbd")).toHaveText(["1", "2", "3", "4"]);
  expect(board.errors).toEqual([]);
});

test("whoever pulls the die turns the board, and it clicks into the nearest face", async ({
  page,
}) => {
  const board = await Board.with(page, PAGE);
  const before = await board.where("Page");
  await page.keyboard.press("2");
  const left = await board.where("Page");
  await page.keyboard.press("1");
  const from = await spotOf(board, "tip");
  const pull = async (across: number, down: number): Promise<void> => {
    await board.down(from);
    await board.move(from, [from[0] + across, from[1] + down]);
  };
  await pull(30, -20);
  // It turns along with the hand, and isn't there yet.
  await expectSide(board, "left");
  expect((await board.where("Page")).wide).toBeGreaterThan(left.wide + 10);
  await board.up();
  expect(await board.where("Page")).toEqual(left);
  // From there to the table, all in one pull.
  await pull(-40, 90);
  await board.up();
  await expectSide(board, "table");
  // Further than it goes, and not far enough for another face.
  await pull(0, 60);
  await board.up();
  await expectSide(board, "table");
  await pull(12, -20);
  await board.up();
  await expectSide(board, "table");
  await pull(0, -70);
  await board.up();
  await expectSide(board, "front");
  expect(await board.where("Page")).toEqual(before);
  // Another button of the mouse opens a menu, and turns nothing.
  await page.mouse.move(...from);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(from[0] - 30, from[1] - 20);
  await expectSide(board, "front");
  await page.mouse.up({ button: "right" });
  await page.mouse.click(...(await spotOf(board, 2)), { button: "right" });
  await expectSide(board, "front");
  expect(board.errors).toEqual([]);
});

type Found = Awaited<ReturnType<typeof findColor>>;
/** Where the board itself has a color, without the bars, the inks and all else that lies over it. */
async function seenAs(page: Page, color: string): Promise<Found> {
  const picture = await page.screenshot({
    style: ".bar, .die, .corner, .tip, .say, #inks { visibility: hidden !important }",
  });
  return findColor(page, picture, color);
}
/** Where one sees the only button of the board. By day, its face is all that is as white as that. */
const seenButton = (page: Page): Promise<Found> => seenAs(page, "#ffffff");
test("a press from the side selects what one sees there, down to the side of a slab", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  const board = await Board.with(page, PAGE);
  const flat = await seenButton(page);
  const [across, down] = [flat.x + flat.wide / 2, flat.y + flat.high / 2];
  for (const face of FACES) {
    await page.keyboard.press(String(face));
    await board.rest();
    const seen = await seenButton(page);
    expect(seen.count).toBeGreaterThan(300);
    const at: Point = [seen.x + seen.wide / 2, seen.y + seen.high / 2];
    // It's somewhere else than from the front, and the page knows where that is.
    expect(Math.hypot(at[0] - across, at[1] - down)).toBeGreaterThan(20);
    const { x, y, wide, high } = await board.where("Page.Foot.Save");
    expect(Math.hypot(x + wide / 2 - at[0], y + high / 2 - at[1])).toBeLessThan(2);
    // It has a dark edge and round corners, so there is a bit less white.
    expect(Math.min(wide - seen.wide, high - seen.high)).toBeGreaterThan(0);
    expect(Math.max(wide - seen.wide, high - seen.high)).toBeLessThan(8);
    await board.press(at);
    await expect(board.button("Words: Save")).toBeVisible();
    // One sees the sides that are nearer: that at the left, that at the right, and on a table the one below.
    await page.keyboard.press("Escape");
    await expect(board.button("Name: Foot")).toBeVisible();
    const beside: Point =
      face === 4
        ? [at[0], seen.y + seen.high + 4]
        : [face === 2 ? seen.x - 3 : seen.x + seen.wide + 3, at[1]];
    await board.press(beside);
    await expect(board.button("Words: Save"), `beside it from ${face}`).toBeVisible();
    // And where it was from the front, there is something else.
    await board.press([across, down]);
    await expect(board.button("Words: Save")).toBeHidden();
    await page.keyboard.press("1");
  }
  expect(board.errors).toEqual([]);
});

test("the words for the states of a box stand on its edge, and on a table they would be in the way", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  const text = `Page: screen, 390 x 844
  Head: 90 high
  List: rest
    Row: 90 high, only in filled, many
    Hint: 90 high, only in empty
`;
  const board = await Board.with(page, text);
  // The state that the list shows is filled with the ink of one's own hand, and nothing else on the board is.
  const seenState = (): Promise<Found> => seenAs(page, "#17181b");
  for (const face of [1, 2, 3]) {
    await page.keyboard.press(String(face));
    await board.rest();
    const [seen, { x, y, wide, high }] = [
      await seenState(),
      await board.where("Page.List: filled"),
    ];
    expect(seen.count, `from ${face}`).toBeGreaterThan(40);
    const [across, down] = [seen.x + seen.wide / 2, seen.y + seen.high / 2];
    expect(Math.hypot(x + wide / 2 - across, y + high / 2 - down), `from ${face}`).toBeLessThan(2);
  }
  await page.keyboard.press("4");
  await board.rest();
  expect((await seenState()).count).toBe(0);
  expect(board.errors).toEqual([]);
});

test("from the side, a hand pushes the board or turns it, and never draws", async ({ page }) => {
  const board = await Board.with(page, PAGE);
  const kept = await board.kept();
  await page.keyboard.press("2");
  await board.choose("Hand");
  const from = await board.spot("Page");
  await board.pull(from, [from[0] + 90, from[1] - 60]);
  // What lies below the hand goes along with it.
  const to = await board.spot("Page");
  expect(Math.hypot(to[0] - from[0] - 90, to[1] - from[1] + 60)).toBeLessThan(12);
  await page.mouse.wheel(90, -60);
  await board.rest();
  const back = await board.spot("Page");
  expect(Math.hypot(back[0] - from[0], back[1] - from[1])).toBeLessThan(12);
  await expectSide(board, "left");
  // With "Select", a pull on the board does what one on the die does, also right on a box.
  await board.choose("Select");
  const box = await board.spot("Page.Halves.Left");
  await board.pull(box, [box[0] - 280, box[1]]);
  await expectSide(board, "right");
  // It never rests in between, not even when somebody thinks better of it.
  const there = await board.where("Page");
  await board.down(box);
  await board.move(box, [box[0] + 40, box[1] + 10]);
  await board.rest();
  expect(await board.where("Page")).not.toEqual(there);
  await page.keyboard.press("Escape");
  expect(await board.where("Page")).toEqual(there);
  await board.up();
  expect(await board.kept()).toEqual(kept);
  expect(board.errors).toEqual([]);
});

test("whoever makes something or types does that from the front", async ({ page }) => {
  const board = await Board.with(page, PAGE);
  await page.keyboard.press("4");
  await board.choose("Box");
  await expectSide(board, "front");
  await board.expectTool("Box");
  // Turning the board puts that tool away. Saying something works from each side.
  await page.keyboard.press("3");
  await expectSide(board, "right");
  await board.expectTool("Select");
  await board.choose("Say something");
  await expectSide(board, "right");
  await board.choose("Select");
  await board.press(await board.spot("Page.Foot.Save"));
  await expect(board.button("Words: Save")).toBeVisible();
  await expectSide(board, "right");
  await board.type("Keep");
  await expectSide(board, "front");
  expect((await board.kept()).text).toContain('"Keep": button');
  expect(board.errors).toEqual([]);
});

/** The editor covers a part of the window, at the left or from below. What it's about is clear of that. */
async function expectBeside(board: Board, path: string): Promise<void> {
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
  page.screenshot({ style: ".layer, .popup, .say, .foot { opacity: 0 !important }" });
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

test("a hand on the die closes a list that is open, as one on the board does, and nothing comes of it", async ({
  page,
}) => {
  const board = await edit(page, "Page.Halves.Right", PAGE);
  const [kept, list] = [await board.kept(), board.part("popup")];
  await named(board, /^What it is/).click();
  await option(board, "Button").hover();
  const from = await spotOf(board, "tip");
  await board.down(from);
  await expect(list).toBeHidden();
  await board.move(from, [from[0] + 30, from[1] - 20]);
  await board.up();
  await expectSide(board, "left");
  // What one can do with a box opens right beside it, and that's somewhere else in a moment.
  const at = await board.spot("Page.Halves.Left");
  await page.mouse.click(...at, { button: "right" });
  await expect(list).toBeVisible();
  await press(board, "tip");
  await expect(list).toBeHidden();
  await expectSide(board, "front");
  expect(await board.kept()).toEqual(kept);
  expect(board.errors).toEqual([]);
});

test("an open question is only there from the front, and a mouse at rest means what is below it", async ({
  page,
}) => {
  // With so much room around it, the page stays as large as it is, whatever the side. So nothing else asks for a picture.
  const small = 'Small: screen, 390 x 300\n  Day: 90 high\n  Save: button "Save"\n';
  const asked = { id: "asked", says: "What is this for?", on: "Small.Save", by: "Eva", asks: true };
  const board = await Board.with(page, small, {}, false, { notes: [asked] });
  const question = page.locator(".bubble.asks");
  await expect(question).toBeVisible();
  const cursor = (): Promise<string> =>
    page
      .locator("#board canvas")
      .first()
      .evaluate(({ style }) => style.cursor);
  await page.mouse.move(200, 400);
  for (const face of [4, 2, 3, 4] as const) {
    await page.keyboard.press(String(face));
    await board.rest();
    await expect(question).toBeHidden({ timeout: 1 });
    expect(await cursor()).toBe("grab");
    await page.keyboard.press("1");
    await board.rest();
    await expect(question).toBeVisible({ timeout: 1 });
    expect(await cursor()).toBe("");
  }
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
