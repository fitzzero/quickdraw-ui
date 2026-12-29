// What a box can look like, such as filled, loading and empty, and lists that look like lists.
import { expect, type Page, test } from "playwright/test";
import { Board } from "./board";
import { expectSame, photoOf } from "./pictures";
import { PATIENT } from "./waits";

const DESK = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 780 };
// Every step at once, so that nothing is still on its way.
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

const CHATS = `Page: screen, 390 x 700
  Head: title "Chats"
  List: rest
    Row: 60 high, only in filled
    Gray: 60 high, only in loading
    Hint: text "No chats yet.", only in empty
`;
/** A press on the word for a state, such as "Page.List: empty", so many pixels below its middle. */
async function show(board: Board, state: string, below = 0): Promise<void> {
  const { x, y, wide, high } = await board.where(state);
  await board.press([x + wide / 2, y + high / 2 + below]);
}
/** Which of these boxes one sees. */
async function seen(board: Board, around: string, names: readonly string[]): Promise<string> {
  const all: string[] = [];
  for (const name of names) {
    if (await board.isShown(`${around}.${name}`)) {
      all.push(name);
    }
  }
  return all.join(" ");
}
const inList = (board: Board): Promise<string> => seen(board, "Page.List", ["Row", "Gray", "Hint"]);
/** On a phone, the bar of the selected box has no room for all of it. The rest is behind "More". */
async function pressInBar(board: Board, name: string): Promise<void> {
  if (!(await board.button(name).isVisible())) {
    await board.button("More").click();
  }
  await board.button(name).click();
  await board.rest();
}
/** What one sees in this part of the window, in whole pixels. */
const pictureOf = (
  page: Page,
  { x, y, wide, high }: Awaited<ReturnType<Board["where"]>>,
): Promise<Buffer> => {
  const [left, top] = [Math.round(x), Math.round(y)];
  const clip = { x: left, y: top, width: Math.round(wide), height: Math.round(high) };
  return photoOf(page, { clip });
};

