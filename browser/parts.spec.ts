// One press makes a part out of a box, and one more lets other pages show it: with a mouse, with a finger, with keys alone,
// and while somebody else draws. No page looks any different after that.
import { expect, type Locator, test } from "playwright/test";
import { Board } from "./board";
import { field, item, layer, lineOf, named } from "./editor";
import { expectAt } from "./menus";
import { expectSame } from "./pictures";
import { runApp } from "./run-app";
import { add, DESK, PHONE, type Point } from "./several";
import { Trying } from "./trying";
import { enter, PATIENT, quiet } from "./waits";

const TEXT = `Home: screen, 390 x 844
  Bar: row
    Back: link
    Heading: title "Home", rest
  Card: row
    Who: text "Ada", rest
    Go: button
  Foot: 60 high
Shop: screen, 390 x 844
  Card: row
    Who: text "Ada", rest
    Go: button
Cart: screen, 390 x 844
  Person: row, 300 wide, right
    Who: text "Ada", rest
    Go: button
`;
const PLACES = { Home: [0, 0], Shop: [550, 0], Cart: [1100, 0] } as const;
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

/** What the board asks at the upper edge, and the button that answers it. */
const question = (board: Board): Locator => board.part("say.on.asks");
const answer = (board: Board): Locator => question(board).getByRole("button");
const says = async (board: Board, words: string): Promise<void> => {
  await expect(question(board)).toBeVisible();
  await expect(question(board)).toContainText(words);
};
const isSilent = (board: Board): Promise<void> => expect(question(board)).toHaveCount(0);
/** A press on this box, low in it, where nothing else is. */
const select = async (board: Board, path: string): Promise<void> =>
  board.press(await board.spot(path, 0.5, 0.9));
/** Opens the menu at the hand and takes this. */
async function choose(board: Board, path: string, name: string): Promise<void> {
  const [x, y] = await board.spot(path, 0.5, 0.9);
  await board.page.mouse.click(x, y, { button: "right" });
  await item(board, name).click();
  await board.rest();
}
/** The drawing alone, and nothing in it selected. */
async function pictureOf(board: Board, pages: readonly string[]): Promise<readonly Buffer[]> {
  await quiet(board.page);
  const pictures: Buffer[] = [];
  for (const name of pages) {
    const { x, y, wide, high } = await board.where(name);
    const clip = {
      x: Math.ceil(x),
      y: Math.ceil(y),
      width: Math.floor(wide) - 1,
      height: Math.floor(high) - 1,
    };
    pictures.push(
      await board.page.screenshot({
        clip,
        style: ".bar, .corner, .layer, .popup, .say, .die { opacity: 0 !important }",
      }),
    );
  }
  return pictures;
}

test("one press makes a part, one more lets the others show it, and nothing looks different", async ({
  page,
}) => {
  const board = await Board.with(page, TEXT, PLACES);
  const pages = Object.keys(PLACES);
  const [start, before] = [await board.kept(), await pictureOf(board, pages)];
  await choose(board, "Home.Card", "Make a part");
  // The box stays selected, and shows the part from now on.
  await expect(board.button(/^Name: Card/)).toBeVisible();
  await says(board, "The same is on 2 other pages.");
  const middle = await board.kept();
  expect(middle.text).toContain("  Card: same as Card\n  Foot");
  expect(middle.says).toEqual(["Parts"]);
  const [x = Number.NaN, y = Number.NaN] = middle.places["Card"] ?? [];
  expect([x, y > 844]).toEqual([0, true]);
  // The view stays where it is.
  expect((await board.where("Home")).x).toBeGreaterThan(0);
  await expect(answer(board)).toHaveText("Show the part there, too");
  // One can read it below a mouse as well: nothing shines through from the black line that it stands on.
  await answer(board).hover();
  const ground = await answer(board).evaluate((one) => getComputedStyle(one).backgroundColor);
  expect(ground).not.toMatch(/(?:rgba\(.*,|\/) *0?\.\d+\)$/);
  await answer(board).click();
  await isSilent(board);
  // Whoever wants no motion doesn't see it fade, either.
  await expect(board.part("say")).toHaveCSS("transition-duration", "0s");
  const last = await board.kept();
  expect(last.text).toContain("Shop: screen, 390 x 844\n  Card: same as Card\n");
  expect(last.text).toContain("  Person: same as Card, 300 wide, right\n");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  for (const [k, engine] of (await pictureOf(board, pages)).entries()) {
    // Only the small sign at its corner is new.
    await expectSame(page, test.info(), { html: before[k] as Buffer, engine }, { allow: 0.004 });
  }
  // One undo for each press.
  await page.keyboard.press("Control+z");
  expect(await board.kept()).toEqual(middle);
  await page.keyboard.press("Control+z");
  expect(await board.kept()).toEqual(start);
  expect(board.errors).toEqual([]);
});

