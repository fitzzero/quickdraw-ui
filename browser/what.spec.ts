// What a box is, and what it says: one press in the bar at that box, by mouse, by finger and with the keyboard.
import { expect, type Locator, type Page, test } from "playwright/test";
import { Board, type Kept } from "./board";
import { field, named, option } from "./editor";
import { enter } from "./waits";

const DESK = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 780 };
// Every step at once, so that nothing is still on its way.
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

/** Opens the list of all that the selected box can be. On a phone, there is only room for that in the editor. */
async function kindsOf(board: Board): Promise<(what: string) => Locator> {
  if (await board.button("What it is").isVisible()) {
    await board.button("What it is").click();
    return (what) => board.button(what);
  }
  await board.button("Everything about it").click();
  await named(board, /^What it is: /).click();
  return (what) => option(board, what);
}
async function closeEditor(board: Board): Promise<void> {
  if (await named(board, "Close").isVisible()) {
    await named(board, "Close").click();
  }
  await board.rest();
}
/** Gives it another name. Whatever says something has that only in the editor. */
async function call(board: Board, name: string): Promise<void> {
  await board.button("Everything about it").click();
  await field(board, "Name").fill(name);
  await enter(field(board, "Name"));
  await closeEditor(board);
}
/** Makes the selected box something else. */
async function become(board: Board, what: string): Promise<void> {
  await (await kindsOf(board))(what).click();
  await closeEditor(board);
}
/** A page with a named box at its upper end, which is still selected. */
async function boxOn(page: Page, name: string, isFinger = false): Promise<Board> {
  const board = await Board.open(page, isFinger);
  await board.draw("Page", [40, 80], [280, 560]);
  await board.draw("Box", await board.spot("Page", 0.1, 0.1), await board.spot("Page", 0.9, 0.25));
  await board.type(name);
  return board;
}

for (const hand of ["mouse", "finger"] as const) {
  const isFinger = hand === "finger";
  test(`a box becomes a button, and says what somebody types: ${hand}`, async ({
    page,
    browserName,
  }) => {
    test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test do that");
    await page.setViewportSize(isFinger ? PHONE : DESK);
    const board = await Board.open(page, isFinger);
    const steps: Kept[] = [];
    const says = async (step: () => Promise<void>, line: string): Promise<void> => {
      steps.push(await board.kept());
      await step();
      expect(await board.shape()).toBe(`Page: screen, 390 x 844${line && `\n  ${line}`}`);
    };
    /** One press on the box, and then one types what it says. */
    const retype = async (at: string, words: string): Promise<void> => {
      await board.press(await board.spot(at));
      await board.type(words);
    };
    await says(() => board.draw("Page", [40, 80], [320, 620]), "");
    await says(async () => {
      const [from, to] = [await board.spot("Page", 0.1, 0.1), await board.spot("Page", 0.9, 0.25)];
      await board.draw("Box", from, to);
    }, "Box: N x N, top middle");
    await says(() => board.type("Save"), "Save: N x N, top middle");
    await says(() => become(board, "Button"), '"Save": button, N wide, top middle');
    // It's as high as its words now. In a page of 390 pixels, that's 44.
    const [{ wide }, { high }] = [await board.where("Page"), await board.where("Page.Save")];
    expect((high * 390) / wide).toBeCloseTo(44, 0);
    // The name goes along with the words, until somebody gives it another one. In the bar, one reads the words of a button,
    // and a press there changes them, as Enter does.
    await says(
      () => retype("Page.Save", "Save for $1.99"),
      'Save for $1 99: button "Save for $1.99", N wide, top middle',
    );
    await says(async () => {
      await board.button("Words: Save for $1.99").click();
      await board.type("Save changes");
    }, '"Save changes": button, N wide, top middle');
    await says(() => call(board, "Keep"), 'Keep: button "Save changes", N wide, top middle');
    await says(() => retype("Page.Keep", "Save it"), 'Keep: button "Save it", N wide, top middle');
    await says(() => become(board, "Box"), "Keep: N wide, top middle");
    while (steps.length > 0) {
      await board.button("Undo").click();
      expect(await board.kept()).toEqual(steps.pop());
    }
    await expect(board.button("Undo")).toHaveAttribute("aria-disabled", "true");
    expect(board.errors).toEqual([]);
  });

  test(`a back end, drawn by hand: ${hand}`, async ({ page, browserName }) => {
    test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test do that");
    await page.setViewportSize(isFinger ? PHONE : DESK);
    const board = await Board.open(page, isFinger);
    await board.draw("Page", [40, 80], [250, 500]);
    await become(board, "Service");
    await board.type("Shop");
    // A service is only as high as what is in it. So the next box begins at its end, or right below that.
    for (const [name, kind, below] of [
      ["Orders", "Database", -5],
      ["Mails", "Queue", 5],
      ["Every night", "Job", 9],
    ] as const) {
      const { x, y, wide, high } = await board.where("Shop");
      await board.draw("Box", [x + 14, y + high + below], [x + wide - 14, y + high + 60]);
      await become(board, kind);
      await board.type(name);
    }
    expect(await board.shape()).toBe(`Shop: service
  Orders: database, N high
  Mails: queue, N high
  Every night: job, N high`);
    // With others in it, it can't say anything itself. And a page can always be a screen again.
    await board.press(await board.spot("Shop.Orders"));
    const could = await kindsOf(board);
    const isOn = isFinger ? "aria-selected" : "aria-pressed";
    await expect(could("Database")).toHaveAttribute(isOn, "true");
    await expect(could("Button")).toHaveCount(0);
    await closeEditor(board);
    await board.press([20, 40]);
    const { x, y } = await board.where("Shop");
    await board.press([x + 10, y - 12]);
    await become(board, "Screen");
    expect(await board.shape()).toMatch(/^Shop: screen, 390 x 844\n {2}Orders: database/);
    expect(board.errors).toEqual([]);
  });
}

