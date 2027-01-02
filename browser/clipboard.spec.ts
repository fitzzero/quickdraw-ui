// Copying and pasting with the browser's real clipboard: from one window into another one, and what an agent has
// written in a chat.
import { expect, test } from "playwright/test";
import { Board } from "./board";
import { Chat } from "./chat";
import { stretch } from "./waits";

// All windows of a browser share one clipboard. So these tests run one after another.
test.describe.configure({ mode: "default" });
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: { width: 1280, height: 800 } });

const [COPY, CUT, PASTE] = ["ControlOrMeta+c", "ControlOrMeta+x", "ControlOrMeta+v"];
const SIDE = `  Side: 280 wide
    "Home": link
    Save: button`;
const SHOP = `Home: screen, 390 x 844
${SIDE}

Shop: screen, 390 x 844
  Side: same as Home.Side
  List: 200 high

Save -> Shop: opens
`;
const PLACES = { Home: [0, 0], Shop: [600, 0] } as const;
const ANSWER = `add Help: screen, 390 x 844
  "Send": button
add Save -> Help: opens`;

const REFUSED = "This browser doesn't let a page read what you've copied. Press Ctrl+V.";

const press = async (board: Board, key: string | undefined): Promise<void> => {
  await board.page.keyboard.press(key ?? "");
  await board.rest();
};
/** Beside all pages. */
const FREE = [1250, 400] as const;
const said = (board: Board): ReturnType<Board["part"]> => board.part("say.on");
// The board says something for 3.2 seconds, or longer when it's more. Until a test looks, a busy machine can take as long.
test.beforeEach(({ page }) => stretch(page, 3200, 10_000));

test("a page goes into another window, and all that it repeats goes along", async ({
  page,
  browserName,
}) => {
  const here = await Board.with(page, SHOP, PLACES);
  const [empty] = await Board.together(await page.context().newPage());
  await page.bringToFront();
  await here.press(await here.spot("Shop", 0.5, 0.9));
  await press(here, COPY);
  await empty.page.bringToFront();
  await empty.press([600, 300]);
  await press(empty, PASTE);
  // In that part there is an arrow to the page itself, so it comes as well.
  expect((await empty.kept()).text).toBe(
    `Shop: screen, 390 x 844\n${SIDE}\n  List: 200 high\n\nSave -> Shop: opens\n`,
  );
  await expect(empty.button("Name: Shop")).toBeVisible();
  // Where the other part is as well, it's still the same one. Headless Firefox forgets the second entry.
  const [same] = await Board.together(await page.context().newPage(), SHOP);
  await same.press([780, 740]);
  await press(same, PASTE);
  const { text } = await same.kept();
  expect(text).toContain("\nShop 2: screen, 390 x 844\n");
  if (browserName !== "firefox") {
    expect(text.split("  Side: same as Home.Side\n")).toHaveLength(3);
  }
  // On the board that it comes from, every browser knows that.
  await page.bringToFront();
  await here.press(FREE);
  await press(here, PASTE);
  expect((await here.kept()).text.split("  Side: same as Home.Side\n")).toHaveLength(3);
  expect([...here.errors, ...empty.errors, ...same.errors]).toEqual([]);
});

test("a box goes away with one key and comes into another page with the next one", async ({
  page,
}) => {
  const board = await Board.with(page, SHOP, PLACES);
  const before = await board.kept();
  await board.press(await board.spot("Home.Side.Save"));
  await press(board, CUT);
  const cut = await board.kept();
  expect(cut.text).not.toContain("Save");
  await board.press(await board.spot("Shop.List"));
  await press(board, PASTE);
  // Its arrow has come back with it.
  const { text } = await board.kept();
  expect(text).toContain("  List: 200 high\n    Save: button\n");
  expect(text).toContain("Save -> Shop: opens");
  await expect(board.button("Words: Save")).toBeVisible();
  // Each of the two is one step.
  await press(board, "Control+z");
  expect(await board.kept()).toEqual(cut);
  await press(board, "Control+z");
  expect(await board.kept()).toEqual(before);
  expect(board.errors).toEqual([]);
});

