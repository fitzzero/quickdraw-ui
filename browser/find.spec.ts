// One's way on a large board: thirty pages in six rows, on a desk and on a phone.
import { expect, type Locator, type Page, test } from "playwright/test";
import { appInRows, ROWS } from "./app";
import { Board, keyboardOf } from "./board";

const DESK = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 780 };
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

const HANDS = [
  ["mouse", DESK],
  ["finger", PHONE],
] as const;
type Hand = (typeof HANDS)[number][0];
/** The whole app on a board, for this hand. */
async function openApp(page: Page, hand: Hand = "mouse", browserName = "chromium"): Promise<Board> {
  test.skip(hand === "finger" && browserName !== "chromium", "Only Chrome lets a test do that");
  await page.setViewportSize(hand === "finger" ? PHONE : DESK);
  const { text, beside } = appInRows();
  return Board.with(page, text, beside.places, hand === "finger", beside);
}
/**
 * The clock of this board stands still, and time only passes by `board.pass`, for the presses of a hand as well. So it's
 * all the same how quick a machine is.
 */
async function still(page: Page, open: () => Promise<Board>): Promise<Board> {
  await page.clock.install({ time: new Date("2026-01-01T10:00:00") });
  const board = await open();
  await page.clock.pauseAt(new Date("2026-01-01T11:00:00"));
  board.pass = (milliseconds) => page.clock.runFor(milliseconds);
  await board.pass(1000);
  return board;
}
/** What is selected, as the bar says it. */
const isPicked = (board: Board, says: string): Promise<void> =>
  expect(board.part("bar").getByRole("button", { name: `Name: ${says}` })).toHaveCount(1);
/** The names in the open list, and the headings above them, from above to below. */
const listed = (board: Board): Promise<readonly string[]> =>
  board.panel.evaluate((list) =>
    [...list.children].flatMap((one) =>
      one.matches("input") ? [] : [one.getAttribute("aria-label") ?? one.textContent],
    ),
  );
const NAMES = ROWS.flatMap(([, pages]) => pages);
const HEADINGS = ROWS.map(([says]) => says.split("\n")[0] ?? "");

type Drawn = readonly (readonly [font: string, size: number, letters: string])[];
/** Keeps each letter that the board draws, with its font, and how large it is on the screen. */
function keepLetters(): void {
  const { prototype } = CanvasRenderingContext2D;
  const own = prototype.fillText;
  const drawn: (readonly [string, number, string])[] = [];
  Object.assign(window, { drawn });
  prototype.fillText = function fillText(letters, ...at) {
    const size = Number(/([\d.]+)px/.exec(this.font)?.[1]) * this.getTransform().a;
    drawn.push([this.font, size, letters]);
    own.call(this, letters, ...at);
  };
}

