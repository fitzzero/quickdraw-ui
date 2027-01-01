// The tools of a board: each of them with a mouse and with a finger, by a click and by a pull, by its key and by its
// button, for one thing and for many.
import { expect, type Page, test } from "playwright/test";
import { Board, KEYS, type Tool } from "./board";
import { photoOf } from "./pictures";

type Point = readonly [x: number, y: number];
const DESK = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 780 };
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

const PAGE = `Page: screen, 390 x 844
  Head: 64 high
  List: 200 high
    First: 40 high
`;
/** What somebody has drawn since then, without its numbers. */
async function newIn(board: Board, before: string): Promise<string> {
  const lines = (await board.shape()).split("\n");
  return lines.filter((line) => line !== "" && !before.includes(line)).join("");
}
const picture = (page: Page): Promise<Buffer> =>
  photoOf(page, { style: ".tip, .bar { visibility: hidden }" });

/** What a click makes in the free room of a page, and what a pull does. Of some of them one types what they say. */
const MADE = [
  ["Box", "  Box: N x N, middle", "  Box: N x N, middle", false],
  ["Words", '  "Ask": text, middle', '  "Ask": text, N wide, middle', true],
  ["Button", '  "Ask": button, middle', '  "Ask": button, N wide, middle', true],
  ["Field", '  "Ask": field, middle', '  "Ask": field, N wide, middle', true],
  ["Picture", "  Ask: picture, N x N, middle", "  Ask: picture, N x N, middle", true],
  ["Choice", '  "Ask": choice, middle', '  "Ask": choice, N wide, middle', true],
  ["Link", '  "Ask": link, middle', '  "Ask": link, N wide, middle', true],
  ["Switch", '  "Ask": switch, middle', '  "Ask": switch, N wide, middle', true],
  // Nobody sees any words on it, so what one types there is its name.
  ["Slider", "  Ask: slider, middle", "  Ask: slider, N wide, middle", true],
  ["Title", '  "Ask": title, middle', '  "Ask": title, N wide, middle', true],
  ["3D model", "  Ask: 3D model, N x N, middle", "  Ask: 3D model, N x N, middle", true],
] as const;
/** What stands in the bar for it. In a drawing, words stand in quotes, and a name doesn't. */
const labelOf = (made: string): string => {
  const [says = ""] = made.trim().split(":");
  return says.startsWith('"') ? `Words: ${says.slice(1, -1)}` : `Name: ${says}`;
};
for (const [hand, by] of [
  ["mouse", "key"],
  ["mouse", "button"],
  ["finger", "button"],
] as const) {
  test(`each tool makes its thing, by a click and by a pull: ${hand}, by its ${by}`, async ({
    page,
    browserName,
  }) => {
    const isFinger = hand === "finger";
    test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test move a finger");
    await page.setViewportSize(isFinger ? PHONE : DESK);
    const board = await Board.with(page, PAGE, {}, isFinger);
    const [before, shape] = [await board.kept(), await board.shape()];
    for (const [tool, clicked, pulled, isTyped] of MADE) {
      if (by === "key" && !(tool in KEYS)) {
        // Whatever stands behind "More" has no key.
        continue;
      }
      for (const wanted of [clicked, pulled]) {
        await (by === "key" ? page.keyboard.press(KEYS[tool as Tool]) : board.pressTool(tool));
        await board.expectTool(tool);
        const from = await board.spot("Page", 0.5, 0.7);
        await (wanted === clicked && tool !== "Box"
          ? board.press(from)
          : board.pull([from[0] - 50, from[1] - 25], [from[0] + 50, from[1] + 25]));
        const field = page.getByRole("textbox");
        await expect(field).toHaveCount(isTyped ? 1 : 0);
        if (isTyped) {
          await expect(field).toBeFocused();
          await board.type("Ask");
        }
        expect(await newIn(board, shape), `${tool}`).toBe(wanted);
        // It's selected, and the tool has done its work.
        await board.expectTool("Select");
        await expect(board.button(labelOf(wanted))).toBeVisible();
        for (let k = 0; k < 2 && (await board.kept()).text !== before.text; k++) {
          await page.keyboard.press("Control+z");
        }
        expect(await board.kept()).toEqual(before);
      }
    }
    expect(board.errors).toEqual([]);
  });

  test(`beside the pages, there are pages, parts of a back end and sentences: ${hand}, by its ${by}`, async ({
    page,
    browserName,
  }) => {
    const isFinger = hand === "finger";
    test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test move a finger");
    const small = "Small: screen, 200 x 300\n";
    await page.setViewportSize(isFinger ? PHONE : DESK);
    const board = await Board.with(page, small, {}, isFinger);
    const { x, y, wide, high } = await board.where("Small");
    const before = await board.kept();
    const free: Point = isFinger ? [x + wide / 2, y - 70] : [x + wide + 150, y + 60];
    const choose = (tool: string): Promise<void> =>
      by === "key" && tool in KEYS
        ? page.keyboard.press(KEYS[tool as Tool])
        : board.pressTool(tool);
    for (const [tool, clicked, pulled] of [
      ["Page", "Page: screen, 200 x 300", "Page: screen, 1280 x 800"],
      ["Box", "Page: screen, 200 x 300", "Page: screen, 1280 x 800"],
      ["Service", "Service: service", "Service: service"],
    ] as const) {
      for (const wanted of [clicked, pulled]) {
        await choose(tool);
        const to: Point = [free[0] + 60, free[1] + 30];
        await (wanted === clicked ? board.press(free) : board.pull(free, to));
        const { text } = await board.kept();
        expect(text.replace(small, "").trim(), tool).toBe(wanted);
        await board.expectTool("Select");
        // It asks for its name, and without one it keeps this one.
        await expect(page.getByRole("textbox")).toBeFocused();
        await page.keyboard.press("Escape");
        await page.keyboard.press("Control+z");
        await page.keyboard.press("Home");
        expect(await board.kept()).toEqual(before);
      }
    }
    await choose("Words");
    await board.press(free);
    await board.type("An idea");
    expect((await board.kept()).says).toEqual(["An idea"]);
    await board.expectTool("Select");
    await page.keyboard.press("Control+z");
    // Anything else needs a page. Its tool stays, so one can still press on one.
    await choose("Button");
    await board.press(free);
    await expect(board.part("say")).toHaveText("Button: press on a page, that's where it goes.");
    await board.expectTool("Button");
    await board.press(await board.spot("Small", 0.5, high > 100 ? 0.4 : 0.5));
    await board.type("Go");
    expect(await board.shape()).toContain('"Go": button');
    expect(board.errors).toEqual([]);
  });
}

