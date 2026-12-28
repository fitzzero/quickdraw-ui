// The board of the lab, used by hand: what becomes of whatever somebody draws there, and what one can take.
import { expect, type Page, test } from "playwright/test";
import { Board, keyboardOf } from "./board";
import { photoOf } from "./pictures";

const DESK = { width: 1240, height: 800 };
const PHONE = { width: 390, height: 780 };
// Every step at once, so that nothing is still on its way.
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

/** Two pages for phones side by side, with a box in the first one. */
async function twoPages(page: Page): Promise<Board> {
  const board = await Board.open(page);
  await board.draw("Page", [300, 100], [500, 640]);
  await board.draw("Box", await board.spot("Page", 0.1, 0.1), await board.spot("Page", 0.9, 0.3));
  await board.type("Photo");
  await board.draw("Page", [720, 100], [920, 640]);
  return board;
}

for (const hand of ["mouse", "finger"] as const) {
  test(`a page, its head and a named box: ${hand}`, async ({ page, browserName }) => {
    test.skip(hand === "finger" && browserName !== "chromium", "Only Chrome lets a test do that");
    await page.setViewportSize(hand === "finger" ? PHONE : DESK);
    const board = await Board.open(page, hand === "finger");
    await board.draw("Page", [30, 60], [310, 560]);
    // The line begins a bit beside the page. That's how a hand draws one.
    const [left, y] = await board.spot("Page", -0.05, 0.12);
    const [right] = await board.spot("Page", 1.02);
    await board.draw("Box", [left, y], [right, y + 5]);
    await board.type("Head");
    const [from, to] = [[0.06, 0.05] as const, [0.95, 0.3] as const];
    await board.draw(
      "Box",
      await board.spot("Page.Bottom", ...from),
      await board.spot("Page.Bottom", ...to),
    );
    await board.type("Photo");
    const drawn = `Page: screen, 390 x 844
  Head: N high
  Bottom: rest
    Photo: N high`;
    expect(await board.shape()).toBe(drawn);
    // And it's still there after a reload.
    await board.reload();
    expect(await board.shape()).toBe(drawn);
    expect((await board.where("Page.Bottom.Photo")).wide).toBeGreaterThan(200);
    expect(board.errors).toEqual([]);
  });
}

/** The frame of an app: each part by its left, upper, right and lower edge, as a part of the page. */
const FRAME = {
  Side: [0.01, 0.02, 0.2, 0.97],
  Head: [0.22, 0.02, 0.985, 0.12],
  Main: [0.22, 0.15, 0.985, 0.97],
} as const;
for (const order of [
  ["Side", "Head", "Main"],
  ["Side", "Main", "Head"],
  ["Head", "Side", "Main"],
  ["Head", "Main", "Side"],
  ["Main", "Side", "Head"],
  ["Main", "Head", "Side"],
] as const) {
  test(`a frame stays where it was drawn, in any order: ${order.join(", ")}`, async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 660 });
    const board = await Board.open(page);
    await board.draw("Page", [200, 80], [800, 460]);
    const { x, y, wide, high } = await board.where("Page");
    const on = (name: keyof typeof FRAME): readonly number[] =>
      FRAME[name].map((part, k) => (k % 2 === 0 ? x + part * wide : y + part * high));
    for (const name of order) {
      const [left = 0, top = 0, right = 0, bottom = 0] = on(name);
      await board.draw("Box", [left, top], [right, bottom], 4);
      await board.type(name);
    }
    for (const name of order) {
      const landed = await board.find(name);
      const edges = [landed.x, landed.y, landed.x + landed.wide, landed.y + landed.high];
      const off = on(name).map((at, k) => Math.abs(at - (edges[k] ?? 0)));
      expect(Math.max(...off), `where ${name} is`).toBeLessThan(20);
    }
  });
}

