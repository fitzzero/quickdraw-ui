// Walking through a drawing on a board: with keys alone, with a mouse, with a finger, and in windows of all sizes. One walks
// through where a message goes, in nine steps.
import { expect, type Locator, type Page, test } from "playwright/test";
import { WALK } from "../demo/board/walk";
import { bones } from "#skin/bones";
import { css } from "#twin/color";
import { tintOf } from "#web/board/tint";
import { Board, middleOf, openDrawn } from "./board";
import { countIn, type Counts, now, PICTURE } from "./counts";
import { findColor, photoOf } from "./pictures";
import { enter, nothingFor } from "./waits";

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
}
type Lab = Window & {
  readonly board: {
    readonly where: (at: string) => Rect | undefined;
    readonly walk: (step?: number) => void;
  };
};
const BEGIN = "Walk through it, 9 steps";
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: { width: 1280, height: 800 } });

const start = (page: Page): Locator => page.getByRole("button", { name: BEGIN });
/** "3 of 9", or the way back to that step. */
const count = (page: Page): Locator => page.locator(".walk .count");
const words = (page: Page): Locator => page.locator(".walk .now");
/** What a screen reader says at a step. */
const heard = (page: Page): Locator => page.getByRole("status").filter({ hasText: / of 9/ });
const press = (page: Page, name: string): Promise<void> =>
  page.getByRole("region", { name: "Steps" }).getByRole("button", { name, exact: true }).click();
/** The board as somebody finds it, or at a step. */
async function open(page: Page, step?: number): Promise<void> {
  await page.goto(`/board/index.html?walk${step === undefined ? "" : `&step=${step}`}`);
  await (step === undefined
    ? expect(start(page)).toBeVisible()
    : expect(count(page)).toHaveText(`${step} of 9`));
}
/** Two pictures later, everything is there. */
const rest = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise((then) => {
        requestAnimationFrame(() => requestAnimationFrame(() => then()));
      }),
  );
/** Where one sees this now. What isn't there is nowhere. */
async function where(page: Page, at: string): Promise<Rect | undefined> {
  await rest(page);
  return page.evaluate((path) => (window as unknown as Lab).board.where(path), at);
}
/** Whoever clicks on a box sees it. So the view has arrived by then. */
async function clickOn(page: Page, at: string): Promise<void> {
  await rest(page);
  await page.mouse.click(...(await middleOf(page, at)));
}
const walk = (page: Page, step?: number): Promise<void> =>
  page.evaluate((to) => (window as unknown as Lab).board.walk(to), step);
/** Somebody doesn't let go of this key, and the keyboard says it again and again. */
async function hold(page: Page, key: string): Promise<void> {
  for (let k = 0; k < 4; k++) {
    await page.keyboard.down(key);
  }
  await page.keyboard.up(key);
}