for (const hand of ["mouse", "finger"] as const) {
  test(`a page and a part of a back end ask what they are called, and a plain box doesn't: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const isFinger = hand === "finger";
    test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test move a finger");
    await page.setViewportSize(isFinger ? PHONE : DESK);
    const board = await Board.open(page, isFinger);
    const field = page.getByRole("textbox");
    const names = async (): Promise<readonly string[]> =>
      (await board.shape()).split("\n").flatMap((line) => /^\w[^:]*/.exec(line) ?? []);
    // Whoever types right away means its name, and no tool.
    await board.choose("Page");
    await board.pull([30, 100], [310, 560]);
    await expect(field).toBeFocused();
    await expect(field).toHaveAccessibleName("Page");
    await page.keyboard.type("Shop");
    expect(await names()).toEqual(["Page"]);
    await page.keyboard.press("Enter");
    expect(await names()).toEqual(["Shop"]);
    await board.expectTool("Select");
    // With Enter, with Escape, and with a press somewhere else, it keeps the name that it has.
    const free: Point = isFinger ? [381, 300] : [1200, 700];
    const leaves = [
      () => page.keyboard.press("Enter"),
      () => page.keyboard.press("Escape"),
      () => board.press(free),
    ];
    for (const leave of leaves) {
      await page.keyboard.press("Home");
      await board.rest();
      await board.choose("Page");
      await board.press(await board.spot("Shop", 0.5, 0.5));
      await expect(field).toBeFocused();
      await leave();
      await expect(field).toHaveCount(0);
      expect(await names()).toEqual(["Shop", "Page"]);
      await page.keyboard.press("Control+z");
      expect(await names()).toEqual(["Shop"]);
    }
    // A plain box: one often draws several of them in a row. But with this tool, there can be a page as well.
    await page.keyboard.press("Home");
    await board.rest();
    await board.draw("Box", await board.spot("Shop", 0.1, 0.1), await board.spot("Shop", 0.9, 0.3));
    await expect(field).toHaveCount(0);
    expect(await board.isShown("Shop.Box")).toBe(true);
    // A part of a back end, in a page and beside it.
    await board.pressTool("Database");
    await board.press(await board.spot("Shop", 0.5, 0.7));
    await expect(field).toHaveAccessibleName("Database");
    await board.type("Orders");
    expect(await board.shape()).toContain("  Orders: database");
    expect(board.errors).toEqual([]);
  });
}

for (const by of ["key", "button"] as const) {
  test(`a second press keeps a tool, a lock shows that, and a third one is enough of it: by its ${by}`, async ({
    page,
  }) => {
    const board = await Board.with(page, "Page: screen, 390 x 844\n");
    const choose = (tool: Tool): Promise<void> =>
      by === "key" ? page.keyboard.press(KEYS[tool]) : board.pressTool(tool);
    const lock = board.bar("Tools").locator("kbd svg");
    await choose("Box");
    await expect(lock).toHaveCount(0);
    await choose("Box");
    await board.expectTool("Box, kept");
    await expect(lock).toHaveCount(1);
    for (let k = 0; k < 10; k++) {
      const [from, to] = [0.04 + k * 0.09, 0.1 + k * 0.09];
      await board.pull(await board.spot("Page", 0.05, from), await board.spot("Page", 0.95, to));
      await board.expectTool("Box, kept");
    }
    expect((await board.kept()).text.match(/^ {2}Box/gm)).toHaveLength(10);
    await choose("Box");
    await board.expectTool("Select");
    await expect(lock).toHaveCount(0);
    // Also one after which somebody types. And another tool isn't kept because this one was.
    await choose("Button");
    await choose("Button");
    for (const words of ["Yes", "No"]) {
      await board.press(await board.spot("Page.Box", words === "Yes" ? 0.2 : 0.9));
      await board.type(words);
    }
    expect(await board.shape()).toMatch(/"Yes": button.*\n.*"No": button/);
    await board.expectTool("Button, kept");
    await choose("Box");
    await board.expectTool("Box");
    await page.keyboard.press("Escape");
    await board.expectTool("Select");
    // These two stay anyway.
    await choose("Hand");
    await choose("Hand");
    await board.expectTool("Hand");
    expect(board.errors).toEqual([]);
  });
}

test("a mouse that only moves shows where a click would put it, and there it goes", async ({
  page,
}) => {
  const board = await Board.with(page, PAGE);
  const [before, list] = [await board.kept(), await board.where("Page.List")];
  const [across] = await board.spot("Page");
  const free: Point = [40, 400];
  for (const [tool, name] of [
    ["Box", "Box"],
    ["Picture", "Picture"],
    ["Button", "Button"],
  ] as const) {
    await page.mouse.move(...free);
    const empty = await picture(page);
    await board.choose(tool);
    // Between the two boxes, the page opens a gap.
    await page.mouse.move(across, list.y - 3);
    const gapNow = async (): Promise<number> => (await board.where("Page.List")).y - list.y;
    // A slow machine looks for the place in more than one picture.
    await expect.poll(gapNow, { message: tool }).toBeGreaterThan(20);
    const gap = await gapNow();
    expect((await picture(page)).equals(empty)).toBe(false);
    expect(await board.kept()).toEqual(before);
    // It closes again once the mouse has gone.
    await page.mouse.move(...free);
    await expect.poll(gapNow).toBe(0);
    await page.mouse.move(across, list.y - 3);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press("Escape");
    await board.rest();
    expect(await gapNow(), tool).toBeCloseTo(gap, 0);
    const made = await board.where(`Page.${name}`);
    expect(made.y + made.high).toBeLessThanOrEqual(list.y + gap);
    await page.keyboard.press("Control+z");
    expect(await board.kept()).toEqual(before);
  }
  // Beside the page, one sees the outline of another one.
  const empty = await picture(page);
  await board.choose("Page");
  await page.mouse.move(free[0] + 100, free[1]);
  await board.rest();
  expect((await picture(page)).equals(empty)).toBe(false);
  // With "Select" again, nothing of that is left.
  await page.keyboard.press("Escape");
  await board.rest();
  await page.mouse.move(...free);
  await board.rest();
  expect((await picture(page)).equals(empty)).toBe(true);
  expect(board.errors).toEqual([]);
});

for (const hand of ["mouse", "finger"] as const) {
  test(`with "Select", a hand takes a box at once, whatever is in it, and never draws: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const isFinger = hand === "finger";
    test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test move a finger");
    await page.setViewportSize(isFinger ? PHONE : DESK);
    const board = await Board.with(page, PAGE, {}, isFinger);
    const before = await board.kept();
    // The list has a box in it, and a lot of room where one could draw another one.
    await board.pull(await board.spot("Page.List", 0.5, 0.7), await board.spot("Page", 0.5, 0.01));
    const { text } = await board.kept();
    expect(text).toBe(
      "Page: screen, 390 x 844\n  List: 200 high\n    First: 40 high\n  Head: 64 high\n",
    );
    await page.keyboard.press("Control+z");
    // On free ground, a finger pushes the board. A mouse draws a frame around several there, and the board stays.
    const [x, y] = [isFinger ? 12 : 60, 300];
    const first = await board.where("Page");
    await board.pull([x, y], [x + 30, y + 40]);
    const second = await board.where("Page");
    const by = isFinger ? [30, 40] : [0, 0];
    expect([second.x - first.x, second.y - first.y].map(Math.round)).toEqual(by);
    expect(await board.kept()).toEqual(before);
    // And on the free ground of a page it carries that, as long as there is room beside it.
    await board.pull(await board.spot("Page", 0.5, 0.8), await board.spot("Page", 0.6, 0.9));
    expect((await board.kept()).places["Page"]).not.toEqual(before.places["Page"]);
    expect((await board.kept()).text).toBe(before.text);
    expect(board.errors).toEqual([]);
  });
}