// So many pixels beside the edge of the last box, and below its upper end, somebody begins the next one.
for (const [hand, window, beside, below] of [
  ["mouse", DESK, 4, 3],
  ["finger", PHONE, 17, 13],
] as const) {
  test(`the next box begins right beside the last one, and a small one can be taken anywhere: ${hand}`, async ({
    page,
    browserName,
  }) => {
    test.skip(hand === "finger" && browserName !== "chromium", "Only Chrome lets a test do that");
    await page.setViewportSize(window);
    const board = await Board.open(page, hand === "finger");
    await board.draw("Page", [30, 60], [310, 640]);
    const [from, to] = [await board.spot("Page", 0.04, 0.04), await board.spot("Page", 0.96, 0.18)];
    await board.draw("Box", from, to);
    await board.type("Card");
    const card = await board.where("Page.Card");
    await board.draw("Box", [card.x + 10, card.y + 12], [card.x + 57, card.y + 76]);
    await board.type("Photo");
    const photo = await board.where("Page.Card.Photo");
    expect(Math.abs(photo.high - 64)).toBeLessThan(10);
    // It's still selected, and one could pull its edge there. But this tool only draws.
    const [x, y] = [photo.x + photo.wide + beside, photo.y + below];
    await board.draw("Box", [x, y], [x + 140, y + 31]);
    await board.type("Name");
    expect(await board.shape()).toMatch(/Card: .*row\n {4}Photo: .*\n {4}Name: /);
    const after = await board.where("Page.Card.Photo");
    expect(after.wide).toBeCloseTo(photo.wide, 1);
    // Taken near its corner, it goes to the other side of the name.
    const name = await board.where("Page.Card.Name");
    const by = name.x + name.wide - after.x;
    await board.press(await board.spot("Page", 0.5, 0.95));
    await board.pull([after.x + 7, after.y + 7], [after.x + 7 + by, after.y + 9]);
    expect(await board.shape()).toMatch(/Card: .*row\n {4}Name: .*\n {4}Photo: /);
    expect(board.errors).toEqual([]);
  });
}

test("a box goes to another page, one sees where before, and one undo puts it back", async ({
  page,
}) => {
  const board = await twoPages(page);
  const [before, rect] = [await board.kept(), await board.where("Page.Photo")];
  const other = await board.where("Page 2");
  const clip = { x: other.x, y: other.y, width: other.wide, height: other.high };
  const empty = await photoOf(page, { clip });
  const [from, to] = [await board.spot("Page.Photo"), await board.spot("Page 2", 0.5, 0.2)];
  await board.down(from);
  await board.move(from, to);
  await board.rest();
  expect((await photoOf(page, { clip })).equals(empty)).toBe(false);
  expect(await board.kept()).toEqual(before);
  await board.up();
  expect(await board.shape()).toBe(`Page: screen, 390 x 844

Page 2: screen, 390 x 844
  Photo: N x N, top middle`);
  await page.keyboard.press("Control+z");
  expect(await board.kept()).toEqual(before);
  expect(await board.where("Page.Photo")).toEqual(rect);
  // With Escape, nothing has happened at all.
  await board.down(from);
  await board.move(from, to);
  await page.keyboard.press("Escape");
  await board.up();
  expect(await board.kept()).toEqual(before);
});