test("an agent's answer is drawn as one step, and with a wrong line it isn't", async ({ page }) => {
  const board = await Board.with(page, SHOP, PLACES);
  const chat = await Chat.open(page);
  const before = await board.kept();
  const paste = async (text: string): Promise<void> => {
    await chat.copy(text);
    await page.bringToFront();
    await board.press(FREE);
    await press(board, PASTE);
  };
  await paste(`I add a page for help.\n\n\`\`\`\n${ANSWER}\n\`\`\`\n\nPaste that on the board.`);
  const after = await board.kept();
  expect(after.text).toContain(`Help: screen, 390 x 844\n  "Send": button\n`);
  expect(after.text).toContain("Save -> Help: opens\n");
  // One sees it, and it's selected.
  await expect(board.button("Name: Help")).toBeVisible();
  const { x, y, wide, high } = await board.where("Help");
  expect(Math.min(x, y, 1280 - x - wide, 800 - y - high)).toBeGreaterThan(0);
  await press(board, "Control+z");
  expect(await board.kept()).toEqual(before);
  await paste(`${ANSWER}\nset Sav: 120 wide`);
  await expect(said(board)).toHaveText(
    'Nothing is drawn, because of line 4, `set Sav: 120 wide`: no box is called "Sav", did you mean "Save"?',
  );
  expect(await board.kept()).toEqual(before);
  // Any other words stand where the mouse is. What the board has said is over then.
  await paste("Ideas: a map, and a list");
  await expect(said(board)).toHaveCount(0);
  const { text, says } = await board.kept();
  expect([text, says]).toEqual([before.text, ["Ideas: a map, and a list"]]);
  expect(board.errors).toEqual([]);
});

test("an agent's answer brings a walk, and one key goes through it", async ({ page }) => {
  const board = await Board.with(page, SHOP, PLACES);
  const chat = await Chat.open(page);
  const paste = async (text: string): Promise<void> => {
    await chat.copy(text);
    await page.bringToFront();
    await board.press(FREE);
    await press(board, PASTE);
  };
  const [walk, words] = [
    page.getByRole("button", { name: /^Walk through it/ }),
    page.locator(".walk .now"),
  ];
  await expect(walk).toHaveCount(0);
  await paste(`Here is the plan as a walk.

\`\`\`
${ANSWER}
step 1: "Somebody needs help and presses Save.", look at Save
step 2: "Then this page is there.", show Help, Save -> Help, look at Help
\`\`\``);
  await walk.click();
  await expect(words).toHaveText("Somebody needs help and presses Save.");
  await board.rest();
  // The page only comes with its step.
  expect(await board.see("Help")).toBeUndefined();
  await press(board, "ArrowRight");
  await expect(words).toHaveText("Then this page is there.");
  await expect(page.getByRole("status").filter({ hasText: "2 of 2" })).toContainText("Now there: ");
  await expect.poll(() => board.see("Help")).toBeDefined();
  await page.keyboard.press("Escape");
  // A second answer changes the walk that is there.
  await paste('add step: "The way there.", after 1, show Save -> Help');
  await walk.click();
  // It goes on at the step where one was, and that's the third one now.
  await expect(page.locator(".walk .count")).toHaveText("3 of 3");
  await press(board, "ArrowLeft");
  await expect(words).toHaveText("The way there.");
  await page.keyboard.press("Escape");
  await press(board, "Control+z");
  await press(board, "Control+z");
  await expect(walk).toBeHidden();
  expect(board.errors).toEqual([]);
});

