// A table on a page that scrolls around it, and one that somebody has scrolled to the side: whoever reads something there still sees it
// at the same place, whatever comes into the table elsewhere.
import { expect, type Locator, type Page, test } from "playwright/test";
import { onScreen } from "./pictures";
import { runApp } from "./run-app";
import type { State, TableApp } from "./table-app";
import { bringLines, linesOf, NOTHING, offMeanwhile, sideOf } from "./table-lines";
import { focus, quiet } from "./waits";

type Rows = State["rows"];
type Hatch = Window & { app: TableApp };
const [DESK, PHONE] = [
  [1180, 700],
  [390, 844],
] as const;
const WEEKS = Array.from({ length: 12 }, (_, k) => `Week ${k + 1}`);
const rowsOf = (count: number): Rows =>
  Array.from({ length: count }, (_, id) => ({ id, who: `Person ${id + 1}`, says: "On time" }));
const runs = (page: Page): Locator => page.getByRole("table", { name: "Runs" });
/** The box around the table that goes up and down. That's the page. */
const around = (page: Page): Locator => page.locator("#app .v").first();
const side = (page: Page): Locator => sideOf(runs(page));

async function open(page: Page, size: readonly [number, number], state: Partial<State>) {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await bringLines(page);
  await page.setViewportSize({ width: size[0], height: size[1] });
  await runApp(page, "table-app.ts", size, false);
  await change(page, state);
}
async function change(page: Page, state: Partial<State>): Promise<void> {
  await page.evaluate((to) => (window as unknown as Hatch).app.set(() => to), state);
  await onScreen(page);
  await quiet(page);
}
/** Where the words are in the window, from the left and from the top. */
const placeOf = async (one: Locator): Promise<readonly [number, number]> => {
  const { x = 0, y = 0 } = (await one.boundingBox()) ?? {};
  return [x, y];
};