test("two fingers push the board and zoom, and never draw", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move two fingers");
  await page.setViewportSize(PHONE);
  const board = await Board.open(page, true);
  await board.draw("Page", [30, 60], [310, 560]);
  await board.choose("Box");
  const [before, rect] = [await board.kept(), await board.where("Page")];
  // One of them is there a bit earlier and has moved already, and goes a bit later.
  await board.fingers([[120, 300]], "touchStart");
  await board.fingers([[150, 330]], "touchMove");
  await board.fingers(
    [
      [150, 330],
      [250, 420],
    ],
    "touchStart",
  );
  for (let k = 1; k <= 8; k++) {
    await board.fingers(
      [
        [150 + k * 8, 330 + k * 4],
        [250 + k * 2, 420 - k * 3],
      ],
      "touchMove",
    );
  }
  await board.fingers([[266, 396]], "touchEnd");
  await board.fingers([[290, 380]], "touchMove");
  await board.up();
  const after = await board.where("Page");
  expect(after.wide).toBeLessThan(rect.wide * 0.8);
  expect(await board.kept()).toEqual(before);
  // Beside the page, one finger pushes the board as well, as long as it has no tool to draw with.
  await board.choose("Select");
  await board.pull([360, 580], [340, 520]);
  const pushed = await board.where("Page");
  expect([pushed.x - after.x, pushed.y - after.y].map(Math.round)).toEqual([-20, -60]);
  expect(await board.kept()).toEqual(before);
  await board.draw("Page", [330, 560], [370, 650]);
  expect((await board.kept()).text).toContain("Page 2: screen, 390 x 844");
  expect(board.errors).toEqual([]);
});

test("from afar a hand takes a whole page, and one finger pushes the board", async ({
  page,
  browserName,
}) => {
  const board = await twoPages(page);
  const { text } = await board.kept();
  const far = async (): Promise<void> => {
    await page.mouse.move(700, 400);
    await page.keyboard.down("Control");
    for (let k = 0; k < 7; k++) {
      await page.mouse.wheel(0, 60);
    }
    await page.keyboard.up("Control");
    await board.rest();
  };
  await far();
  const [photo, second] = [await board.spot("Page.Photo"), await board.where("Page 2")];
  expect(second.wide).toBeLessThan(80);
  // Its box is there, but nobody could mean that.
  await board.pull(photo, [photo[0] - 200, photo[1] + 60]);
  const [x] = await board.spot("Page.Photo");
  // It snaps to a line or a dot around there.
  expect(Math.abs(x - photo[0] + 200)).toBeLessThan(17);
  expect((await board.kept()).text).toBe(text);
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  await page.keyboard.press("Escape");
  await page.setViewportSize(PHONE);
  const phone = await Board.join(page);
  const [from, before] = [await phone.spot("Page 2"), await phone.kept()];
  await phone.pull(from, [from[0] - 60, from[1] + 80]);
  const [toX, toY] = await phone.spot("Page 2");
  expect([toX - from[0], toY - from[1]].map(Math.round)).toEqual([-60, 80]);
  expect(await phone.kept()).toEqual(before);
  // Nearer, it takes the page along. For that, the first one comes back from where the mouse has brought it.
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Home");
  const { places } = await phone.kept();
  const near = await phone.spot("Page 2", 0.5, 0.8);
  // Not up, because one that hangs out of the window goes back into it.
  await phone.pull(near, [near[0] + 20, near[1] + 150]);
  const after = await phone.kept();
  expect(after.text).toBe(text);
  expect(after.places["Page"]).toEqual(places["Page"]);
  expect(after.places["Page 2"]).not.toEqual(places["Page 2"]);
});

test("deleting one of two that stand beside each other leaves nothing behind", async ({ page }) => {
  const board = await Board.open(page);
  await board.draw("Page", [300, 100], [500, 640]);
  await board.draw("Box", await board.spot("Page", 0.05, 0.1), await board.spot("Page", 0.95, 0.2));
  await board.type("Head");
  const [from, to] = [await board.spot("Page", 0.05, 0.3), await board.spot("Page", 0.45, 0.45)];
  await board.draw("Box", from, to);
  await board.type("Card");
  const { x, y, wide, high } = await board.where("Page.Card");
  await board.draw("Box", [x + wide + 20, y + 2], [x + wide * 2 + 16, y + high]);
  // Nobody has to hear that there is one already. The second one gets a number.
  await board.type("Card");
  const before = await board.kept();
  expect(before.text).toMatch(/Row: .*\n {4}Card: .*\n {4}Card 2: /);
  await page.keyboard.press("Delete");
  expect((await board.kept()).text).toMatch(/^Page: .*\n {2}Head: .*\n {2}Card: .*\n$/);
  await page.keyboard.press("Control+z");
  expect(await board.kept()).toEqual(before);
});