test("several come back as they lay, and over a chat in their rows, and all of them are selected", async ({
  page,
}) => {
  const text = `Shop: screen, 390 x 844
  Pay: 120 high

Cart: screen, 390 x 844

Me: screen, 390 x 844

Pay -> Cart: goes there
`;
  const places = { Shop: [0, 0], Cart: [550, -100], Me: [0, 1200] } as const;
  const notes = [{ id: "buy", says: "1 Buy", at: [-300, 0] }] as const;
  const board = await Board.with(page, text, places, false, { notes });
  const chat = await Chat.open(page);
  await page.bringToFront();
  const [shop, cart] = [await board.where("Shop"), await board.where("Cart")];
  const zoom = shop.wide / 390;
  await board.press([shop.x + 12, shop.y - 14]);
  await page.keyboard.down("Shift");
  await board.press([cart.x + 12, cart.y - 14]);
  await board.press([shop.x - 280 * zoom, shop.y + 14 * zoom]);
  await page.keyboard.up("Shift");
  await press(board, COPY);
  const words = await chat.pasted();
  expect(words).toContain("Shop: screen, 390 x 844\n  Pay: 120 high\n\nCart: screen, 390 x 844\n");
  expect(words).toContain('Its rows, from top to bottom:\n\n"1 Buy": Shop, Cart\n');
  expect(words).not.toContain("Me: screen");
  // Where the mouse is.
  await page.bringToFront();
  await press(board, "Escape");
  await page.mouse.move(cart.x, shop.y + 1500 * zoom);
  await press(board, PASTE);
  await expect(board.button("2 pages and a sentence")).toBeVisible();
  const now = await board.kept();
  expect(now.text).toContain("Shop 2.Pay -> Cart 2: goes there");
  const [x = 0, y = 0] = now.places["Shop 2"] ?? [];
  expect([now.places["Cart 2"], now.spots[1]]).toEqual([
    [x + 550, y - 100],
    [x - 300, y],
  ]);
  await press(board, "Control+z");
  expect((await board.kept()).text).toBe(text);
  // An agent only reads and writes words. So on another board, they stand in a row.
  await chat.copy(words);
  const [empty] = await Board.together(await page.context().newPage());
  await empty.press([600, 300]);
  await press(empty, PASTE);
  await expect(empty.button("2 pages and a sentence")).toBeVisible();
  const there = await empty.kept();
  expect([there.text, there.says]).toEqual([
    text.replace("Me: screen, 390 x 844\n\n", ""),
    ["1 Buy"],
  ]);
  const [[left, top] = [NaN, NaN], [right, high] = [NaN, NaN]] = [
    there.places["Shop"],
    there.places["Cart"],
  ];
  expect([right - left > 390, high - top]).toEqual([true, 0]);
  expect([...board.errors, ...empty.errors]).toEqual([]);
});

test("in a field, all of these keys are for the words there", async ({ page }) => {
  const board = await Board.with(page, SHOP, PLACES);
  const chat = await Chat.open(page);
  await chat.copy("Send");
  await page.bringToFront();
  await board.press(await board.spot("Home.Side.Save"));
  await press(board, "Enter");
  const field = board.part("board").getByRole("textbox");
  await expect(field).toBeFocused();
  await press(board, PASTE);
  await expect(field).toHaveValue("Send");
  await press(board, "ControlOrMeta+a");
  await press(board, CUT);
  await expect(field).toHaveValue("");
  await press(board, PASTE);
  await press(board, PASTE);
  await expect(field).toHaveValue("SendSend");
  await press(board, "ControlOrMeta+a");
  await press(board, COPY);
  await press(board, "Enter");
  expect((await board.kept()).text).toBe(SHOP.replace("Save: button", `Save: button "SendSend"`));
  expect(await chat.pasted()).toBe("SendSend");
  expect(board.errors).toEqual([]);
});

test("they are for the letters while somebody looks for a page, and then for that page", async ({
  page,
}) => {
  const about = `About: screen, 390 x 844\n  "Who we are": title\n`;
  const board = await Board.with(page, `${about}\nHelp: screen, 390 x 844\n\n${SHOP}`);
  const chat = await Chat.open(page);
  await chat.copy("abo");
  await page.bringToFront();
  const before = await board.kept();
  await board.press(FREE);
  await press(board, "ControlOrMeta+k");
  const field = page.getByRole("textbox", { name: "Find a page" });
  await expect(field).toBeFocused();
  await press(board, PASTE);
  await expect(field).toHaveValue("abo");
  await press(board, "Enter");
  await expect(board.button("Name: About")).toBeVisible();
  await press(board, COPY);
  expect(await chat.pasted()).toBe(about);
  expect(await board.kept()).toEqual(before);
  expect(board.errors).toEqual([]);
});