test("with keys alone one makes a part, and answers right away", async ({ page }) => {
  const board = await Board.with(page, TEXT, PLACES);
  await page.keyboard.press("e");
  await select(board, "Home.Card");
  await expect(layer(board)).toBeVisible();
  await page.keyboard.press("F2");
  const make = named(board, "Make a part");
  for (let k = 0; k < 40 && !(await make.evaluate((one) => one.matches(":focus"))); k++) {
    await page.keyboard.press("Tab");
  }
  await expect(make).toBeFocused();
  await page.keyboard.press("Enter");
  await says(board, "The same is on 2 other pages.");
  await expect(answer(board)).toBeFocused();
  // One press ends one thing: the question goes, and the box is still selected.
  await page.keyboard.press("Escape");
  await isSilent(board);
  await expect(field(board, "Name")).toHaveValue("Card");
  await expect(board.part("board")).toBeFocused();
  await page.keyboard.press("Control+z");
  await enter(make);
  await expect(answer(board)).toBeFocused();
  await page.keyboard.press("Enter");
  await isSilent(board);
  await expect(board.part("board")).toBeFocused();
  expect(await lineOf(board, "Person")).toBe("Person: same as Card, 300 wide, right");
  // Nobody else has this one. So there is nothing to answer, and the way to the part has the focus.
  await select(board, "Home.Foot");
  await enter(make);
  await isSilent(board);
  await expect(named(board, "Go to Foot")).toBeFocused();
  expect(board.errors).toEqual([]);
});

test("a finger does the same on a phone, and the question has room there", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test move a finger");
  await page.setViewportSize(PHONE);
  const board = await Board.with(page, TEXT, PLACES, true);
  await board.look("Home");
  await board.down(await board.spot("Home.Card", 0.5, 0.85));
  // A finger of a test only rests after ten times as long.
  await expect(item(board, "Make a part")).toBeVisible(PATIENT);
  await board.up();
  // One sees all of the menu at once, down to its last line.
  const [menu, last] = [
    await board.part("popup").boundingBox(),
    await item(board, "Delete").boundingBox(),
  ];
  const endOf = (one: typeof menu): number => (one?.y ?? 0) + (one?.height ?? 0);
  expect(endOf(last)).toBeLessThanOrEqual(endOf(menu));
  await board.pressOn(item(board, "Make a part"));
  await says(board, "The same is on 2 other pages.");
  const button = await answer(board).boundingBox();
  const { x = -1, width = 999, height = 0 } = button ?? {};
  expect(x).toBeGreaterThanOrEqual(8);
  expect(x + width).toBeLessThanOrEqual(PHONE.width - 8);
  expect(height).toBeGreaterThanOrEqual(32);
  await board.pressOn(answer(board));
  await isSilent(board);
  expect((await board.kept()).text).toContain("  Person: same as Card, 300 wide, right\n");
  expect(board.errors).toEqual([]);
});

test("what a part leaves on its page goes wherever a hand pulls it, and back with one undo", async ({
  page,
}) => {
  const board = await Board.with(page, TEXT, PLACES);
  await choose(board, "Home.Card", "Make a part");
  await says(board, "The same is on 2 other pages.");
  const before = await board.kept();
  expect(before.text).toContain("  Card: same as Card\n  Foot");
  // Below the last box of its page, and then into another page.
  for (const [to, there] of [
    ["Home.Foot", "  Foot: 60 high\n  Card: same as Card\n"],
    ["Shop.Card", "    Go: button\n  Card 2: same as Card\n"],
  ] as const) {
    await board.pull(await board.spot("Home.Card"), await board.spot(to, 0.5, 0.96));
    expect((await board.kept()).text).toContain(there);
    await page.keyboard.press("Control+z");
    expect(await board.kept()).toEqual(before);
  }
  expect(board.errors).toEqual([]);
});

test("the small sign leads to the part, and from there one goes to each page", async ({ page }) => {
  const board = await Board.with(page, TEXT, PLACES);
  await choose(board, "Home.Card", "Make a part");
  await answer(board).click();
  await page.keyboard.press("Escape");
  // It stands on the edge, near the upper right corner, and one sees that it can be pressed.
  const sign = async (path: string): Promise<Point> => {
    const { x, y, wide } = await board.where(path);
    return [x + wide - 12, y];
  };
  const at = await sign("Shop.Card");
  await page.mouse.move(...at);
  await expect(page.locator("canvas").first()).toHaveCSS("cursor", "pointer");
  await board.press(at);
  await expect(board.button(/^Name: Card/)).toBeVisible();
  const { y: top, high } = await board.where("Card");
  expect(top).toBeGreaterThan(0);
  expect(top + high).toBeLessThan(DESK.height);
  await page.keyboard.press("e");
  const uses = named(board, /^(On 3 pages|\w+, \d of 3)$/);
  await expect(uses).toHaveText("On 3 pages");
  for (const [k, name] of ["Home", "Shop", "Cart", "Home"].entries()) {
    await uses.click();
    await expect(uses).toHaveText(`${name}, ${(k % 3) + 1} of 3`);
    // One sees the page, and the part is still what one has selected.
    const { x, wide } = await board.where(name);
    expect(x + wide).toBeGreaterThan(300);
    expect(x).toBeLessThan(DESK.width);
    await expect(field(board, "Name")).toHaveValue("Card");
  }
  expect(board.errors).toEqual([]);
});