test("a page goes, although another one shows a part of it, and one hears where that is", async ({
  page,
}) => {
  const text = `Desk: screen, 390 x 844
  Side: 300 high
    Home: 40 high
  Main: rest

Phone: screen, 390 x 844
  Side: same as Desk.Side
`;
  const board = await Board.with(page, text, { Desk: [0, 0], Phone: [500, 0] });
  const before = await board.where("Phone.Side");
  const [x, y] = await board.spot("Desk", 0, 0);
  await board.press([x + 12, y - 14]);
  await page.keyboard.press("Delete");
  await expect(page.locator(".say")).toHaveText('Its Side stands on "Phone" now.');
  expect(await board.kept()).toMatchObject({
    text: "Phone: screen, 390 x 844\n  Side: 300 high\n    Home: 40 high\n",
    places: { Phone: [500, 0] },
  });
  expect(await board.where("Phone.Side")).toEqual(before);
  // Its part is a box like any other there now, and one undo brings the page back.
  expect(await board.isShown("Phone.Side.Home")).toBe(true);
  await expect(page.locator(".say")).toHaveClass(/on/);
  await page.keyboard.press("Control+z");
  expect(await page.locator(".say").evaluate((one) => one.classList.contains("on"))).toBe(false);
  expect(await board.kept()).toMatchObject({ text, places: { Desk: [0, 0], Phone: [500, 0] } });
});

test("a finger hears once how to push a full page", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  await page.setViewportSize(PHONE);
  const board = await Board.open(page, true);
  const said = page.locator(".say");
  await board.draw("Page", [20, 45], [370, 640]);
  // Beside this page there is room for a thumb. Closer, there is none any more.
  await board.fingers(
    [
      [150, 300],
      [230, 300],
    ],
    "touchStart",
  );
  await board.fingers(
    [
      [100, 300],
      [280, 300],
    ],
    "touchMove",
  );
  await board.up();
  await expect(said).toHaveText("");
  await board.draw("Box", [100, 200], [300, 340]);
  await expect(said).toHaveText("Two fingers push the board.");
  await expect(said).not.toHaveClass(/on/);
  await board.draw("Box", [100, 420], [300, 560]);
  await expect(said).not.toHaveClass(/on/);
});

test("everything can be taken back, and done again", async ({ page }) => {
  const board = await twoPages(page);
  await board.choose("Words");
  await board.press([80, 40]);
  await board.type("An app for my plants");
  await board.draw("Box", await board.spot("Page", 0.1, 0.5), await board.spot("Page", 0.9, 0.7));
  await board.button("On top").click();
  await page.keyboard.press("Delete");
  const [x, y] = await board.spot("Page 2", 0, 0);
  await board.pull([x + 12, y - 14], [x + 90, y + 40]);
  const full = await board.kept();
  let count = 0;
  while ((await board.button("Undo").getAttribute("aria-disabled")) === "false") {
    await page.keyboard.press("Control+z");
    await board.rest();
    count += 1;
  }
  expect(await board.kept()).toEqual({ text: "", says: [], spots: [], places: {} });
  await expect(page.getByText("Choose the page, and pull one here.")).toBeVisible();
  for (let k = 0; k < count; k++) {
    await expect(board.button("Redo")).toHaveAttribute("aria-disabled", "false");
    await page.keyboard.press("Control+Shift+z");
    await board.rest();
  }
  await expect(board.button("Redo")).toHaveAttribute("aria-disabled", "true");
  expect(await board.kept()).toEqual(full);
});