test("the buttons do the same, and one of them copies all of it for an agent", async ({
  page,
  browserName,
}) => {
  if (browserName === "chromium") {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  }
  // As on a phone.
  await page.setViewportSize({ width: 390, height: 780 });
  const board = await Board.with(page, SHOP, PLACES);
  const chat = await Chat.open(page);
  /** There is little room. So they are behind one of the two buttons with three dots. */
  const more = async (name: string): Promise<void> => {
    await board.button(/^(Menu|More)$/).click();
    await board.button(name).click();
    await board.rest();
  };
  await page.bringToFront();
  await more("Copy for an agent");
  await expect(said(board)).toHaveText(/^The whole board is copied\./);
  const text = await chat.pasted();
  expect(text).toContain(SHOP);
  expect(text).toContain("line up");
  await page.bringToFront();
  await board.press(await board.spot("Home.Side.Save"));
  await board.button("Copy").click();
  await expect(said(board)).toHaveText("Copied.");
  await more("Paste");
  if (browserName === "webkit") {
    // Safari asks first, with a sign beside the button that no test can press.
    await expect(said(board)).toHaveText(REFUSED);
    await press(board, PASTE);
  }
  await expect(board.button("Words: Save 2")).toBeVisible();
  expect((await board.kept()).text).toContain("    Save: button\n    Save 2: button\n");
  expect(await chat.pasted()).toContain("Save: button");
  expect(board.errors).toEqual([]);
});

test("a browser that keeps its clipboard for itself says so, and the key still works", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  const board = await Board.with(page, SHOP, PLACES);
  const chat = await Chat.open(page);
  await page.bringToFront();
  // Copying also works the old way.
  await board.button("Menu").click();
  await board.button("Copy for an agent").click();
  expect(await chat.pasted()).toContain(SHOP);
  await chat.copy("Hello");
  await page.bringToFront();
  await board.button("Menu").click();
  await board.button("Paste").click();
  await expect(said(board)).toHaveText(REFUSED);
  await press(board, PASTE);
  expect((await board.kept()).says).toEqual(["Hello"]);
  expect(board.errors).toEqual([]);
});

test("whoever may only look can copy, and nothing else", async ({ page }) => {
  const [ada] = await Board.together(page, SHOP);
  const chat = await Chat.open(page);
  await page.bringToFront();
  const before = await ada.kept();
  await page.evaluate(() =>
    (window as unknown as { seats: { let: (canDraw: boolean) => void }[] }).seats[0]?.let(false),
  );
  await ada.press(await ada.spot("Shop", 0.5, 0.9));
  await press(ada, COPY);
  await press(ada, CUT);
  await press(ada, PASTE);
  expect(await ada.kept()).toEqual(before);
  expect(await chat.pasted()).toContain("Shop: screen, 390 x 844");
  expect(ada.errors).toEqual([]);
});

test("with a thread open, these keys are for whatever has the focus", async ({ page }) => {
  const board = await Board.with(page, SHOP, PLACES);
  const [field, word] = [board.part("threads textarea"), board.part("word p")];
  await board.press(await board.spot("Home.Side.Save"));
  await page.keyboard.press("/");
  await board.type("Something about dragons");
  await expect(word).toHaveText("Something about dragons");
  const before = await board.kept();
  // Words that somebody has marked in there, although a box is selected on the board.
  await word.dblclick({ position: { x: 20, y: 8 } });
  await press(board, COPY);
  await press(board, CUT);
  // Wherever one is in the panel, what one pastes goes into its field.
  await press(board, PASTE);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(/^Something ?$/);
  await press(board, PASTE);
  await expect(field).toHaveValue(/^Something ?Something ?$/);
  await page.keyboard.press("ControlOrMeta+a");
  await press(board, CUT);
  await expect(field).toHaveValue("");
  expect(await board.kept()).toEqual(before);
  // Back on the board, they are for the box, and the panel is still open.
  await page.keyboard.press("Escape");
  await expect(board.button("Words: Save")).toBeVisible();
  await press(board, COPY);
  await press(board, PASTE);
  await expect(board.button("Words: Save 2")).toBeVisible();
  await expect(board.part("threads")).toBeVisible();
  expect(board.errors).toEqual([]);
});