test("a part is as large as on its page, until somebody pulls its edge", async ({ page }) => {
  const board = await Board.with(page, TEXT, PLACES);
  await choose(board, "Home.Card", "Make a part");
  await answer(board).click();
  const zoom = (await board.where("Home")).wide / 390;
  expect((await board.where("Card")).wide / zoom).toBeCloseTo(366, 0);
  await page.keyboard.press("e");
  await board.look("Card");
  await select(board, "Card");
  await expect(named(board, "Wide: as on Home")).toBeVisible();
  const card = await board.where("Card");
  const edge: Point = [card.x + card.wide, card.y + card.high / 2];
  await board.pull(edge, [edge[0] - 60, edge[1]]);
  const line = await lineOf(board, "Card 2").catch(() => "");
  expect(line).toBe("");
  const { text } = await board.kept();
  const [, wide = ""] = /^Card: (\d+) wide, row$/m.exec(text) ?? [];
  expect(Number(wide)).toBeLessThan(366);
  // It counts on all pages but the one that says something else.
  await board.look("Home");
  const now = (await board.where("Home")).wide / 390;
  expect((await board.where("Home.Card")).wide / now).toBeCloseTo(Number(wide), 0);
  await board.look("Cart");
  expect((await board.where("Cart.Person")).wide / now).toBeCloseTo(300, 0);
  expect(board.errors).toEqual([]);
});

test("cards that say the same become one part, in one step", async ({ page }) => {
  const card = (name: string): string =>
    `  ${name}: row, 72 high\n    Who: text "Name", rest\n    Go: button\n`;
  const board = await Board.with(
    page,
    `Home: screen, 390 x 844\n${["One", "Two", "Three"].map(card).join("")}`,
  );
  const before = await board.kept();
  // With the editor open, no small bar lies over the cards.
  await page.keyboard.press("e");
  await select(board, "Home.One");
  await add(board, await board.spot("Home.Two", 0.5, 0.9));
  await add(board, await board.spot("Home.Three", 0.5, 0.9));
  const [x, y] = await board.spot("Home.Two", 0.5, 0.9);
  await page.mouse.click(x, y, { button: "right" });
  await item(board, "Make parts").click();
  await isSilent(board);
  expect((await board.kept()).text).toBe(`Home: screen, 390 x 844
  One: same as One
  Two: same as One
  Three: same as One
One: 72 high, row
  Who: text "Name", rest
  Go: button
`);
  await page.keyboard.press("Control+z");
  expect(await board.kept()).toEqual(before);
  expect(board.errors).toEqual([]);
});