for (const [name, size] of [
  ["a desk", DESK],
  ["a phone", PHONE],
] as const) {
  test(`a long table further down a page lines up when somebody gets there on ${name}`, async ({
    page,
  }) => {
    await open(page, size, { isLow: true, rows: rowsOf(1000), weeks: WEEKS.slice(0, 2) });
    // Nobody has seen a row yet, so only the head has said how wide it wants to be.
    await expect(page.getByText("Person 1", { exact: true })).not.toBeInViewport();
    await around(page).evaluate((view) => view.scrollBy(0, 2400));
    await onScreen(page);
    await quiet(page);
    const { head, rows, off } = await linesOf(runs(page));
    expect(rows).toBeGreaterThan(10);
    expect(off).toBeLessThan(NOTHING);
    // All of "Person 23" has room, and that's wider than "Name".
    expect(head[0]?.[1] ?? 0).toBeGreaterThan(60);
    const words = runs(page).getByRole("row").nth(12).getByRole("cell").first();
    expect(await words.evaluate((one) => one.scrollWidth - one.clientWidth)).toBeLessThanOrEqual(1);
  });
}
test("whoever reads a row in a page that scrolls stays there when one above gets higher", async ({
  page,
}) => {
  await open(page, DESK, { rows: rowsOf(60), weeks: WEEKS.slice(0, 2) });
  const read = page.getByText("Person 40", { exact: true });
  await read.evaluate((one) => one.scrollIntoView({ block: "center" }));
  await onScreen(page);
  const [, before] = await placeOf(read);
  const higher = rowsOf(60).map((one) =>
    one.id === 2 ? { ...one, says: "Late\nagain\nand\nagain" } : one,
  );
  await change(page, { rows: higher });
  const [, now] = await placeOf(read);
  expect(Math.abs(now - before)).toBeLessThan(1);
  // And when some above go.
  await change(page, { rows: higher.slice(5) });
  expect(Math.abs((await placeOf(read))[1] - before)).toBeLessThan(1);
});
test("whoever has scrolled a table to the side stays at their column when one before it gets wider, comes or goes", async ({
  page,
}) => {
  await open(page, PHONE, { above: 2, rows: rowsOf(20), weeks: WEEKS });
  const read = runs(page).getByText("Week 7", { exact: true });
  await side(page).evaluate((view) => view.scrollBy(500, 0));
  await onScreen(page);
  const [before] = await placeOf(read);
  expect(before).toBeGreaterThan(0);
  expect(before).toBeLessThan(300);
  const offAfter = async (state: Partial<State>): Promise<number> => {
    await change(page, state);
    return Math.abs((await placeOf(read))[0] - before);
  };
  const longer = rowsOf(20).map((one) =>
    one.id === 3 ? { ...one, who: "Somebody with a long name" } : one,
  );
  expect(await offAfter({ rows: longer }), "a wider word").toBeLessThan(1);
  expect(await offAfter({ weeks: ["Week 0", ...WEEKS] }), "a new column").toBeLessThan(1);
  expect(await offAfter({ weeks: WEEKS.slice(3) }), "some that go").toBeLessThan(1);
  expect((await linesOf(runs(page))).off).toBeLessThan(NOTHING);
});
test("whoever has scrolled a table to the side sees the same columns while they scroll down to a longer word", async ({
  page,
}) => {
  const rows = rowsOf(1000).map((one) =>
    one.id === 500 ? { ...one, who: "Somebody with a name that is a lot longer" } : one,
  );
  await open(page, PHONE, { above: 2, isLow: true, rows, weeks: WEEKS });
  await side(page).evaluate((view) => view.scrollBy(500, 0));
  await onScreen(page);
  // The first column of which one sees the beginning. In those behind it, words can get longer as well.
  const places = await Promise.all(
    WEEKS.map((week) => placeOf(runs(page).getByText(week, { exact: true }))),
  );
  const nth = places.findIndex(([x]) => x > 12);
  const read = runs(page).getByText(WEEKS[nth] ?? "", { exact: true });
  const [[before], { head: narrow }] = [await placeOf(read), await linesOf(runs(page))];
  // The page brings that row while somebody scrolls, and nobody has said anything about it before.
  for (const share of [0.3, 0.5, 0.7]) {
    await around(page).evaluate((view, by) => view.scrollTo(0, view.scrollHeight * by), share);
    await onScreen(page);
    await quiet(page);
    expect(Math.abs((await placeOf(read))[0] - before), `at ${share}`).toBeLessThan(1);
  }
  const { head: wide, off } = await linesOf(runs(page));
  expect(wide[0]?.[1] ?? 0).toBeGreaterThan((narrow[0]?.[1] ?? 0) + 100);
  expect(off).toBeLessThan(NOTHING);
});
const LONG = "Somebody with a name that is a lot longer";
for (const [what, rows] of [
  ["a row with a longer name comes", [...rowsOf(8), { id: 8, who: LONG, says: "On time" }]],
  ["a name gets longer", rowsOf(8).map((one) => (one.id === 3 ? { ...one, who: LONG } : one))],
] as const) {
  test(`the columns from code stand in line in every picture when ${what}`, async ({ page }) => {
    await open(page, DESK, { above: 2, rows: rowsOf(8), weeks: WEEKS.slice(0, 3) });
    const { head: before } = await linesOf(runs(page));
    // None of them is on its way anywhere: neither in the rows nor in the head, and the drawn ones aren't there before the others.
    expect(await offMeanwhile(runs(page), { rows })).toBeLessThan(NOTHING);
    const { head: after, rows: count } = await linesOf(runs(page));
    expect(count).toBe(rows.length);
    for (const nth of [1, 2, 3, 4]) {
      expect(after[nth]?.[0] ?? 0).toBeGreaterThan((before[nth]?.[0] ?? 0) + 100);
    }
  });
}
/** Does something, and says how far the last word of a row was from the end of its column, in the worst of the next pictures. */
const offEndMeanwhile = (page: Page, word: string, state: Partial<State>): Promise<number> =>
  page.evaluate(
    async ([says, to]) => {
      const row = [...document.querySelectorAll("[role=table] [role=row]")].find((one) =>
        one.textContent?.includes(says),
      );
      const words = [...(row?.querySelectorAll("p,span") ?? [])];
      const last = words.find(({ textContent }) => textContent === says);
      const cell = last?.closest("[role=cell]");
      if (!last || !cell) {
        throw new Error(`nothing says ${says}`);
      }
      const { app } = window as unknown as Hatch;
      const [before, first] = [cell.getBoundingClientRect().right, last.getBoundingClientRect()];
      const far = before - first.right;
      app.set(() => to);
      let worst = 0;
      for (let k = 0; k < 24; k++) {
        await new Promise((then) => {
          requestAnimationFrame(then);
        });
        const [end, now] = [cell, last].map((one) => one.getBoundingClientRect().right);
        worst = Math.max(worst, Math.abs((end ?? 0) - (now ?? 0) - far));
      }
      // Without that, nobody would have seen anything.
      return Math.abs(cell.getBoundingClientRect().right - before) > 100 ? worst : Number.NaN;
    },
    [word, state] as const,
  );
test("words at the end of a column stay there in every picture when it gets wider, and more comes above the table", async ({
  page,
}) => {
  const tagged = rowsOf(4).map((one) => ({ ...one, says: `Red Blue Last${one.id}` }));
  await open(page, DESK, { above: 2, isTagged: true, rows: tagged, weeks: WEEKS.slice(0, 2) });
  // Another row says so much that the column gets wider.
  const wide = tagged.map((one) =>
    one.id === 3 ? { ...one, says: `${one.says} and some more words that need their room` } : one,
  );
  expect(await offEndMeanwhile(page, "Last1", { above: 5, rows: wide })).toBeLessThan(NOTHING);
});
test("whoever writes into a row that goes elsewhere by that goes along, and stays at their column", async ({
  page,
}) => {
  const rows = rowsOf(12).map((one) => ({ ...one, says: "abcdefghijkl".charAt(one.id) }));
  await open(page, PHONE, { above: 2, isOpen: true, rows, weeks: WEEKS.slice(0, 6) });
  await side(page).evaluate((view) => view.scrollBy(2000, 0));
  await onScreen(page);
  const field = runs(page).getByRole("textbox").nth(2);
  await focus(field);
  const typed = page.locator(":focus");
  const [x, y] = await placeOf(typed);
  expect(x).toBeLessThan(390);
  await page.keyboard.press("ControlOrMeta+a");
  // Behind "g", and before "h".
  await page.keyboard.type("gz");
  await expect(runs(page).getByRole("textbox").nth(6)).toBeFocused();
  await onScreen(page);
  await quiet(page);
  await expect(typed).toHaveValue("gz");
  const [now, down] = await placeOf(typed);
  expect(Math.abs(now - x)).toBeLessThan(1);
  expect(down).toBeGreaterThan(y);
  await expect(typed).toBeInViewport();
});