for (const [hand, { width, height }] of HANDS) {
  test(`from afar one reads the heading of each row, and a hand takes it there: ${hand}`, async ({
    page,
    browserName,
  }) => {
    await page.addInitScript(keepLetters);
    const board = await openApp(page, hand, browserName);
    await board.button("Whole board").click();
    await board.rest();
    // Only the sentences on a board have letters of this size, and on the screen they are 15 pixels high.
    const read = async (): Promise<string> => {
      const drawn = await page.evaluate(() => (window as unknown as { drawn: Drawn }).drawn);
      const own = drawn.filter(([font, size]) => /\b22px/.test(font) && Math.abs(size - 15) < 0.01);
      return own.map(([, , letters]) => letters).join("");
    };
    const isMissing = (all: string): readonly string[] =>
      [...new Set(HEADINGS.join(""))].filter((letter) => letter !== " " && !all.includes(letter));
    await expect.poll(async () => isMissing(await read())).toEqual([]);
    for (const [k, heading] of HEADINGS.entries()) {
      const { x, y, wide, high } = await board.where(ROWS[k]?.[1][0] ?? "");
      expect([x > 60, y > 0, x + wide < width, y + high < height]).toEqual(Array(4).fill(true));
      // Each of them ends a bit further to the left, by how long its other lines are.
      await board.press([x - (hand === "mouse" ? 45 : 30), y + 9]);
      await isPicked(board, heading);
    }
    expect(board.errors).toEqual([]);
  });

  test(`a press from afar takes the page, a second one goes there, and one more goes back: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const board = await still(page, () => openApp(page, hand, browserName));
    await board.button("Whole board").click();
    const before = await board.where("High scores");
    // On this spot of the page there is a small box, but from here nobody means that one.
    const at = await board.spot("High scores", 0.55, 0.13);
    await board.press(at);
    await isPicked(board, "High scores");
    expect(await board.where("High scores")).toEqual(before);
    // A mouse has to be quick for the second one, and a finger needn't hurry.
    await board.pass?.(hand === "mouse" ? 200 : 2000);
    await board.press(at);
    // One more right after that still belongs to it, and takes nothing of what lies there by then.
    await board.press(at);
    const near = await board.where("High scores");
    expect(near.wide).toBeGreaterThan(width * 0.75);
    expect([near.x > 0, near.x + near.wide < width]).toEqual([true, true]);
    await isPicked(board, "High scores");
    // Nobody types anything.
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await board.button("Whole board").click();
    expect(await board.where("High scores")).toEqual(before);
    // Now nothing is selected, as before.
    await expect(board.bar("Selected")).toBeHidden();
    expect(await board.kept()).toMatchObject({ says: ROWS.map(([says]) => says) });
    expect(board.errors).toEqual([]);
  });

  test(`"Pages" has all of them as they lie there, and a press on one goes to it: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const board = await openApp(page, hand, browserName);
    await board.button("Pages").click();
    const all = ROWS.flatMap(([, pages], k) => [HEADINGS[k], ...pages]);
    expect(await listed(board)).toEqual(all);
    // All of it stays in the window, and what there is no room for comes when somebody scrolls.
    const list = await board.panel.boundingBox();
    expect((list?.y ?? 0) >= 8 && (list?.height ?? 0) < height).toBe(true);
    await board.button("Ada sends a message").click();
    const { x, y, wide, high } = await board.where("Ada sends a message");
    expect([x > 0, y > 0, x + wide < width, y + high < height]).toEqual(Array(4).fill(true));
    expect(high).toBeGreaterThan(400);
    await isPicked(board, "Ada sends a message");
    await expect(board.panel).toHaveCount(0);
    // From there it's one press back, and the next time the list is whole again.
    await board.button("Whole board").click();
    await board.button("Pages").click();
    expect(await listed(board)).toEqual(all);
    await board.press([15, 300]);
    await expect(board.panel).toHaveCount(0);
    expect(board.errors).toEqual([]);
  });
}

test.describe("with movement", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("one press too many doesn't stop the view on its way to a page", async ({ page }) => {
    const board = await still(page, () => openApp(page));
    const wideNow = async (): Promise<number> => (await board.where("High scores")).wide;
    const [far, at] = [await wideNow(), await board.spot("High scores", 0.55, 0.13)];
    await board.press(at);
    await board.press(at);
    // By now the view is on its way.
    const wide = await wideNow();
    expect([wide > far * 1.5, wide < DESK.width * 0.7], `${wide}`).toEqual([true, true]);
    await board.press(at);
    await board.pass?.(2000);
    expect(await wideNow()).toBeGreaterThan(DESK.width * 0.75);
    await isPicked(board, "High scores");
    await expect(page.getByRole("textbox")).toHaveCount(0);
    // A bit later, a press there is one for the board again.
    await board.press(at);
    await expect(board.part("bar").getByRole("button", { name: /^Name: / })).toHaveCount(1);
    await expect(board.button("Name: High scores")).toHaveCount(0);
    expect(board.errors).toEqual([]);
  });
});

test("typing finds a page, and Enter goes to it", async ({ page }) => {
  const board = await openApp(page);
  await board.button("Pages").click();
  const field = page.getByRole("textbox", { name: "Find a page" });
  await expect(field).toBeFocused();
  await page.keyboard.type("SCO");
  expect(await listed(board)).toEqual([
    ...["4 The game", "High scores", "High scores phone", "Discord", "Discord phone"],
  ]);
  // These keys are for the letters, and not for the board.
  await page.keyboard.press("Control+z");
  await field.fill("nothing like that");
  expect(await listed(board)).toEqual(["No page is called that."]);
  await page.keyboard.press("Enter");
  await expect(field).toBeFocused();
  await field.fill("sco");
  await page.keyboard.press("Enter");
  expect((await board.where("High scores")).wide).toBeGreaterThan(960);
  await isPicked(board, "High scores");
  // It was one key for one thing. Nobody types the name of the page now.
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(board.bar("Selected")).toBeHidden();
  expect(board.errors).toEqual([]);
});