test("while somebody types in one of them, that page stays as it is", async ({ page }) => {
  const [ada, ben] = await Board.together(page, TEXT);
  await ben.look("Shop");
  await ben.press(await ben.spot("Shop.Card", 0.5, 0.9));
  await page.keyboard.press("Enter");
  await page.keyboard.type("Ben");
  // Ada makes a part meanwhile. Her window hears what Ben does.
  await expect(ada.part("who, .pointer")).not.toHaveCount(0);
  await ada.look("Home");
  const [x, y] = await ada.spot("Home.Card", 0.5, 0.9);
  await page.mouse.click(x, y, { button: "right" });
  await item(ada, "Make a part").click();
  await says(ada, "The same is on 2 other pages.");
  await answer(ada).click();
  await expect(ada.part("say")).toContainText(
    `Ben is typing in Card right now, so "Shop" stays as it is.`,
  );
  const { text } = await ada.kept();
  expect(text).toContain("  Person: same as Card, 300 wide, right\n");
  expect(text).toMatch(/Shop: screen, 390 x 844\n {2}Card: row\n/);
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

/** Two pages with the same bar, and each has a menu of its own at the button in there. */
const MENUS = { Home: "Sign out", Shop: "Sort them" } as const;
const LAMPS = [
  ...Object.entries(MENUS).map(
    ([name, first]) => `${name}: screen, 390 x 844
  Bar: row
    Heading: title "Lamps", rest
    More: button
  Text: text "This is ${name}"
  Menu: over ${name}, 180 wide, right, below ${name}.More
    First: button "${first}"
`,
  ),
  ...Object.keys(MENUS).map((name) => `${name}.More -> ${name}.Menu: opens\n`),
].join("\n");
test("whoever tries a page finds its own menu at the button, also when that is in a part of all pages now", async ({
  page,
}) => {
  const trying = await Trying.board(page, {
    text: LAMPS,
    places: { Home: [0, 0], Shop: [600, 0] },
  });
  const { board } = trying;
  const look = async (): Promise<readonly Buffer[]> => {
    const pictures: Buffer[] = [];
    for (const [name, first] of Object.entries(MENUS)) {
      await board.look(name);
      await trying.start(name);
      pictures.push(await page.screenshot());
      await trying.button("More").click();
      await expect(trying.button(first)).toBeVisible();
      await quiet(page);
      pictures.push(await page.screenshot());
      await page.keyboard.press("Escape");
      await trying.back.click();
      await trying.isBack();
    }
    return pictures;
  };
  const before = await look();
  await board.look("Home");
  const [x, y] = await board.spot("Home.Bar", 0.4, 0.95);
  await page.mouse.click(x, y, { button: "right" });
  await item(board, "Make a part").click();
  await answer(board).click();
  const { text } = await board.kept();
  expect(text.match(/ {2}Bar: same as Bar\n/g)).toHaveLength(2);
  // One arrow is enough for both of them.
  expect(text.match(/->.*/g)).toEqual(["-> Home.Menu: opens"]);
  for (const [k, engine] of (await look()).entries()) {
    await expectSame(page, test.info(), { html: before[k] as Buffer, engine });
  }
});

for (const isPlain of [false, true]) {
  test(`a running page opens a menu at a button in a part (drawn by the ${isPlain ? "browser" : "engine"})`, async ({
    page,
  }) => {
    await runApp(page, "parts-app.ts", [390, 600], isPlain);
    const more = page.getByRole("button", { name: "More" });
    await more.click();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await expectAt(page, more, "below");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  });
}
test("a part that somebody tries is as large as on the board", async ({ page }) => {
  const trying = await Trying.board(page, {
    text: `Home: screen, 1000 x 700, row
  Side: 200 wide
  Main: rest
    Card: same as Card
Card: row
  Who: text "Ada", rest
  Go: button
`,
    places: { Home: [0, 0], Card: [0, 900] },
  });
  const { board } = trying;
  const zoom = (await board.where("Home")).wide / 1000;
  const { wide } = await board.where("Card");
  // It fills the room on its page: all but the side, the room around it and the one between them.
  expect(wide / zoom).toBeCloseTo(1000 - 24 - 200 - 10 - 24, 0);
  await trying.start("Card");
  await expect.poll(async () => (await trying.main.boundingBox())?.width).toBeCloseTo(742, 0);
  await trying.back.click();
  await trying.isBack();
});
test("in an app with 30 pages and 90 parts, one press does it for all of them", async ({
  page,
}) => {
  const pages = Array.from({ length: 30 }, (_, at) => {
    const shown = [0, 1, 2].map((k) => `    Part ${k}: same as Part ${at * 3 + k}\n`).join("");
    return `Page ${at}: screen, 1280 x 800, row
  Side: 240 wide
    Home: link "Home"
    Chats: link "Chats"
    Me: button "Me"
  Main: rest
${shown}    List: rest
      Line: text "Line ${at}"
`;
  });
  const parts = Array.from(
    { length: 90 },
    (_, at) => `Part ${at}: row\n  Who: text "Name ${at}", rest\n  Go: button\n`,
  );
  const places = Object.fromEntries([
    ...pages.map((_, at) => [`Page ${at}`, [(at % 6) * 1400, Math.floor(at / 6) * 1000]] as const),
    ...parts.map(
      (_, at) => [`Part ${at}`, [(at % 30) * 1100, 6000 + Math.floor(at / 30) * 200]] as const,
    ),
  ]);
  const board = await Board.with(page, [...pages, ...parts].join(""), places);
  await board.look("Page 7");
  const before = await board.kept();
  await choose(board, "Page 7.Side", "Make a part");
  await says(board, "The same is on 29 other pages.");
  // It lies below the last row of the others, which are 56 pixels high, and that needs no heading.
  const { places: now, says: sentences } = await board.kept();
  expect([now["Side"], sentences]).toEqual([[0, 6400 + 56 + 110], []]);
  await answer(board).click();
  await isSilent(board);
  const { text } = await board.kept();
  expect(text.match(/^ {2}Side: same as Side$/gm)).toHaveLength(30);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  expect(await board.kept()).toEqual(before);
  expect(board.errors).toEqual([]);
});