/** Browsers round where something ends and where the next one begins, each by itself. Nobody sees so little. */
const NEARLY = 0.1;
/** Every button that one can see, with its place in the window, and whether all of its words are there. */
const buttonsOf = (page: Page) =>
  page
    .getByRole("toolbar")
    .getByRole("button")
    .evaluateAll((all) =>
      all.map((button) => {
        const { left, top, right, bottom } = button.getBoundingClientRect();
        const words = button.querySelector("span");
        return {
          name: button.getAttribute("aria-label") ?? "",
          ...{ left, top, right, bottom },
          isWhole: (words?.scrollWidth ?? 0) <= (words?.clientWidth ?? 0) + 1,
        };
      }),
    );
for (const width of [320, 390, 1280]) {
  test(`the bars have room in a window of ${width} pixels, whatever a box is called`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 });
    const isPhone = width < 640;
    const long = "A name so long that no bar has room for all of it";
    const board = await Board.open(page);
    const undo = await board.button("Undo").boundingBox();
    /** Nothing is cut off or lies on something else, and a thumb can hit all of it. */
    const expectWhole = async (): Promise<void> => {
      for (const bar of await page.getByRole("toolbar").all()) {
        const { x = 0, width: wide = 0 } = (await bar.boundingBox()) ?? {};
        expect(x).toBeGreaterThanOrEqual(8);
        expect(x + wide).toBeLessThanOrEqual(width - 8);
      }
      const buttons = await buttonsOf(page);
      for (const [k, { name, left, top, right, bottom, isWhole }] of buttons.entries()) {
        expect(left, name).toBeGreaterThanOrEqual(8);
        expect(right, name).toBeLessThanOrEqual(width - 8);
        expect(isWhole || name.startsWith("Name: "), name).toBe(true);
        expect(Math.min(right - left, bottom - top), name).toBeGreaterThanOrEqual(
          isPhone ? 44 : 36,
        );
        // So far one of them would have to go to stand beside another one, or above or below it.
        const isApart = buttons
          .slice(0, k)
          .every(
            (other) =>
              Math.min(
                ...[other.right - left, right - other.left, bottom - other.top, other.bottom - top],
              ) < NEARLY,
          );
        expect(isApart, name).toBe(true);
      }
      expect(await board.button("Undo").boundingBox()).toEqual(undo);
    };
    await expectWhole();
    await board.draw("Page", [40, 80], [280, 560]);
    await expectWhole();
    const [from, to] = [await board.spot("Page", 0.1, 0.1), await board.spot("Page", 0.9, 0.25)];
    await board.draw("Box", from, to);
    await board.type(long);
    await expect(board.button("Somewhere else")).toBeVisible();
    await expectWhole();
    // That one goes when somebody selects the page, and no other button moves. On a desk, all of them go along with
    // what is selected. On a phone, the way back to the whole board comes in its place.
    const comes = ["Somewhere else", "Whole board"];
    const own = async (): Promise<readonly number[]> => {
      const all = await buttonsOf(page);
      const ofBox = all.slice(all.findIndex(({ name }) => name.startsWith("Name: ")));
      const start = isPhone ? 0 : (ofBox[0]?.left ?? 0);
      return ofBox
        .filter(({ name }) => !comes.includes(name))
        .flatMap(({ left, right }) => [left - start, right - start]);
    };
    const before = await own();
    await board.press(await board.spot("Page", 0.5, 0.95));
    await expect(board.button("Somewhere else")).toHaveCount(0);
    await expectWhole();
    const after = await own();
    expect(after).toHaveLength(before.length);
    const moved = after.map((at, k) => Math.abs(at - (before[k] ?? 0)));
    expect(Math.max(...moved)).toBeLessThan(NEARLY);
    await board.press(await board.spot(`Page.${long}`));
    // Whatever there is no room for is behind "More". On a phone, that's also what is about the whole board.
    const all = ["Copy", "One more", "Delete", "Say something", "On top", "Everything about it"];
    if (isPhone) {
      await expect(board.button("On top")).toHaveCount(0);
      await board.button("More").click();
      await expectWhole();
      all.push("Whole board", "Copy for an agent", "Paste");
    }
    for (const name of all) {
      await expect(board.button(name)).toBeVisible();
    }
    await expect(board.button("More")).toHaveCount(isPhone ? 1 : 0);
    // It closes that, and is itself what one closes next.
    await (isPhone ? undefined : board.button("What it is").click());
    await expectWhole();
    await page.keyboard.press("Escape");
    await expect(board.button("Paste")).toHaveCount(0);
    await become(board, "Picture");
    expect(await board.shape()).toContain(": picture, N x N");
    await expectWhole();
  });
}