test("a finger pushes the board on the free ground of a page that fills the window", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  await page.setViewportSize(PHONE);
  const board = await Board.with(page, PAGE, {}, true);
  const fingers = (by: number): readonly Point[] => [
    [195 - by, 400],
    [195 + by, 400],
  ];
  await board.fingers(fingers(60), "touchStart");
  await board.fingers(fingers(100), "touchMove");
  await board.up();
  const [before, first] = [await board.kept(), await board.where("Page")];
  expect(first.wide).toBeGreaterThan(PHONE.width);
  const from = await board.spot("Page", 0.5, 0.6);
  await board.pull(from, [from[0] + 20, from[1] + 60]);
  const second = await board.where("Page");
  expect([second.x - first.x, second.y - first.y].map(Math.round)).toEqual([20, 60]);
  expect(await board.kept()).toEqual(before);
  // A box in there is still one to take.
  await board.pull(await board.spot("Page.Head"), await board.spot("Page.List", 0.5, 1.1));
  expect((await board.kept()).text).toMatch(/List: .*\n.*\n {2}Head: /);
  expect(board.errors).toEqual([]);
});

test("while somebody holds Space, a hand pushes the board, also in the middle of something else", async ({
  page,
}) => {
  const board = await Board.with(page, PAGE);
  const [before, first] = [await board.kept(), await board.where("Page")];
  const movedBy = async (): Promise<readonly number[]> => {
    const { x, y } = await board.where("Page");
    return [x - first.x, y - first.y].map(Math.round);
  };
  await board.choose("Box");
  await page.keyboard.down(" ");
  await board.expectTool("Box");
  const from = await board.spot("Page", 0.2, 0.6);
  await board.pull(from, [from[0] + 50, from[1] + 20]);
  expect(await movedBy()).toEqual([50, 20]);
  expect(await board.kept()).toEqual(before);
  await page.keyboard.up(" ");
  // Now it's the box again. Halfway, somebody pushes the board, and goes on.
  const [start, end] = [await board.spot("Page", 0.2, 0.6), await board.spot("Page", 0.8, 0.7)];
  await board.down(start);
  await board.move(start, end);
  await page.keyboard.down(" ");
  await board.move(end, [end[0] - 70, end[1] - 50]);
  await board.rest();
  expect(await movedBy()).toEqual([-20, -30]);
  await page.keyboard.up(" ");
  await board.move([end[0] - 70, end[1] - 50], [end[0] - 70, end[1] - 40]);
  await board.up();
  const { x, y } = await board.where("Page");
  const made = await board.where("Page.Box");
  // It begins where it did on the page, and ends where the hand is.
  expect(Math.abs(made.x - (start[0] - 70))).toBeLessThan(12);
  expect(Math.abs(made.x + made.wide - (end[0] - 70))).toBeLessThan(12);
  expect(Math.abs(made.y + made.high - (end[1] - 40))).toBeLessThan(12);
  expect([x - first.x, y - first.y].map(Math.round)).toEqual([-20, -30]);
  await board.expectTool("Select");
  // Whoever lets go of the mouse first is done with the box as well.
  await page.keyboard.press("Control+z");
  await board.choose("Box");
  await board.down(await board.spot("Page", 0.2, 0.6));
  await board.move(await board.spot("Page", 0.2, 0.6), await board.spot("Page", 0.8, 0.7));
  await page.keyboard.down(" ");
  await board.up();
  await page.keyboard.up(" ");
  expect(await board.isShown("Page.Box")).toBe(true);
  // On a button, the same key presses that.
  await page.keyboard.press("Control+z");
  await board.button("Whole board").focus();
  await page.keyboard.press(" ");
  expect((await movedBy()).map(Math.abs)).toEqual([0, 0]);
  expect(board.errors).toEqual([]);
});