/** Where something lies in the window. */
async function boxOf(one: Locator) {
  const { x, y, width, height } = (await one.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  return { x, y, width, right: x + width, bottom: y + height };
}
for (const { width, height } of [DESK, PHONE]) {
  test(`a long name in the list ends with dots, and cuts off no other one: ${width} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const long = "They say who somebody is";
    const names = ["Frame", "Frame phone", long, "Not found phone"];
    const pages = names.map((name) => `${name}: screen, 390 x 844\n`);
    const board = await Board.with(page, pages.join("\n"));
    await board.button("Pages").click();
    const list = await boxOf(board.panel);
    for (const name of names) {
      const lies = await boxOf(board.button(name));
      expect([lies.x >= list.x, lies.right <= list.right], name).toEqual([true, true]);
      // Whoever wants to read all of it stays there with the mouse.
      await expect(board.button(name)).toHaveAttribute("title", name);
      const words = board.button(name).locator("span");
      await expect(words).toHaveCSS("text-overflow", "ellipsis");
      const isWhole = await words.evaluate((one) => one.scrollWidth <= one.clientWidth);
      expect(isWhole, name).toBe(name !== long);
    }
    // Both columns are as wide, whatever the pages are called. Also without a heading in between, the field has a
    // row of its own, so that a page lies next to its phone.
    const field = await boxOf(page.getByRole("textbox", { name: "Find a page" }));
    expect(field.width).toBeGreaterThan(list.width * 0.9);
    let top = field.bottom;
    for (const [at, phone] of [
      ["Frame", "Frame phone"],
      [long, "Not found phone"],
    ] as const) {
      const [one, other] = [await boxOf(board.button(at)), await boxOf(board.button(phone))];
      expect(one.y).toBeGreaterThanOrEqual(top);
      expect([other.y, other.x >= one.right]).toEqual([one.y, true]);
      expect(other.width).toBeCloseTo(one.width, 1);
      top = one.bottom;
    }
  });
}

test("with the keyboard alone one opens the list, goes through it, and closes it again", async ({
  page,
}) => {
  const board = await openApp(page);
  const field = page.getByRole("textbox", { name: "Find a page" });
  // With Tab one comes to the bar, and from there the arrows go along it.
  await board.button("Redo").focus();
  await page.keyboard.press("ArrowRight");
  await expect(board.button("Pages")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(field).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(board.button("Pages")).toBeFocused();
  await page.keyboard.press("Enter");
  // Down and up in the two columns, over the headings between the rows.
  const at = async (key: string, name: string): Promise<void> => {
    await page.keyboard.press(key);
    await expect(board.button(name)).toBeFocused();
  };
  await at("ArrowDown", "Landing");
  await at("ArrowRight", "Landing phone");
  await at("ArrowDown", "Sign in phone");
  await at("ArrowLeft", "Sign in");
  for (const name of ["Signing in", "Sign in required", "Not found", "Your chats", "One chat"]) {
    await at("ArrowDown", name);
  }
  await at("ArrowUp", "Your chats");
  // Whoever types a letter there goes on in the field.
  await page.keyboard.type("acc");
  await expect(field).toHaveValue("acc");
  await at("ArrowDown", "Account");
  await page.keyboard.press("ArrowUp");
  await expect(field).toBeFocused();
  await at("ArrowDown", "Account");
  await page.keyboard.press("Enter");
  expect((await board.where("Account")).wide).toBeGreaterThan(960);
  await isPicked(board, "Account");

  // Now the board has the focus, and there's a key for it, whatever is selected.
  await page.keyboard.press("Control+k");
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("");
  expect(await listed(board)).toHaveLength(36);
  await page.keyboard.press("Escape");
  await expect(board.panel).toHaveCount(0);
  await page.keyboard.press("Home");
  expect((await board.where("Account")).wide).toBeLessThan(200);
  await page.keyboard.press("Meta+k");
  await page.keyboard.type("chat phone");
  await page.keyboard.press("Enter");
  await isPicked(board, "One chat phone");
  expect(board.errors).toEqual([]);
});

test("with three pages there is nothing to find, and the key belongs to the browser", async ({
  page,
}) => {
  const three = ["One", "Two", "Three"].map((name) => `${name}: screen, 390 x 844\n`).join("\n");
  const board = await Board.with(page, three);
  await expect(board.button("Pages")).toHaveCount(0);
  await board.press([20, 20]);
  // The page listens before the key comes, however quick that is.
  await page.evaluate(() => {
    const isTaken = new Promise<boolean>((then) => {
      window.addEventListener("keydown", ({ key, defaultPrevented }) => {
        if (key === "k") {
          then(defaultPrevented);
        }
      });
    });
    Object.assign(window, { isTaken });
  });
  await page.keyboard.press("Control+k");
  const isTaken = await page.evaluate(
    () => (window as unknown as { isTaken: Promise<boolean> }).isTaken,
  );
  expect(isTaken).toBe(false);
  // The fourth one brings it. Nothing that somebody presses twice in a row moves for it.
  const all = ["Further away", "Nearer", "Undo", "Redo", "Whole board"];
  const stand = (): Promise<readonly number[]> =>
    Promise.all(all.map(async (name) => (await board.button(name).boundingBox())?.x ?? 0));
  const before = await stand();
  await board.choose("Page");
  await board.press([640, 700]);
  await expect(board.button("Pages")).toBeVisible();
  expect(await stand()).toEqual(before);
});

test("a name goes on over the free room beside its page, and a hand takes the page there", async ({
  page,
}) => {
  const board = await openApp(page);
  const { x, y, wide } = await board.where("One chat phone");
  expect(wide).toBeLessThan(60);
  await board.press([x + 80, y - 14]);
  await isPicked(board, "One chat phone");
  // Up to the next page there isn't so much, and there it's the name of that one.
  await board.press([(await board.where("Sign in")).x + 6, y - 14 - (await rowGap(board))]);
  await isPicked(board, "Sign in");
  expect(board.errors).toEqual([]);
});
/** How far a row is from the next one, in the window. */
const rowGap = async (board: Board): Promise<number> =>
  (await board.where("Your chats")).y - (await board.where("Landing")).y;

test("a heading changes right where one reads it from afar", async ({ page }) => {
  const board = await openApp(page);
  const [heading = "", [first = ""] = []] = ROWS[1] ?? [];
  const { x, y } = await board.where(first);
  // At its real size, it begins further to the right, and it would be too small to read.
  const at = [x - 45, y + 9] as const;
  await board.press(at);
  await board.press(at);
  const field = page.getByRole("textbox", { name: "Sentence" });
  await expect(field).toHaveValue(heading);
  const lies = await field.boundingBox();
  expect(lies?.y ?? 0).toBeLessThan(at[1]);
  expect(lies?.x ?? 0).toBeLessThan(at[0]);
  expect(lies?.x ?? 0).toBeGreaterThan(at[0] - 90);
  await field.fill("2 Talks");
  await page.keyboard.press("Enter");
  expect((await board.kept()).says).toContain("2 Talks");
  await board.press([20, 20]);
  await board.button("Pages").click();
  expect(await listed(board)).toContain("2 Talks");
  expect(board.errors).toEqual([]);
});

test("whoever may only look finds a page, too, and goes there from afar", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 760 });
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => `Page ${k}: screen, 1280 x 800\n`);
  const ada = await still(page, async () => (await Board.together(page, all.join("\n")))[0]);
  await page.evaluate(() => {
    const { seats } = window as unknown as { seats: { let: (canDraw: boolean) => void }[] };
    seats[0]?.let(false);
  });
  await ada.pass?.(200);
  expect(await ada.names("Tools")).toEqual(["Hand", "Select", "Try"]);
  expect((await ada.names("Board")).slice(-3)).toEqual(["Whole board", "Pages", "Menu"]);
  const afar = await ada.where("Page 4");
  await ada.button("Pages").click();
  await page.keyboard.type("4");
  await page.keyboard.press("Enter");
  const near = await ada.where("Page 4");
  expect(near.wide).toBeGreaterThan(afar.wide * 2);
  await ada.button("Whole board").click();
  const at = await ada.spot("Page 2", 0.5, 0.5);
  await ada.press(at);
  await ada.press(at);
  expect((await ada.where("Page 2")).wide).toBeCloseTo(near.wide, 0);
  await expect(page.getByRole("textbox")).toHaveCount(0);
  expect(ada.errors).toEqual([]);
});

test("from very far away no name lies on the page above it", async ({ page, browserName }) => {
  const board = await openApp(page, "finger", browserName);
  await board.button("Whole board").click();
  for (const [name, below] of [
    ["Landing", "Your chats"],
    ["Profile", "Game"],
  ] as const) {
    const upper = await board.where(name);
    const lower = await board.where(below);
    // There is less room between them than a name takes.
    expect(lower.y - upper.y - upper.high).toBeLessThan(24);
    await board.press([upper.x + upper.wide / 2, upper.y + upper.high - 2]);
    await isPicked(board, name);
    // Between the two, it's the nearer one.
    await board.press([lower.x + lower.wide / 2, lower.y - 1]);
    await isPicked(board, below);
  }
  expect(board.errors).toEqual([]);
});

test("a phone begins with the first heading and its page, and a desk with everything", async ({
  page,
  browserName,
}) => {
  const board = await openApp(page, "finger", browserName);
  const first = await board.where("Landing");
  expect(first.wide).toBeGreaterThan(200);
  expect([first.y > 0, first.x + first.wide < PHONE.width]).toEqual([true, true]);
  await board.press([first.x - 40, first.y + 9]);
  await isPicked(board, "1 The way in");
  // The next rows are in sight as well.
  expect((await board.where("Profile")).y).toBeLessThan(PHONE.height / 2 + 200);

  const desk = await openApp(page);
  for (const name of NAMES) {
    const { x, y, wide, high } = await desk.where(name);
    expect([x > 0, y > 0, x + wide < DESK.width, y + high < DESK.height]).toEqual(
      Array(4).fill(true),
    );
  }
});

test("with one thumb to a page and back, and the list stays above the keyboard", async ({
  browser,
  browserName,
  baseURL,
}) => {
  test.skip(browserName === "firefox", "Playwright has no phone with Firefox");
  const context = await browser.newContext({
    ...{ viewport: PHONE, hasTouch: true, isMobile: true, reducedMotion: "reduce" },
    ...(baseURL && { baseURL }),
  });
  const page = await context.newPage();
  const cover = await keyboardOf(page);
  const { text, beside } = appInRows();
  const board = await Board.with(page, text, beside.places, false, beside);
  await board.tap(board.button("Pages"));
  const field = page.getByRole("textbox", { name: "Find a page" });
  // Its keyboard would lie over the list, so it only comes when somebody wants to type.
  await expect(field).not.toBeFocused();
  const row = await board.button("Landing").boundingBox();
  expect(row?.height).toBeGreaterThanOrEqual(44);

  await board.tap(field);
  await expect(field).toBeFocused();
  await cover(330);
  await board.rest();
  await field.fill("sco");
  const [bar, list] = [await board.bar("Board").boundingBox(), await board.panel.boundingBox()];
  expect((bar?.y ?? 0) + (bar?.height ?? 0)).toBeLessThan(450);
  expect((list?.y ?? 0) + (list?.height ?? 0)).toBeLessThan(bar?.y ?? 0);
  expect(list?.y).toBeGreaterThanOrEqual(8);

  await board.tap(board.button("High scores"));
  await cover(0);
  await isPicked(board, "High scores");
  expect((await board.where("High scores")).wide).toBeGreaterThan(300);
  expect((await board.bar("Tools").boundingBox())?.y).toBeGreaterThan(700);
  await board.tap(board.button("Whole board"));
  expect((await board.where("High scores")).wide).toBeLessThan(60);
  await expect(board.button("Pages")).toBeVisible();
  expect(board.errors).toEqual([]);
  await context.close();
});
