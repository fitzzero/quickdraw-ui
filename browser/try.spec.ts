// Somebody tries a page that they have drawn. It fills the window and works like an app, on a desk and on a phone, and
// nothing of what they do there changes the drawing.
import { expect, type Locator, type Page, test } from "playwright/test";
import { FACES } from "./die";
import { Trying, WINDOWS } from "./trying";

test.use({ contextOptions: { reducedMotion: "reduce" } });

/** The same on a desk and on a phone. */
function onBoth(says: string, then: (page: Page, window: Window) => Promise<void>): void {
  for (const [where, viewport] of Object.entries(WINDOWS)) {
    test.describe(`on a ${where}`, () => {
      test.use({ viewport });
      test(says, ({ page }) => then(page, viewport));
    });
  }
}
type Window = (typeof WINDOWS)[keyof typeof WINDOWS];

onBoth("the page fills the window, without the board around it", async (page, viewport) => {
  const trying = await Trying.open(page);
  const { width, height } = viewport;
  const wide = Math.min(width, 390);
  // It was drawn 844 pixels high. No window here has that much room.
  expect(await page.locator(".over .qd").boundingBox()).toEqual({
    ...{ x: (width - wide) / 2, y: 0, width: wide, height },
  });
  await expect(trying.board.bar("Tools")).toBeHidden();
  await expect(trying.button("Bag")).toBeVisible();
});

onBoth(
  "a press follows its arrow: to a dialog that opens on top, to another page, and back",
  async (page) => {
    const trying = await Trying.open(page);
    const dialog = page.getByRole("dialog", { name: "Put it into the bag?" });
    await expect(dialog).toBeHidden();
    await trying.button("Buy").nth(1).click();
    await expect(dialog).toBeVisible();
    await trying.button("No").click();
    await expect(dialog).toBeHidden();
    // Without an arrow, nothing changes on the page, and one reads why until the next press.
    const before = await trying.main.innerHTML();
    const noArrow = page.getByText('"Sort them" has no arrow yet');
    await trying.button("Sort them").click();
    expect(await trying.main.innerHTML()).toBe(before);
    await expect(noArrow).toBeVisible();
    await trying.button("Bag").click();
    await expect(noArrow).toBeHidden();
    await expect(trying.button("Pay")).toBeVisible();
    await expect(trying.button("Bag")).toHaveCount(0);
    // A drawing has no back end. So one reads what would happen.
    await trying.button("Pay").click();
    await expect(page.getByText('"Pay" writes to Orders')).toBeVisible();
    await trying.button("Back to the shop").click();
    await expect(page.getByText('"Pay" writes to Orders')).toBeHidden();
    await expect(trying.button("Bag")).toBeVisible();
  },
);

onBoth(
  "one can type into a field, turn a switch and scroll a list, and the drawing stays as it is",
  async (page) => {
    const trying = await Trying.board(page);
    const drawn = await trying.board.kept();
    await trying.start();
    const field = page.getByRole("textbox", { name: "Search the shelves" });
    const sale = page.getByRole("switch", { name: "Only the sale" });
    const list = page.getByRole("group", { name: "Goods" });
    await field.click();
    await page.keyboard.type("green tea");
    await sale.click();
    await expect(sale).toBeChecked();
    await list.hover();
    await page.mouse.wheel(0, 400);
    await expect.poll(() => list.evaluate((view) => view.scrollTop)).toBe(400);
    // Whoever goes to another page and comes back finds all of that again.
    await trying.button("Bag").click();
    await trying.button("Back to the shop").click();
    await expect(field).toHaveValue("green tea");
    await expect(sale).toBeChecked();
    expect(await list.evaluate((view) => view.scrollTop)).toBe(400);
    await trying.back.click();
    await trying.isBack();
    expect(await trying.board.kept()).toEqual(drawn);
    // And the next time, it's all new.
    await trying.start();
    await expect(field).toHaveValue("");
  },
);