test("a letter chooses a tool and never types, and whoever types never chooses one", async ({
  page,
}) => {
  const board = await Board.with(page, PAGE);
  const field = board.part("board > textarea");
  // Nobody has pressed anywhere yet.
  await page.keyboard.press("b");
  await board.expectTool("Box");
  await page.keyboard.press("Escape");
  await board.reload();
  await page.keyboard.press("/");
  await expect(board.part("threads textarea")).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(board.part("threads")).toBeHidden();
  await board.press(await board.spot("Page.Head"));
  for (const [letter, tool] of [
    ...Object.entries(KEYS).map(([name, key]) => [key, name]),
    ["r", "Box"],
    ["B", "Box, kept"],
  ] as const) {
    await page.keyboard.press(letter ?? "");
    await board.expectTool(tool ?? "");
  }
  await expect(field).toBeHidden();
  // The first Escape goes back to Select, and the box is still selected. The next one goes out of it.
  await page.keyboard.press("Escape");
  await expect(board.button("Name: Head")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.type("bhv up");
  await expect(field).toHaveValue("bhv up");
  await board.expectTool("Select");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(board.button("Name: Page")).toBeVisible();
  await page.keyboard.press("/");
  await page.keyboard.type("bab");
  await expect(board.part("threads textarea")).toHaveValue("bab");
  await board.expectTool("Select");
  await page.keyboard.press("Escape");
  // With a button in the focus, a letter is still one of these.
  await board.button("Undo").focus();
  await page.keyboard.press("p");
  await board.expectTool("Page");
  // Another program's keys stay those.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Alt+b");
  await board.expectTool("Select");
  expect(board.errors).toEqual([]);
});