for (const hand of ["mouse", "finger"] as const) {
  const isFinger = hand === "finger";
  const open = async (page: Page, browserName: string, text: string): Promise<Board> => {
    test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test move a finger");
    await page.setViewportSize(isFinger ? PHONE : DESK);
    return Board.with(page, text, {}, isFinger);
  };

  test(`the words at the corner of a box switch between its states: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const board = await open(page, browserName, CHATS);
    const before = await board.kept();
    const [list, word] = [await board.where("Page.List"), await board.where("Page.List: empty")];
    // On the upper edge, and at its right end.
    expect(Math.abs(word.y + word.high / 2 - list.y)).toBeLessThan(1);
    expect(list.x + list.wide - word.x - word.wide).toBeLessThan(24);
    expect(await inList(board)).toBe("Row");
    // A thumb gets 44 pixels, however small the word is.
    const far = isFinger ? 21 : 10;
    expect(word.high / 2).toBeLessThan(far);
    await show(board, "Page.List: loading", far);
    expect(await inList(board)).toBe("Gray");
    await show(board, "Page.List: empty", -far);
    expect(await inList(board)).toBe("Hint");
    await show(board, "Page.List: filled");
    expect(await inList(board)).toBe("Row");
    await show(board, "Page.List: empty");
    // It's only one's own view. So there is nothing to undo, and whoever opens the board sees the first state.
    expect(await board.kept()).toEqual(before);
    await expect(board.button("Undo")).toHaveAttribute("aria-disabled", "true");
    await page.reload();
    expect(await inList(board)).toBe("Row");
    expect(board.errors).toEqual([]);
  });

  test(`somebody draws an empty list, and every step is one undo: ${hand}`, async ({
    page,
    browserName,
  }, info) => {
    const board = await open(
      page,
      browserName,
      `Page: screen, 390 x 700
  Head: title "Chats"
  List
    One: 60 high
    Two: 60 high
  Foot: 60 high
`,
    );
    const rows = ["One", "Two", "Hint"];
    const steps: string[] = [];
    const does = async (step: () => Promise<void>): Promise<string> => {
      steps.push((await board.kept()).text);
      await step();
      return (await board.kept()).text;
    };
    const { x, y } = await board.where("Page.List");
    await board.press([x + 16, y + 1]);
    await expect(board.button("Name: List")).toBeVisible();
    const emptied = await does(async () => {
      await pressInBar(board, "States");
      await board.button("New state").click();
      await board.type("Empty");
    });
    expect(emptied).toContain("One: 60 high, only in filled\n");
    expect(await seen(board, "Page.List", rows)).toBe("");
    // There is still room to draw in it. And while the hand is down, one sees that it draws in "empty".
    await board.choose("Box");
    const list = await board.where("Page.List");
    const [first, last] = [
      await board.where("Page.List: filled"),
      await board.where("Page.List: empty"),
    ];
    const words = { ...first, wide: last.x + last.wide - first.x };
    const before = await pictureOf(page, words);
    await does(async () => {
      const from = [list.x + list.wide * 0.1, list.y + list.high * 0.3] as const;
      const to = [list.x + list.wide * 0.8, list.y + list.high * 0.85] as const;
      await board.down(from);
      await board.move(from, to);
      await board.rest();
      // Over the line around a selected box, the same words are drawn a second time. So their edges can be a bit darker.
      const still = { html: before, engine: await pictureOf(page, words) };
      await expectSame(page, info, still, { close: 24 });
      await board.up();
    });
    const drawn = await does(() => board.type("Hint"));
    expect(drawn).toMatch(/ {4}Hint: .*only in empty\n/);
    expect(await seen(board, "Page.List", rows)).toBe("Hint");
    await show(board, "Page.List: filled");
    expect(await seen(board, "Page.List", rows)).toBe("One Two");
    while (steps.length > 0) {
      await board.button("Undo").click();
      expect((await board.kept()).text).toBe(steps.pop());
    }
    await expect(board.button("Undo")).toHaveAttribute("aria-disabled", "true");
    expect(await seen(board, "Page.List", rows)).toBe("One Two");
    expect(board.errors).toEqual([]);
  });

  test(`"Many" shows two more behind a box, and nothing on the page moves: ${hand}`, async ({
    page,
    browserName,
  }) => {
    const board = await open(
      page,
      browserName,
      `Page: screen, 390 x 700
  List: rest
    Row: 60 high
  Foot: 60 high
`,
    );
    const all = ["Page", "Page.List", "Page.List.Row", "Page.Foot"];
    const places = async (): Promise<readonly unknown[]> => {
      const found: unknown[] = [];
      for (const path of all) {
        found.push(await board.where(path));
      }
      return found;
    };
    const before = await places();
    // Where the first copy stands, with the room between the two.
    const { x, y, wide, high } = await board.where("Page.List.Row");
    const below = { x: x + 12, y: y + high + 4, wide: wide - 24, high };
    /** With nothing selected. Otherwise the bar of that could lie there. */
    const picture = async (): Promise<Buffer> => {
      while (await board.bar("Selected").isVisible()) {
        // It goes to the box around this one, and at last to none.
        await page.keyboard.press("Escape");
        await board.rest();
      }
      return pictureOf(page, below);
    };
    const turnMany = async (): Promise<void> => {
      await board.press(await board.spot("Page.List.Row"));
      await pressInBar(board, "Many");
    };
    const nothing = await picture();
    await turnMany();
    expect(await board.shape()).toContain("    Row: N high, many\n");
    expect(await places()).toEqual(before);
    const copies = await picture();
    expect(copies.equals(nothing)).toBe(false);
    // Nobody can take a copy. Where it is, somebody draws the next box.
    await board.draw("Box", [below.x + 10, below.y + 16], [x + wide - 20, below.y + high]);
    await board.type("Next");
    expect(await board.shape()).toMatch(/ {4}Row: N high, many\n {4}Next: /);
    await board.button("Undo").click();
    await board.button("Undo").click();
    expect((await picture()).equals(copies)).toBe(true);
    await turnMany();
    expect((await picture()).equals(nothing)).toBe(true);
    expect(await board.shape()).toContain("    Row: N high\n");
    expect(board.errors).toEqual([]);
  });
}

test("nobody else sees another state for it, and a word lights up for what one doesn't see", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 760 });
  const [ada, ben] = await Board.together(page, CHATS);
  await show(ada, "Page.List: empty");
  expect([await inList(ada), await inList(ben)]).toEqual(["Hint", "Row"]);
  const word = await ben.where("Page.List: empty");
  // Her hand still points at that word, also on his board. So it goes somewhere else first.
  await page.mouse.move(...(await ada.spot("Page", 0.5, 0.9)));
  // Letters get sharp a moment after the last step. From then on, it looks the same.
  await ben.quiet();
  const before = await pictureOf(page, word);
  const isLit = async (): Promise<boolean> => !(await pictureOf(page, word)).equals(before);
  await page.evaluate(() => {
    const { agent } = window as unknown as {
      agent: { page: string; at: number; send: (sent: unknown) => Promise<unknown> };
    };
    const box = { name: "Start", kind: "button", onlyIn: "empty" };
    const changes = [{ do: "add", into: "Page.List", box }];
    return agent.send({ id: "one", page: agent.page, at: agent.at, changes });
  });
  await expect.poll(isLit).toBe(true);
  expect(await ada.isShown("Page.List.Start")).toBe(true);
  expect([await ben.isShown("Page.List.Start"), await inList(ben)]).toEqual([false, "Row"]);
  // After a moment, it's a word like any other. And there is what it was about.
  await expect.poll(isLit, PATIENT).toBe(false);
  await show(ben, "Page.List: empty");
  expect(await ben.isShown("Page.List.Start")).toBe(true);
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

test("whoever comes sees the rows of a list below its title, and no error", async ({ page }) => {
  const board = await Board.with(
    page,
    `Garden: screen, 390 x 700
  Plants: rest
    Head: title "Plants"
    Plant: row, many, only in filled
      Name: text "Fern"
    Hint: text "No plants yet.", only in empty
  Add: 120 high
    Name: field "Name"
    Taken: text "That name is taken.", only in taken
    Wrong: text "That didn't work.", only in failed
`,
  );
  const inPlants = (): Promise<string> => seen(board, "Garden.Plants", ["Head", "Plant", "Hint"]);
  expect(await inPlants()).toBe("Head Plant");
  expect(await seen(board, "Garden.Add", ["Name", "Taken", "Wrong"])).toBe("Name");
  // One more press on the word that is chosen shows none of them, and that stays so.
  await show(board, "Garden.Plants: filled");
  expect(await inPlants()).toBe("Head");
  await board.press(await board.spot("Garden.Add"));
  expect(await inPlants()).toBe("Head");
  await show(board, "Garden.Plants: empty");
  expect(await inPlants()).toBe("Head Hint");
  // It's only one's own view. Whoever opens the board sees the rows again.
  await page.reload();
  expect(await inPlants()).toBe("Head Plant");
  expect(board.errors).toEqual([]);
});

test("others go on seeing the rows when somebody gives a list a second state and a title for both", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 760 });
  const [ada, ben] = await Board.together(
    page,
    `Page: screen, 390 x 700
  List: rest
    Head: title "Plants"
    One: 60 high
    Two: 60 high
`,
  );
  const names = ["Head", "One", "Two"];
  const { x, y, wide } = await ada.where("Page.List");
  await ada.press([x + wide / 2, y + 1]);
  await expect(ada.button("Name: List")).toBeVisible();
  await pressInBar(ada, "States");
  await ada.button("New state").click();
  await ada.type("Empty");
  // Nothing is in the new one yet, so Ben only knows the other one.
  await expect.poll(() => ben.isShown("Page.List: filled")).toBe(true);
  expect([await seen(ada, "Page.List", names), await seen(ben, "Page.List", names)]).toEqual([
    "",
    "Head One Two",
  ]);
  await show(ada, "Page.List: filled");
  // On its letters. Beside those, one would take the list.
  await ada.press(await ada.spot("Page.List.Head", 0.05));
  await expect(ada.button("Words: Plants")).toBeVisible();
  await pressInBar(ada, "States");
  await ada.button("Always there").click();
  await expect.poll(async () => (await ben.kept()).text).toContain('Head: title "Plants"\n');
  for (const one of [ada, ben]) {
    expect(await seen(one, "Page.List", names)).toBe("Head One Two");
  }
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

test("a menu shows the state that it belongs to, and goes with it", async ({ page }) => {
  const board = await Board.with(
    page,
    `Page: screen, 390 x 700
  "Sign in": link, only in signed out
  Me: link, only in signed in
  Menu: 200 high, over Page, top, only in signed in
    Leave: link
`,
  );
  const names = ["Sign in", "Me", "Menu"];
  expect(await seen(board, "Page", names)).toBe("Sign in");
  // Its tab stands behind the states of the page.
  const { x, y, wide, high } = await board.where("Page: signed in");
  await board.press([x + wide + 30, y + high / 2]);
  expect(await seen(board, "Page", names)).toBe("Me Menu");
  await show(board, "Page: signed out");
  expect(await seen(board, "Page", names)).toBe("Sign in");
  await show(board, "Page: signed in");
  expect(await seen(board, "Page", names)).toBe("Me");
  expect(board.errors).toEqual([]);
});

test("the bar of a selected box lies over no state that one can press above it", async ({
  page,
}) => {
  // Above the second row of pages there is room for the bar.
  const text = ["One", "Two", "Three", "Four", "Five", "Six"].map(
    (name) => `${name}: screen, 390 x 500
  Head: 160 high
  List: rest
    Row: 60 high, only in filled
    Hint: 40 high, only in empty
  Menu: 100 high, over ${name}, top, only in signed in
`,
  );
  const board = await Board.with(page, text.join("\n"));
  const expectFree = async (box: string, state: string): Promise<void> => {
    await board.press(await board.spot(box));
    await expect(board.button(`Name: ${box.split(".").at(-1)}`)).toBeVisible();
    await board.rest();
    const { y = 0, height = 0 } = (await board.bar("Selected").boundingBox()) ?? {};
    expect(y + height, state).toBeLessThan((await board.where(state)).y);
  };
  await expectFree("Six.Head", "Six: signed in");
  await board.look("Six");
  await expectFree("Six.List.Row", "Six.List: empty");
  await show(board, "Six.List: empty");
  expect(await seen(board, "Six.List", ["Row", "Hint"])).toBe("Hint");
  // What was selected isn't there any more. So it's the list from now on.
  await expect(board.button("Name: List")).toBeVisible();
  expect(board.errors).toEqual([]);
});

test("a part that is used again says what it is, and leads to where one can change it", async ({
  page,
}) => {
  const text = `Landing: screen, 390 x 700
  Sidebar: 240 x 300
    Chats: link

Phone: screen, 390 x 700
  Menu: same as Landing.Sidebar
`;
  const board = await Board.with(page, text);
  const { x, y } = await board.where("Phone.Menu");
  const zoom = (await board.where("Phone")).wide / 390;
  // On the word "Chats" in there. It selects the whole part, and whoever wants to type there hears where that goes.
  await board.press([x + 30 * zoom, y + 28 * zoom]);
  await expect(board.button("Name: Menu, same as on Landing")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(board.part("say")).toContainText('That is drawn on Landing. "Go there" shows it.');
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await board.button("Go there").click();
  await expect(board.button("Name: Sidebar")).toBeVisible();
  await expect(board.button("Go there")).toHaveCount(0);
  expect((await board.kept()).text).toBe(text);
  await board.type("Bar");
  expect((await board.kept()).text).toContain("  Menu: same as Landing.Bar\n");
  expect(board.errors).toEqual([]);
});