onBoth(
  "the small button, Escape and the browser's own button lead back to the board",
  async (page) => {
    const trying = await Trying.board(page);
    const { board } = trying;
    await board.press(await board.spot("Shop.Search"));
    const before = await board.where("Shop");
    const ways = [
      () => trying.back.click(),
      () => page.keyboard.press("Escape"),
      () => page.goBack(),
    ];
    for (const goBack of ways) {
      await trying.start();
      await goBack();
      await trying.isBack();
      // It's as it was: one sees the same, and the same box is selected.
      expect(await board.where("Shop")).toEqual(before);
      await expect(board.bar("Selected")).toBeVisible();
    }
    // Escape closes a dialog first.
    await trying.start();
    await trying.button("Buy").first().click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(trying.button("Bag")).toBeVisible();
    await page.keyboard.press("Escape");
    await trying.isBack();
  },
);

onBoth(
  "it leads back to the page that one is on by then, from each side",
  async (page, viewport) => {
    const trying = await Trying.board(page);
    const { board } = trying;
    for (const side of [1, ...FACES]) {
      await page.keyboard.press(String(side));
      await board.look("Shop");
      await trying.start();
      await trying.button("Bag").click();
      await trying.back.click();
      await trying.isBack();
      const { x, y, wide, high } = await board.where("Bag");
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + wide).toBeLessThanOrEqual(viewport.width);
      expect(y).toBeGreaterThan(0);
      // The die lies over a small part of it at most.
      const die = (await board.part("die").boundingBox()) ?? { x: 0, y: 0 };
      const below = Math.max(0, x + wide - die.x) * Math.max(0, y + high - die.y);
      expect(below).toBeLessThanOrEqual(wide * high * 0.1);
      // When one has seen both of them before, nothing moves. So the front is where it was, too.
      await page.keyboard.press("1");
      await board.look("");
      const front = await board.where("Shop");
      await page.keyboard.press(String(side));
      const before = await board.where("Shop");
      await trying.start();
      await trying.button("Bag").click();
      await trying.back.click();
      await trying.isBack();
      expect(await board.where("Shop")).toEqual(before);
      await page.keyboard.press("1");
      expect(await board.where("Shop")).toEqual(front);
    }
  },
);

onBoth(
  "whatever an agent draws meanwhile is there at once, and nobody loses what they do",
  async (page) => {
    const trying = await Trying.open(page);
    const field = page.getByRole("textbox", { name: "Search the shelves" });
    const list = page.getByRole("group", { name: "Goods" });
    await list.evaluate((view) => {
      view.scrollTop = 300;
    });
    await field.click();
    await page.keyboard.type("gren tea");
    for (let k = 0; k < 5; k++) {
      await page.keyboard.press("ArrowLeft");
    }
    await trying.draw(
      { do: "add", into: "Shop.Head", box: { name: "Help", kind: "button" } },
      { do: "rename", box: "Shop.Search", name: "Find" },
      { do: "move", box: "Shop.Find", into: "Shop.Ways", place: "first" },
    );
    await expect(trying.button("Help")).toBeVisible();
    // The cursor stands where it stood, so the letter that was missing gets to its place.
    await page.keyboard.type("e");
    await expect(field).toHaveValue("green tea");
    await expect(field).toBeFocused();
    expect(await list.evaluate((view) => view.scrollTop)).toBe(300);
    // A dialog stays open, also when it has another button now.
    await trying.button("Buy").first().click();
    const many = page.getByRole("textbox", { name: "How many?" });
    await many.click();
    await page.keyboard.type("12");
    await trying.draw(
      { do: "add", into: "Shop.Sure", box: { name: "Yes", kind: "button" } },
      { do: "connect", arrow: { from: "Shop.Sure.Yes", to: "Bag", does: "goes there" } },
    );
    await expect(trying.button("Yes")).toBeVisible();
    await page.keyboard.type("3");
    await expect(many).toHaveValue("123");
    await trying.button("Yes").click();
    await expect(trying.button("Pay")).toBeVisible();
    expect(trying.board.errors).toEqual([]);
  },
);