test("the keyboard can do all of it", async ({ page, browserName }) => {
  const board = await boxOn(page, "Save");
  const press = async (...keys: readonly string[]): Promise<void> => {
    for (const key of keys) {
      await page.keyboard.press(key);
    }
  };
  if (browserName === "webkit") {
    // Safari goes to buttons with Tab only for those who have asked it to.
    await board.button("Name: Save").focus();
  } else {
    // The threads, the tools, the whole board, and the box. Each of these bars is one stop.
    await press("Tab", "Tab", "Tab", "Tab");
    await expect(board.button("Name: Save")).toBeFocused();
  }
  await press("ArrowRight");
  await expect(board.button("What it is")).toBeFocused();
  // It begins with what the box is now. Then: a title, below that a switch, a link, and above that a text.
  await press("Enter");
  await expect(board.button("Box")).toBeFocused();
  await press("ArrowRight", "ArrowDown", "ArrowRight", "ArrowUp");
  await expect(board.button("Text")).toBeFocused();
  await press("ArrowRight", "Enter");
  expect(await board.shape()).toContain('"Save": button');
  await expect(board.button("What it is")).toBeFocused();
  // With Escape, nothing has happened, and the box is still selected.
  await press("Enter");
  await expect(board.button("Button")).toBeFocused();
  await press("ArrowLeft", "Escape");
  await expect(board.button("Text")).toHaveCount(0);
  await expect(board.button("What it is")).toBeFocused();
  await expect(board.button("Words: Save")).toBeVisible();
  // One can also go on typing. That's for the board again.
  await board.button("Words: Save").focus();
  await press("Enter");
  await board.type("Keep");
  expect(await board.shape()).toContain('"Keep": button');
  await page.keyboard.press("Control+d");
  expect(await board.shape()).toMatch(/"Keep": button.*\n {2}Keep 2: button "Keep"/);
  expect(board.errors).toEqual([]);
});