test("the view stays where the hand left it, and a new page comes into sight", async ({ page }) => {
  const board = await Board.open(page);
  await board.draw("Page", [300, 100], [500, 640]);
  const first = await board.where("Page");
  // It begins on the dot beside the one where the hand did, and only goes up as far as it has to.
  expect(Math.abs(first.x - 300)).toBeLessThan(17);
  expect(first.y + first.high).toBeLessThan(DESK.height - 40);
  await board.draw("Page", [820, 100], [1020, 640]);
  expect(await board.where("Page")).toEqual(first);
  // This one doesn't fit there. No page lies on another one, and all of it can be seen.
  await board.draw("Page", [DESK.width - 110, 300], [DESK.width - 10, 600]);
  const last = await board.where("Page 3");
  expect(last.x).toBeGreaterThanOrEqual(20);
  expect(last.x + last.wide).toBeLessThanOrEqual(DESK.width - 20);
  expect(last.y + last.high).toBeLessThan(DESK.height - 40);
  for (const name of ["Page", "Page 2"]) {
    const other = await board.where(name);
    const isApart = other.x + other.wide < last.x || last.x + last.wide < other.x;
    expect(isApart || other.y + other.high < last.y || last.y + last.high < other.y).toBe(true);
  }
});

test("the bars keep still, and the keys belong to the board", async ({ page }) => {
  const board = await Board.open(page);
  const places = (names: readonly string[]): Promise<readonly unknown[]> =>
    Promise.all(names.map(async (name) => (await board.button(name).boundingBox())?.x));
  const always = ["Whole board", "Undo", "Redo", "Menu"];
  const before = await places(always);
  await board.draw("Page", [300, 100], [500, 640]);
  await board.draw("Box", await board.spot("Page", 0.1, 0.1), await board.spot("Page", 0.6, 0.3));
  expect(await places(always)).toEqual(before);
  // The small one goes along with its box, and each button in it stands where it did.
  const own = (): Promise<readonly number[]> =>
    // All at once, because the bar can be on its way.
    board.bar("Selected").evaluate((bar) => {
      const all = ["What it is", "On top", "Delete"].map(
        (name) => bar.querySelector(`[aria-label="${name}"]`)?.getBoundingClientRect().x ?? 0,
      );
      return all.map((x) => Math.round(x - (all[0] ?? 0)));
    });
  const there = await own();
  await expect(board.button("Somewhere else")).toBeVisible();
  await board.button("On top").click();
  await expect(board.button("Somewhere else")).toBeHidden();
  expect(await own()).toEqual(there);
  // After a press and after typing, the next key is for the board again.
  await board.type("Ask");
  expect((await board.kept()).text).toContain("Ask: ");
  await page.keyboard.press("Control+z");
  expect((await board.kept()).text).toContain("Box: ");
  await page.keyboard.press("Delete");
  expect(await board.shape()).toBe("Page: screen, 390 x 844");
  // Whoever came to the bar with the keyboard stays there.
  await page.keyboard.press("Control+z");
  await board.button("Undo").focus();
  await page.keyboard.press("Enter");
  await expect(board.button("Undo")).toBeFocused();
  // The other places are only for the box that somebody has just drawn, and only while it's selected.
  await board.draw("Box", await board.spot("Page", 0.1, 0.5), await board.spot("Page", 0.6, 0.6));
  await expect(board.button("Somewhere else")).toBeVisible();
  await board.press(await board.spot("Page", 0.5, 0.95));
  await expect(board.button("Somewhere else")).toBeHidden();
});

test("a sentence can be taken, moved, changed and deleted, and no page lies on it", async ({
  page,
}) => {
  const board = await Board.open(page);
  await board.choose("Words");
  await board.press([200, 292]);
  const long =
    "An app for my plants, so that none of them dries out while I'm away in the mountains, or when I just forget";
  await board.type(long);
  // Behind sixty letters it goes on in a second line, and one can take it by that as well.
  await board.press([700, 700]);
  await board.press([230, 305]);
  await expect(board.button(`Name: ${long}`)).toBeVisible();
  await board.press([230, 305]);
  await board.type(" about them");
  expect((await board.kept()).says).toEqual([`${long} about them`]);
  await board.pull([230, 305], [630, 405]);
  await board.press([230, 305]);
  await expect(board.bar("Selected")).toBeHidden();
  await board.press([630, 405]);
  await page.keyboard.press("Delete");
  expect((await board.kept()).says).toEqual([]);
  await page.keyboard.press("Control+z");
  // Drawn right over it, a page steps aside. And a sentence that is carried onto the page does so, too.
  await board.draw("Page", [620, 300], [900, 800]);
  const { places, spots } = await board.kept();
  const [[left, top] = [0, 0]] = Object.values(places);
  const [[x, y] = [0, 0]] = spots;
  expect(top >= y + 60 + 40 || left >= x + 400 || left + 390 <= x || top + 844 <= y).toBe(true);
  expect(board.errors).toEqual([]);
});