onBoth("a screen reader finds a real page, with titles, buttons and fields", async (page) => {
  const trying = await Trying.open(page);
  await expect(trying.main).toMatchAriaSnapshot(`
    - main:
      - heading "The shop" [level=1]
      - button "Bag"
      - textbox "Search the shelves"
      - button "Sort them"
      - switch "Only the sale"
      - group "Goods":
        - list "Item":
          - listitem:
            - text: Tea from the hills
            - button "Buy"
          - listitem:
            - text: Tea from the hills
            - button "Buy"
  `);
  // It begins to read at the title, and without one, hears which page that is. Nothing of the board is in its way.
  await expect(trying.main.getByRole("heading", { name: "The shop" })).toBeFocused();
  await expect(page.getByRole("toolbar")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(trying.button("Bag")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main", { name: "Bag", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  // Whoever goes back goes on where they were.
  await expect(trying.button("Bag")).toBeFocused();
});

const MAIL = `Mail: screen, 390 x 700
  Boxes: 300 high, scrolls
    Box: 60 high, many
      Open: button "Open it"
  Hint: text "Choose one of them."

One: screen, 390 x 700
  Boxes: same as Mail.Boxes
  Letter: title "The boat leaves at nine"
  Close: button "Close it"

Open -> One: goes there
Close -> Mail: goes back
`;
onBoth(
  "one is where one was, as in an app, also when an agent renames things meanwhile",
  async (page) => {
    const places = { Mail: [0, 0], One: [600, 0] } as const;
    const trying = await Trying.open(page, { text: MAIL, places, at: "Mail" });
    const list = (name: string): Locator => trying.main.getByRole("group", { name, exact: true });
    const scrolled = (name: string): Promise<number> =>
      list(name).evaluate((view) => view.scrollTop);
    await list("Boxes").hover();
    await page.mouse.wheel(0, 250);
    await expect.poll(() => scrolled("Boxes")).toBe(250);
    // Both pages have this list. So it stays as it is, and only the letter is new.
    await trying.button("Open it").nth(6).click();
    await expect(
      trying.main.getByRole("heading", { name: "The boat leaves at nine" }),
    ).toBeFocused();
    expect(await scrolled("Boxes")).toBe(250);
    await list("Boxes").hover();
    await page.mouse.wheel(0, 120);
    await expect.poll(() => scrolled("Boxes")).toBe(370);
    await trying.draw({ do: "rename", box: "Mail.Boxes", name: "Shelf" });
    expect(await scrolled("Boxes")).toBe(370);
    await trying.button("Close it").click();
    await expect(trying.main.getByText("Choose one of them.")).toBeVisible();
    expect(await scrolled("Shelf")).toBe(250);
    await expect(trying.button("Open it").nth(6)).toBeFocused();
  },
);

const PLACES_PAGE = `Places: screen, 1280 x 800, row
  Sidebar: 240 wide
    Nav: rest
      Home: link "Home"
  Page: rest
    Header: row, 56 high
      Brand: text "Quickdraw"
    Main: rest
      Header: row
        Inner: text "Section bar"
      Title: title "High scores"
      Footer: row
        Sub: text "Section foot"
    Footer: row, 48 high
      Legal: text "MIT"
`;
onBoth("a screen reader finds Header, Footer, Nav and Main by their roles", async (page) => {
  const trying = await Trying.open(page, { text: PLACES_PAGE, at: "Places" });
  const over = page.locator(".over");
  await expect(over.getByRole("banner")).toHaveText("Quickdraw");
  await expect(over.getByRole("navigation").getByRole("link", { name: "Home" })).toBeVisible();
  await expect(trying.main.getByRole("heading", { name: "High scores" })).toBeVisible();
  await expect(over.getByRole("contentinfo")).toHaveText("MIT");
});

const SIZES_PAGE = `Shirts: screen, 390 x 844
  Size label: text "Size", for Size
  Size: choice "Choose a size"
  Buy: button "Buy"
`;
onBoth("one can choose out of a list, although no code says what is in it", async (page) => {
  const trying = await Trying.open(page, { text: SIZES_PAGE, at: "Shirts" });
  const size = trying.main.getByRole("combobox", { name: "Size" });
  // Nobody has chosen anything yet.
  await expect(size).toHaveValue("");
  await expect(size.locator("option")).toHaveText([
    ...["Choose a size", "First", "Second", "Third"],
  ]);
  await size.selectOption({ label: "Second" });
  await expect(size.locator("option:checked")).toHaveText("Second");
  // Keys that somebody presses in a list are only for the list, and no tool of the board hears them.
  await size.focus();
  await page.keyboard.press("t");
  await expect(size.locator("option:checked")).toHaveText("Third");
  await trying.back.click();
  await trying.isBack();
});
