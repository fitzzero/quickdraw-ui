// Random screens. They have everything in them that a drawing can have, and often too little room for it.
import { expect, type Page, test } from "playwright/test";
import type { TriedLab } from "../demo/tried/main";
import { drawnBy, flip, openPage } from "./pages";
import { colorsAt, expectFaces, expectSame, photoOf } from "./pictures";
import { PATIENT } from "./waits";

const PICTURES = 40;
/** And so many in which some of the words stand out. */
const MARKED = 24;
/** And so many with a table. */
const TABLES = 24;
/** And so many in which texts are for fields. */
const FORMS = 16;

for (const [what, asked] of [
  ["random screens", "screens=700&menus=0&tables=0"],
  // Two of them have boxes that share the room in a list which opens at its end, and is as high as what is in it.
  ["six more", "screens=6&from=2914&menus=0&tables=0"],
  // Each in five windows, before somebody scrolls everything in it and after that.
  ["200 random screens with a menu at any of their boxes", "screens=0&menus=200&tables=0"],
  // Each by what the browser has measured, by our own layout alone, and as a build writes it, before its code comes.
  ["300 random tables", "screens=0&menus=0&tables=300"],
  // In a row that is too low for it, it stands at the bottom, and a box in its head scrolls as well.
  ["one more of the tables", "screens=0&menus=0&tables=1&from=21191"],
  ["150 random tables in letters twice as large", "screens=0&menus=0&tables=150&letters=2"],
  // Then boxes grow, and rows go on in new lines. The last ones have a list in a row, and beside it a column in the middle.
  [
    "300 random screens in letters a quarter larger, and one more",
    "screens=300&also=978&menus=30&tables=0&letters=1.25",
  ],
  [
    "300 random screens in letters twice as large, and three more",
    "screens=300&also=347,978,1513&menus=30&tables=0&letters=2",
  ],
  // So large are they on an iPhone at most.
  [
    "300 random screens in letters three times as large",
    "screens=300&menus=30&tables=0&letters=3.1",
  ],
  ["100 random tables in letters a quarter larger", "screens=0&menus=0&tables=100&letters=1.25"],
  ["100 random tables in letters three times as large", "screens=0&menus=0&tables=100&letters=3.1"],
  // Such a text is laid out piece by piece, and a piece can end anywhere, also in the middle of a word.
  ["300 random screens with words that stand out", "screens=300&menus=60&tables=0&marks"],
  ["the same in letters twice as large", "screens=300&menus=30&tables=0&letters=2&marks"],
  ["150 random tables with words that stand out", "screens=0&menus=0&tables=150&marks"],
  // A label is another element than other texts, and what is wrong with a field comes and goes by itself. In the last two, a color takes
  // the rest where there is no more room than it needs. A browser gives it a height of its own, so there one sees that.
  [
    "300 random screens with labels and mistakes, and two more",
    "screens=300&also=1052,1742&menus=30&tables=0&fields",
  ],
  ["150 random tables with labels and mistakes", "screens=0&menus=0&tables=150&fields"],
  ["300 random screens with rows that wrap", "screens=300&menus=30&tables=0&wraps"],
  [
    "200 random screens with rows that wrap in letters twice as large",
    "screens=200&menus=20&tables=0&letters=2&wraps",
  ],
] as const) {
  test(`both lay out ${what} the same way`, async ({ page, browserName }) => {
    await page.goto(`/same/index.html?${asked}`);
    const result = page.locator("#result[data-different]");
    await expect(result).toBeAttached(PATIENT);
    console.log(`${browserName}: ${await result.textContent()}`);
    expect(await result.getAttribute("data-different")).toBe("0");
    // Nobody sees half a pixel. But on a screen with one pixel for each, the two agree to the hundredth. Firefox counts in 60ths,
    // and with many columns that adds up.
    const worst = await result.getAttribute("data-worst");
    const most = what.includes("tables") ? 0.2 : 0.1;
    expect(Number(await result.getAttribute("data-most")), worst ?? "").toBeLessThan(most);
  });
}

const pictures = (kind: string, count: number): readonly string[] =>
  Array.from({ length: count }, (_, k) => `${kind}/${k + 1}`);
for (const key of [
  ...pictures("random", PICTURES),
  ...pictures("marks", MARKED),
  ...pictures("table", TABLES),
  ...pictures("fields", FORMS),
]) {
  test(`both draw ${key} the same way`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openPage(page, key);
    await expectFaces(page);
    const engine = await page.screenshot();
    await flip(page);
    await drawnBy(page, "HTML");
    // Some boxes are so narrow that every letter has a line of its own. It may stand half a pixel off.
    await expectSame(page, info, { html: await page.screenshot(), engine }, { close: 130 });
  });
}

type Lab = Window & { tried: TriedLab };
/** Opens a small page from its text. The window is as large as the page. */
async function openText(
  page: Page,
  text: string,
  [width, height]: [number, number],
): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto("/tried/index.html?empty");
  await page.evaluate(
    ([drawn, size]) => (window as unknown as Lab).tried.play(drawn, "Home", size),
    [text, [width, height] as [number, number]] as const,
  );
  await expect(page.locator(".qd > canvas")).toBeVisible();
}
/** What the engine draws of it, and what the browser does. */
async function photosOf(page: Page): Promise<{ readonly html: Buffer; readonly engine: Buffer }> {
  const engine = await photoOf(page);
  await page.evaluate(() => (window as unknown as Lab).tried.setPlain(true));
  return { html: await photoOf(page), engine };
}