test("keys alone go through a drawing, back, and to the board again", async ({ page }) => {
  await open(page);
  await enter(start(page));
  await expect(count(page)).toHaveText("1 of 9");
  await expect(words(page)).toHaveText(/^Ada and Ben have the same chat open/);
  // Whoever hears it hears the same, and later also what has come.
  await expect(heard(page)).toHaveText(/^1 of 9. Ada and Ben have .* on their own phone.$/);
  // Nothing else is around the board.
  await expect(page.getByRole("toolbar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Threads" })).toHaveCount(0);
  // Those of a clicker for talks are among them.
  for (const [k, key] of ["ArrowRight", "PageDown", " ", "Enter", "ArrowDown"].entries()) {
    await page.keyboard.press(key);
    await expect(count(page), key).toHaveText(`${k + 2} of 9`);
  }
  await expect(heard(page)).toHaveText(/^6 of 9. The server writes .* Now there: Database.$/);
  for (const [k, key] of ["ArrowLeft", "PageUp", "Shift+ ", "Backspace", "ArrowUp"].entries()) {
    await page.keyboard.press(key);
    await expect(count(page), key).toHaveText(`${5 - k} of 9`);
  }
  await page.keyboard.press("ArrowLeft");
  await expect(count(page)).toHaveText("1 of 9");
  // Whoever holds one down doesn't fly by everything.
  await hold(page, "ArrowRight");
  await expect(count(page)).toHaveText("2 of 9");
  await page.keyboard.press("End");
  await page.keyboard.down("Shift");
  await hold(page, " ");
  await page.keyboard.up("Shift");
  await expect(count(page)).toHaveText("8 of 9");
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowRight");
  await expect(count(page)).toHaveText("9 of 9");
  await page.keyboard.press("Home");
  await expect(count(page)).toHaveText("1 of 9");
  // The keys of the board rest: those of its tools, its threads and all of its keys.
  for (const key of ["p", "/", "?", "g", "Delete", "Control+a"]) {
    await page.keyboard.press(key);
  }
  await expect(count(page)).toHaveText("1 of 9");
  await expect(page.getByRole("toolbar")).toHaveCount(0);
  const lists = page.locator(".threads, .all-keys, .choose");
  await expect(lists.filter({ visible: true })).toHaveCount(0);
  // With Tab one gets to the buttons, and there Enter presses them. The arrows still go on.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Back", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(count(page)).toHaveText("2 of 9");
  await page.keyboard.press("ArrowRight");
  await expect(count(page)).toHaveText("3 of 9");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("toolbar", { name: "Tools" })).toBeVisible();
  await expect(count(page)).toBeHidden();
  // The board has its keys again.
  await page.keyboard.press("h");
  await expect(page.getByRole("button", { name: "Hand", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // And the walk goes on where it was.
  await start(page).click();
  await expect(count(page)).toHaveText("3 of 9");
});

test("a click anywhere goes on, and no other button of the mouse does", async ({ page }) => {
  await open(page);
  await start(page).click();
  await page.mouse.click(640, 300);
  await expect(count(page)).toHaveText("2 of 9");
  // On a box as well. Nothing gets selected by that.
  await clickOn(page, "Ada.Write.Send");
  await expect(count(page)).toHaveText("3 of 9");
  await page.mouse.click(640, 300, { button: "right" });
  await page.mouse.click(640, 300, { button: "middle" });
  await rest(page);
  await expect(count(page)).toHaveText("3 of 9");
  await expect(page.locator(".popup")).toBeHidden();
  await press(page, "Next");
  await expect(count(page)).toHaveText("4 of 9");
  await press(page, "Back");
  await expect(count(page)).toHaveText("3 of 9");
  await press(page, "Close");
  await expect(page.getByRole("toolbar", { name: "Selected" })).toHaveCount(0);
  await expect(page.getByRole("toolbar", { name: "Board" })).toBeVisible();
});

test("a pull and the wheel look around, and one press goes back to the step", async ({ page }) => {
  await open(page, 2);
  const at = "Ada.Write";
  const there = await where(page, at);
  await page.mouse.move(640, 300);
  await page.mouse.down();
  await page.mouse.move(500, 250, { steps: 4 });
  await page.mouse.up();
  await expect(count(page)).toHaveText("Back to step 2");
  expect((await where(page, at))?.x).toBeLessThan((there?.x ?? 0) - 100);
  await count(page).click();
  await expect(count(page)).toHaveText("2 of 9");
  expect(await where(page, at)).toEqual(there);
  await page.mouse.move(640, 300);
  await page.mouse.wheel(0, 200);
  await expect(count(page)).toHaveText("Back to step 2");
  // Whoever goes on from there gets to the next one, and that's a step like any other.
  await page.keyboard.press("ArrowRight");
  await expect(count(page)).toHaveText("3 of 9");
  await page.keyboard.press("ArrowLeft");
  expect(await where(page, at)).toEqual(there);
});

test("a finger goes on with a tap, both ways with a swipe, and looks around with a second one", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger.");
  const context = await browser.newContext({
    ...{ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await open(page, 1);
  const hand = await Board.join(page);
  await hand.press([200, 300]);
  await expect(count(page)).toHaveText("2 of 9");
  const there = await where(page, "Ada");
  await hand.pull([300, 300], [180, 310]);
  await expect(count(page)).toHaveText("3 of 9");
  await hand.pull([120, 300], [260, 290]);
  await expect(count(page)).toHaveText("2 of 9");
  // A short one is only a look, and one sees that.
  await hand.down([200, 300]);
  await hand.move([200, 300], [170, 300], 12);
  expect((await where(page, "Ada"))?.x).toBeLessThan(there?.x ?? 0);
  // Whoever takes so long for it means no swipe.
  await nothingFor(page, 200);
  await hand.up();
  await expect(count(page)).toHaveText("2 of 9");
  expect(await where(page, "Ada")).toEqual(there);
  // On the words, a finger does the same.
  const { x = 0, y = 0, height = 0 } = (await words(page).boundingBox()) ?? {};
  await hand.press([x + 100, y + height / 2]);
  await expect(count(page)).toHaveText("3 of 9");
  await hand.pull([x + 60, y + height / 2], [x + 200, y + height / 2]);
  await expect(count(page)).toHaveText("2 of 9");
  await hand.fingers([[150, 200]], "touchStart");
  const [first, second] = [[150, 200] as const, [250, 400] as const];
  await hand.fingers([first, second], "touchStart");
  const [apart, further] = [[120, 150] as const, [280, 450] as const];
  await hand.fingers([apart, further], "touchMove");
  await hand.fingers([], "touchEnd");
  await expect(count(page)).toHaveText("Back to step 2");
  expect((await where(page, "Ada"))?.wide).toBeGreaterThan((there?.wide ?? 0) * 1.2);
  await context.close();
});

test("what a later step brings isn't there yet, and nothing else moves for it", async ({
  page,
}) => {
  await open(page, 2);
  const isThere = async (at: string): Promise<boolean> => (await where(page, at)) !== undefined;
  const NEW = "Ada.Ada's list.New";
  expect(await isThere(NEW)).toBe(false);
  expect(await isThere("Server")).toBe(false);
  await walk(page, 3);
  const before = await where(page, "Ada.Ada's list.Answer");
  expect(await isThere(NEW)).toBe(true);
  await walk(page, 2);
  await walk(page, 3);
  expect(await where(page, "Ada.Ada's list.Answer")).toEqual(before);
  await walk(page, 4);
  expect([await isThere("Server.Door"), await isThere("Server.Database")]).toEqual([true, false]);
  // What lies on top is only there for its own step. Before that, not even its tab above the page is.
  expect(await isThere("Ada.No connection")).toBe(false);
  await walk(page, 5);
  expect(await isThere("Ada.No connection")).toBe(true);
  await walk(page, 6);
  expect(await isThere("Ada.No connection")).toBe(false);
  await walk(page);
  expect(await isThere("Ben.Ben's list.Arrived")).toBe(true);
});

test("one's own tool and threads are back after that, and what one types isn't lost", async ({
  page,
}) => {
  await open(page);
  await page.keyboard.press("h");
  await page.getByRole("button", { name: "Threads" }).click();
  const threads = page.getByRole("complementary", { name: "Threads" });
  await threads.getByRole("textbox").fill("Not sent yet");
  await start(page).click();
  await expect(threads).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await expect(count(page)).toHaveText("2 of 9");
  await page.keyboard.press("Escape");
  await expect(threads.getByRole("textbox")).toHaveValue("Not sent yet");
  await expect(page.getByRole("button", { name: "Hand", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // Somebody types a name when the app goes to a step. They mean what they have typed.
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.keyboard.press("v");
  await page.getByRole("button", { name: "Whole board" }).click();
  await clickOn(page, "Server.Door");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Gate");
  await walk(page, 4);
  await expect(count(page)).toHaveText("4 of 9");
  expect(await where(page, "Server.Gate")).toBeDefined();
});

test("a board opens at a step, and the app hears where somebody is", async ({ page }) => {
  await open(page, 4);
  await expect(words(page)).toHaveText(/^It goes to the server/);
  // The keys are for the walk right away.
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/step=5/);
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(/step/);
  await walk(page, 2.7);
  await expect(count(page)).toHaveText("2 of 9");
  await walk(page, 100);
  await expect(page).toHaveURL(/step=9/);
  await walk(page, 0);
  await expect(start(page)).toBeVisible();
  // Whoever types somewhere in the app goes on with that.
  await page.evaluate(() => {
    const field = document.createElement("input");
    field.style.cssText = "position:fixed;top:0;left:0;z-index:1";
    document.body.append(field);
    field.focus();
  });
  await walk(page, 3);
  await page.keyboard.type("Hello there");
  await expect(page.locator("body > input")).toHaveValue("Hello there");
  await expect(count(page)).toHaveText("3 of 9");
  // A step that isn't one is none.
  await page.goto("/board/index.html?walk&step=x");
  await expect(start(page)).toBeVisible();
});

/** The colors of the ring and of an arrow, as the pixels have them. */
const [RING, ARROW] = (({ hand, arrows }) => [css(hand), css(arrows)] as const)(
  tintOf(bones, false),
);
/** Where one sees a box right now, on a page whose clock stands still. */
const seenAt = (page: Page, at: string): Promise<Rect> =>
  page.evaluate((path) => (window as unknown as Lab).board.where(path) as Rect, at);
/** So much of this color there is in a part of the window, from corner to corner. */
async function colored(page: Page, color: string, part: Rect): ReturnType<typeof findColor> {
  const { x, y, wide: width, high: height } = part;
  return findColor(page, await photoOf(page, { clip: { x, y, width, height } }), color);
}

test("a ring stands around the box that a step looks at, and an arrow draws itself", async ({
  page,
}) => {
  await page.clock.install({ time: 0 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, 1);
  await page.clock.pauseAt(60_000);
  await page.clock.runFor(2000);
  const ringOf = async (at: string): Promise<readonly number[]> => {
    const { x, y, wide, high } = await seenAt(page, at);
    const [left, top] = [Math.floor(x) - 20, Math.floor(y) - 20];
    const part = { x: left, y: top, wide: Math.ceil(wide) + 40, high: Math.ceil(high) + 40 };
    const ring = await colored(page, RING, part);
    // So far it stands away from each edge of the box.
    return [
      ...[x - left - ring.x, y - top - ring.y],
      ...[ring.x + ring.wide + left - x - wide, ring.y + ring.high + top - y - high],
    ];
  };
  for (const [step, at] of [
    [2, "Ada.Write"],
    [4, "Server.Door"],
  ] as const) {
    await walk(page, step);
    await page.clock.runFor(3000);
    for (const away of await ringOf(at)) {
      expect(Math.abs(away - 5), at).toBeLessThan(1.5);
    }
  }
  /** How high it is, beside Ben's phone. Between that and the server there is nothing but this arrow. */
  const arrow = async (): Promise<number> => {
    const [server, ben] = [await seenAt(page, "Server"), await seenAt(page, "Ben")];
    const [left, top] = [Math.ceil(server.x + server.wide) + 6, Math.ceil(ben.y)];
    const part = { x: left, y: top, wide: Math.floor(ben.x) - 6 - left, high: 420 };
    return Math.max(0, (await colored(page, ARROW, part)).high) / ben.high;
  };
  await walk(page, 6);
  await page.clock.runFor(3000);
  await page.keyboard.press("ArrowRight");
  // First the view gets there, and the box opens where it begins.
  await page.clock.runFor(480);
  const first = await arrow();
  const shares: number[] = [];
  for (let k = 0; k < 20; k++) {
    await page.clock.runFor(30);
    shares.push(await arrow());
  }
  await page.clock.runFor(2000);
  const all = await arrow();
  expect([first, all]).toEqual([0, expect.closeTo(0.27, 1)]);
  // One sees it on its way, in several pictures, and each time there is more of it.
  const half = shares.filter((share) => share > 0 && share < all * 0.9);
  expect(half.length).toBeGreaterThan(3);
  expect(half).toEqual([...half].sort((one, two) => one - two));
});

test("a step costs nothing at rest, and with less motion it's one picture", async ({ page }) => {
  // The painter makes letters for a few milliseconds in each picture. With a clock that stands still, that's always enough,
  // and the numbers are the same on every machine.
  await page.clock.install({ time: 0 });
  await countIn(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, 1);
  await page.clock.pauseAt(60_000);
  await page.clock.runFor(2000);
  const costOf = async (key?: string): Promise<Partial<Counts>> => {
    const before = await now(page);
    await (key && page.keyboard.press(key));
    await page.clock.runFor(2000);
    const { pictures, frames } = await now(page);
    return { pictures: pictures - before.pictures, frames: frames - before.frames };
  };
  // It flies there, and then it rests.
  expect((await costOf("ArrowRight")).pictures).toBeGreaterThan(10);
  expect(await costOf()).toEqual({ pictures: 0, frames: 0 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await costOf("Home");
  // It goes far, a box is new, a dialog opens, and an arrow comes. All of that is one picture each time.
  for (let step = 2; step <= 9; step++) {
    expect(await costOf("ArrowRight"), `${step}`).toEqual(PICTURE);
  }
  expect(await costOf("Home")).toEqual(PICTURE);
  expect(await costOf()).toEqual({ pictures: 0, frames: 0 });
});

const WINDOWS = {
  ...{ desk: [1280, 800], "large desk": [1920, 1080], "small desk": [900, 600] },
  ...{ phone: [390, 844], "small phone": [360, 640], "narrow phone": [320, 568] },
  "phone on its side": [844, 390],
} as const;
const isOver = (one: Rect, two: Rect): boolean =>
  one.x < two.x + two.wide &&
  two.x < one.x + one.wide &&
  one.y < two.y + two.high &&
  two.y < one.y + one.high;
/** What stands over the board: the words with their buttons, and on a desk the die. */
async function around(page: Page): Promise<readonly Rect[]> {
  const boxes = [".walk", ".die"].map((part) => page.locator(part).boundingBox());
  return (await Promise.all(boxes)).flatMap((box) =>
    box ? [{ x: box.x, y: box.y, wide: box.width, high: box.height }] : [],
  );
}
/** The names of all that this step is about. */
function aboutAt(k: number): readonly string[] {
  const { shows = [], looks = shows } = WALK.beside?.notes?.[k]?.step ?? {};
  // At first, the server isn't there yet.
  const pages = k === 0 ? ["Ada", "Ben"] : ["Ada", "Server", "Ben"];
  return looks.includes("") ? pages : looks.filter((one) => !one.includes(" -> "));
}
for (const [name, [wide, high]] of Object.entries(WINDOWS)) {
  test(`the words cover nothing that a step is about, on a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: wide, height: high });
    await open(page, 1);
    const isIn = (one: Rect): boolean =>
      one.x >= 0 && one.y >= 0 && one.x + one.wide <= wide && one.y + one.high <= high;
    const [box, ...others] = await around(page);
    expect(box && isIn(box)).toBe(true);
    expect(others.some((one) => box && isOver(box, one))).toBe(false);
    for (let k = 0; k < 9; k++) {
      await walk(page, k + 1);
      await expect(count(page)).toHaveText(`${k + 1} of 9`);
      const all = await around(page);
      // Nothing of that jumps from step to step.
      expect(all).toEqual([box, ...others]);
      for (const at of aboutAt(k)) {
        const seen = (await where(page, at)) as Rect;
        const isFree = seen && isIn(seen) && !all.some((one) => isOver(one, seen));
        expect(isFree, `${at} at step ${k + 1}: ${JSON.stringify([seen, all])}`).toBe(true);
      }
    }
  });
}

test("on a phone on its side, the tools are free until a walk begins, and its words stand beside the buttons", async ({
  page,
}) => {
  const [width, height] = WINDOWS["phone on its side"];
  await page.setViewportSize({ width, height });
  await open(page);
  const bar = page.getByRole("region", { name: "Steps" });
  const tool = (name: string): Locator => page.getByRole("button", { name, exact: true });
  await expect(bar).toHaveCount(0);
  // Nothing else that is hidden shows there either.
  await expect(page.locator(".board [hidden]").filter({ visible: true })).toHaveCount(0);
  // A click only gets to a tool that nothing covers.
  await tool("Hand").click();
  await expect(tool("Hand")).toHaveAttribute("aria-pressed", "true");
  await start(page).click();
  await expect(bar).toBeVisible();
  const told = await page.locator(".walk .told").boundingBox();
  const turns = await page.locator(".walk .turns").boundingBox();
  if (!told || !turns) {
    throw new Error("The bar has no words or no buttons.");
  }
  expect(told.width).toBeGreaterThan(0);
  expect(told.x + told.width).toBeLessThanOrEqual(turns.x);
  expect(Math.abs(told.y + told.height / 2 - turns.y - turns.height / 2)).toBeLessThan(1);
  // After the walk, the tools are free again.
  await press(page, "Close");
  await expect(bar).toHaveCount(0);
  await tool("Select").click();
  await expect(tool("Select")).toHaveAttribute("aria-pressed", "true");
});

test("long words leave more than half of the window to the drawing", async ({ page }) => {
  const says = "This is where it all begins, and there is a lot to say about it. ".repeat(20);
  const notes = [
    { id: "1", says, step: { n: 1, looks: ["Page"] } },
    { id: "2", says: `Now it goes on. ${says}`, step: { n: 2 } },
    { id: "3", says: "A few words.", step: { n: 3 } },
  ];
  await openDrawn(page, "Page: screen, 390 x 844\n  Card: 200 high\n", { notes });
  await page.setViewportSize({ width: 390, height: 780 });
  await page.getByRole("button", { name: "Walk through it, 3 steps" }).click();
  const { y = 0 } = (await page.locator(".walk").boundingBox()) ?? {};
  expect(y).toBeGreaterThan(780 / 2);
  const { y: top = 0, wide = 0, high = 0 } = (await where(page, "Page")) ?? {};
  expect([top > 0, top + high <= y, wide > 100]).toEqual([true, true, true]);
  // One can read all of them.
  const roll = (): Promise<number> =>
    words(page).evaluate((one) => {
      one.scrollTop = 1e6;
      return one.scrollTop;
    });
  expect(await roll()).toBeGreaterThan(300);
  // Those of the next step begin with their first line again.
  await page.keyboard.press("ArrowRight");
  await expect(words(page)).toHaveText(/^Now it goes on/);
  expect(await words(page).evaluate((one) => one.scrollTop)).toBe(0);
  expect(await roll()).toBeGreaterThan(300);
  // And few of them have nothing to roll.
  await page.keyboard.press("ArrowRight");
  await expect(words(page)).toHaveText("A few words.");
  expect(await roll()).toBe(0);
});