test("a switch is on, and whatever one uses can be disabled", async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 640 });
  const board = await boxOn(page, "Mute");
  const what = board.button("What it is");
  await what.click();
  await expect(board.button("Switch")).toBeVisible();
  await expect(board.button("Disabled")).toBeHidden();
  await what.click();
  const becomes = async (name: string, kind: string, state = ""): Promise<void> => {
    await become(board, name);
    expect(await board.shape()).toContain(`\n  "Mute": ${kind}, N wide${state}, top middle`);
    // The panel says it, too, and all of it has room beside the bar.
    await what.click();
    if (kind === "field") {
      await expect(board.button("On")).toHaveCount(0);
    } else {
      const isOn = String(state.includes("on"));
      await expect(board.button("On")).toHaveAttribute("aria-pressed", isOn);
    }
    const isDisabled = String(state.includes("disabled"));
    await expect(board.button("Disabled")).toHaveAttribute("aria-pressed", isDisabled);
    await expect(board.button("Disabled")).toBeInViewport({ ratio: 1 });
    await what.click();
  };
  await becomes("Switch", "switch");
  await becomes("On", "switch", ", on");
  await becomes("Disabled", "switch", ", on, disabled");
  const both = await board.kept();
  // Both go along, as far as they fit.
  await becomes("Button", "button", ", on, disabled");
  await becomes("Field", "field", ", disabled");
  await board.button("Undo").click();
  await board.button("Undo").click();
  expect(await board.kept()).toEqual(both);
  await becomes("On", "switch", ", disabled");
  await becomes("Disabled", "switch");
  expect(board.errors).toEqual([]);
});

test("the panel closes when somebody goes on with something else", async ({ page }) => {
  const board = await boxOn(page, "Save");
  const [what, title] = [board.button("What it is"), board.button("Title")];
  const before = await board.kept();
  for (const leave of [
    () => what.click(),
    () => page.keyboard.press("Escape"),
    async () => board.press(await board.spot("Page.Save")),
  ]) {
    await what.click();
    await expect(title).toBeVisible();
    await expect(what).toHaveAttribute("aria-expanded", "true");
    await leave();
    await expect(title).toBeHidden();
    await expect(what).toHaveAttribute("aria-expanded", "false");
    await expect(board.button("Name: Save")).toBeVisible();
  }
  expect(await board.kept()).toEqual(before);
  // Whoever chooses a tool, or begins to type, means the board and not the panel.
  await what.click();
  await page.keyboard.press("b");
  await expect(title).toBeHidden();
  await page.keyboard.press("Escape");
  await what.click();
  await board.type("Send");
  await expect(title).toBeHidden();
  expect(await board.shape()).toContain("Send: ");
  // And a sentence is always one.
  await board.choose("Words");
  await board.press([600, 300]);
  await board.type("Later");
  await expect(what).toHaveAttribute("aria-disabled", "true");
  await what.click({ force: true });
  await expect(title).toBeHidden();
});

test("a copy lies behind the first box, and that of a page beside its page", async ({ page }) => {
  const board = await boxOn(page, "Ask");
  await board.button("On top").click();
  await board.press(await board.spot("Page", 0.5, 0.95));
  await board.draw("Box", await board.spot("Page", 0.1, 0.1), await board.spot("Page", 0.9, 0.25));
  await board.type("Save");
  await become(board, "Button");
  await board.button("One more").click();
  // The new one is selected, so whoever types means that one.
  await board.type("Cancel");
  const lines = `  "Save": button, N wide, top middle
  "Cancel": button, N wide, top middle`;
  const top = (name: string): string => `  Ask: N x N, over ${name}, middle`;
  expect(await board.shape()).toContain(lines);
  await page.keyboard.press("Escape");
  const [first, before] = [await board.where("Page"), await board.kept()];
  await board.button("One more").click();
  // What lies on top of the first page lies on top of the second one there.
  const [text, second] = [await board.shape(), await board.where("Page 2")];
  for (const name of ["Page", "Page 2"]) {
    expect(text).toContain(top(name));
  }
  expect(text.split(lines).length - 1).toBe(2);
  expect(second.y).toBeCloseTo(first.y, 0);
  expect(second.x).toBeGreaterThan(first.x + first.wide);
  expect(second.x).toBeLessThan(first.x + first.wide * 1.5);
  await expect(board.button("Name: Page 2")).toBeVisible();
  // One undo takes all of it back.
  await page.keyboard.press("Control+z");
  expect(await board.kept()).toEqual(before);
  expect(board.errors).toEqual([]);
});