test("what lies on top comes back by its name beside the page's name", async ({ page }) => {
  const board = await Board.open(page);
  await board.draw("Page", [300, 160], [500, 700]);
  await board.draw("Box", await board.spot("Page", 0.1, 0.1), await board.spot("Page", 0.8, 0.3));
  await board.button("On top").click();
  await board.type("Ask");
  const shown = await board.where("Page.Ask");
  await board.press(await board.spot("Page", 0.5, 0.95));
  expect(await board.isShown("Page.Ask")).toBe(false);
  const [x, y] = await board.spot("Page", 0, 0);
  await board.press([x + 62, y - 15]);
  expect(await board.where("Page.Ask")).toEqual(shown);
  await expect(board.button("On top")).toHaveAttribute("aria-pressed", "true");
  // The same press puts it back into the page.
  await board.button("On top").click();
  expect(await board.shape()).toMatch(/Ask: N?/);
  await board.press(await board.spot("Page", 0.5, 0.95));
  expect(await board.isShown("Page.Ask")).toBe(true);
});

test("the view goes up for the keyboard of a phone, and back after it", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const keyboard = await keyboardOf(page);
  const board = await Board.open(page);
  const cover = async (high: number): Promise<void> => {
    await keyboard(high);
    await board.rest();
  };
  await board.draw("Page", [30, 60], [310, 560]);
  await board.draw("Box", await board.spot("Page", 0.1, 0.88), await board.spot("Page", 0.9, 0.96));
  const before = await board.where("Page.Box");
  await page.keyboard.press("Enter");
  await cover(330);
  const field = await page.getByRole("textbox").boundingBox();
  expect((field?.y ?? 0) + (field?.height ?? 0)).toBeLessThan(450);
  await page.keyboard.type("Tabs");
  await page.keyboard.press("Enter");
  await cover(0);
  expect(await board.where("Page.Tabs")).toEqual(before);
});

test("pages on a board that began as a text stay where one saw them, and undo takes only the one back", async ({
  page,
}) => {
  const text = ["One", "Two", "Three", "Four"]
    .map((name) => `${name}: screen, 390 x 844\n`)
    .join("");
  const board = await Board.with(page, text);
  await page.evaluate(() =>
    (window as unknown as { board: { look: (at: string) => void } }).board.look("all"),
  );
  await board.rest();
  const before = await Promise.all(
    ["One", "Two", "Three", "Four"].map((name) => board.where(name)),
  );
  // Drawing a sentence gives every page its place, so none of the four jumps out of its row.
  await board.choose("Words");
  await board.press([40, 80]);
  await board.type("A note");
  const withNote = await Promise.all(
    ["One", "Two", "Three", "Four"].map((name) => board.where(name)),
  );
  expect(withNote).toEqual(before);
  expect(Object.keys((await board.kept()).places).sort()).toEqual(["Four", "One", "Three", "Two"]);
  // Undo removes only the sentence; the four pages stay right where they are.
  await page.keyboard.press("Control+z");
  expect((await board.kept()).says).toEqual([]);
  const afterUndo = await Promise.all(
    ["One", "Two", "Three", "Four"].map((name) => board.where(name)),
  );
  expect(afterUndo).toEqual(before);
});