test("a title and a text in the middle center each of their broken lines in both", async ({
  page,
}, info) => {
  const text = `Home: screen, 390 x 260
  Heading: title "A welcome that runs over two lines in the middle", top middle, 260 wide
  Note: text "Somebody left a perfectly fine umbrella in the reading room again.", top middle, 260 wide
`;
  await openText(page, text, [390, 260]);
  for (const selector of [".qd h1", ".qd p"]) {
    const offsets = await page.locator(selector).evaluate((element) => {
      const node = element.firstChild;
      if (!(node instanceof Text)) {
        return [];
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      const left = element.getBoundingClientRect().left;
      return [...range.getClientRects()].map((rect) => Math.round(rect.left - left));
    });
    expect(offsets.length, selector).toBeGreaterThan(1);
    expect(Math.max(...offsets), selector).toBeGreaterThan(8);
  }
  await expectSame(page, info, await photosOf(page));
});

test("a list that goes on beyond the window has no round corner at the edge of it", async ({
  page,
}, info) => {
  const text = `Home: screen, 390 x 260
  All: row
    Side: button "Aside", 330 wide
    List: column, 300 wide, scrolls
      Dark: button "On", on, 280 wide, 600 high
`;
  await openText(page, text, [390, 260]);
  const [right, bottom] = await page.locator(".qd .v").evaluate((list) => {
    const { left, top } = list.getBoundingClientRect();
    return [left + list.clientWidth, top + list.clientHeight] as const;
  });
  expect(right).toBeGreaterThan(390 + 20);
  // What is in there is dark all the way down, also in the last column of the window.
  const photos = await photosOf(page);
  const [last, above, paper] = await colorsAt(page, photos.engine, [
    [389, bottom - 3],
    [389, bottom - 60],
    [389, 5],
  ]);
  expect(above).not.toBe(paper);
  expect(last).toBe(above);
  await expectSame(page, info, photos);
});

test("a list that another list cuts off has no round corner at the cut", async ({ page }, info) => {
  const twoDeep = `Home: screen, 390 x 260
  Strip: row, scrolls
    One: column, 300 wide, scrolls
      Dark: button "On", on, 600 high
    Two: column, 300 wide, scrolls
      Dark: button "On", on, 600 high
`;
  await openText(page, twoDeep, [390, 260]);
  const [cut, top, bottom] = await page.locator(".qd .v").evaluateAll(async (lists) => {
    const columns = lists.slice(1);
    await Promise.all(
      columns.map(
        (list) =>
          new Promise<void>((then) => {
            list.addEventListener("scroll", () => then(), { once: true });
            list.scrollTop = 40;
          }),
      ),
    );
    const strip = (lists[0] as HTMLElement).getBoundingClientRect();
    const two = (columns[1] as HTMLElement).getBoundingClientRect();
    return [
      Math.floor(strip.left + (lists[0] as HTMLElement).clientWidth),
      Math.ceil(two.top),
      Math.floor(two.top + (columns[1] as HTMLElement).clientHeight),
    ] as const;
  });
  expect(cut).toBe(378);
  const photos = await photosOf(page);
  const [topCorner, bottomCorner, middle, paper] = await colorsAt(page, photos.engine, [
    [cut - 2, top + 2],
    [cut - 2, bottom - 2],
    [cut - 2, Math.round((top + bottom) / 2)],
    [388, 5],
  ]);
  expect(middle).not.toBe(paper);
  expect(topCorner).toBe(middle);
  expect(bottomCorner).toBe(middle);
  await expectSame(page, info, photos);

  // Three nested scrolling lists: the outermost still cuts off the innermost straight across.
  const threeDeep = `Home: screen, 390 x 260
  Outer: row, scrolls
    One: column, 260 wide, scrolls
      Dark: button "On", on, 600 high
    Middle: row, 300 wide, scrolls
      Inner: column, 300 wide, scrolls
        Dark: button "On", on, 600 high
`;
  await openText(page, threeDeep, [390, 260]);
  const [outerCut, innerTop, innerBottom] = await page
    .locator(".qd .v")
    .evaluateAll(async (lists) => {
      const inner = lists.at(-1) as HTMLElement;
      await new Promise<void>((then) => {
        inner.addEventListener("scroll", () => then(), { once: true });
        inner.scrollTop = 40;
      });
      const outer = lists[0] as HTMLElement;
      const outerRect = outer.getBoundingClientRect();
      const innerRect = inner.getBoundingClientRect();
      return [
        Math.floor(outerRect.left + outer.clientWidth),
        Math.ceil(innerRect.top),
        Math.floor(innerRect.top + inner.clientHeight),
      ] as const;
    });
  const nestedPhotos = await photosOf(page);
  const [nTop, nBottom, nMid, nPaper] = await colorsAt(page, nestedPhotos.engine, [
    [outerCut - 2, innerTop + 2],
    [outerCut - 2, innerBottom - 2],
    [outerCut - 2, Math.round((innerTop + innerBottom) / 2)],
    [388, 5],
  ]);
  expect(nMid).not.toBe(nPaper);
  expect(nTop).toBe(nMid);
  expect(nBottom).toBe(nMid);
  await expectSame(page, info, nestedPhotos);
});
